// src/app/api/ai/ai-transcript/route.ts

import { NextResponse } from "next/server";
import { callAI, AI_DEFAULTS } from "@ai-chatbot/backend/services/ai";
import { getWeatherIntent } from "./weather-intent";
import { getFormIntent } from "./form-intent";
import { callMCPTool } from "./mcp-client";
import { langfuse } from "./langfuse";
import { getCachedPrompt } from "./prompts";

export async function POST(request: Request) {
  // Start an overall Langfuse Trace for this HTTP Request
  const trace = langfuse.trace({
    name: "ai-transcript-endpoint",
    metadata: {
      model: AI_DEFAULTS.model,
      environment: process.env.NODE_ENV,
    }
  });

  try {
    const body = await request.json();
    const { history } = body;

    if (!history || !Array.isArray(history)) {
      trace.update({ output: { error: "Missing payload history" } });
      return NextResponse.json(
        { error: "Chat conversation history payload is required" },
        { status: 400 }
      );
    }

    // Log tracking metadata on your trace
    trace.update({
      input: { historyLength: history.length },
    });

    // Fetch the main assistant instructions from Langfuse
    const assistantPrompt = await getCachedPrompt("weather_assistant_main");
    const compiledAssistantPrompt = assistantPrompt.compile();

    const fullMessages: any[] = [
      { role: "system", content: compiledAssistantPrompt },
    ];

    // Latest user message
    const latestUserMessage = [...history]
      .reverse()
      .find((msg) => msg.role === "user");

    if (latestUserMessage) {
      // Check weather intent first (resilient to Langfuse failures)
      let isWeather = false;
      let city = "";
      try {
        const weatherResult = await getWeatherIntent(
          latestUserMessage.content,
          trace
        );
        isWeather = weatherResult.isWeather;
        city = weatherResult.city;
      } catch (weatherIntentError) {
        console.warn("Weather intent classification failed:", weatherIntentError);
      }

      if (isWeather && city) {
        try {
          const baseUrl =
            process.env.NEXT_PUBLIC_BASE_URL ??
            "http://localhost:3000";

          const [currentRes, forecastRes, historicalRes] = await Promise.all([
            fetch(`${baseUrl}/api/weather/current?name=${encodeURIComponent(city)}`),
            fetch(`${baseUrl}/api/weather/forecast?name=${encodeURIComponent(city)}`),
            fetch(`${baseUrl}/api/weather/historical?name=${encodeURIComponent(city)}`)
          ]);

          const current = await currentRes.json();
          const forecast = await forecastRes.json();
          const historical = await historicalRes.json();

          const contextPrompt = await getCachedPrompt("weather_context_wrapper");
          const weatherContext = contextPrompt.compile({
            city: city,
            temp: current.current?.temperature_2m ?? "N/A",
            humidity: current.current?.relative_humidity_2m ?? "N/A",
            wind: current.current?.wind_speed_10m ?? "N/A",
            forecast: JSON.stringify(forecast),
            historical: JSON.stringify(historical),
          });

          fullMessages.push({
            role: "system",
            content: weatherContext,
          });
        } catch (weatherError) {
          console.error("Weather API Error:", weatherError);
        }
      }

      // Check form intent and execute MCP tool if matched (resilient to Langfuse failures)
      let formIntent: { isForm: boolean; tool?: string; arguments?: Record<string, any> } = { isForm: false };
      try {
        formIntent = await getFormIntent(latestUserMessage.content, trace);
      } catch (formIntentError) {
        console.warn("Form intent classification failed:", formIntentError);
      }

      if (formIntent.isForm && formIntent.tool && formIntent.arguments) {
        try {
          const baseUrl =
            process.env.NEXT_PUBLIC_BASE_URL ??
            "http://localhost:3000";

          const mcpResult = await callMCPTool(
            baseUrl,
            formIntent.tool,
            formIntent.arguments
          );

          fullMessages.push({
            role: "system",
            content: `Form Studio MCP result: ${JSON.stringify(mcpResult)}`,
          });
        } catch (formError) {
          console.error("Form Studio MCP Error:", formError);
          const message =
            formError instanceof Error ? formError.message : String(formError);
          fullMessages.push({
            role: "system",
            content: `Form Studio MCP error: ${message}`,
          });
        }
      }
    }

    // Add conversation history after context
    fullMessages.push(...history);

    let result;
    try {
      result = await callAI({
        messages: fullMessages,
        model: AI_DEFAULTS.model,
        temperature: 0.3,
        maxTokens: 1024,
        traceName: "ai-transcript-endpoint",
        generationName: "final-response-generation",
      });
    } catch (aiError: any) {
      console.error("Final AI call failed:", aiError);
      trace.update({ output: { error: aiError.message } });
      return NextResponse.json(
        {
          error: "Failed to generate AI response",
          details: aiError.message,
        },
        { status: 500 }
      );
    }

    trace.update({ output: result.text });

    return NextResponse.json({ response: result.text }, { status: 200 });

  } catch (error: any) {
    console.error("NVIDIA API Error Detail:", error);

    trace.update({
      output: { errorMessage: error.message }
    });
    
    return NextResponse.json(
      {
        error: "Failed to communicate with Llama 3.3 via NVIDIA",
        details: error.message,
      },
      { status: 500 }
    );
  }
  finally {
    await langfuse.flushAsync();
  }
}