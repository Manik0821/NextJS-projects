// src/app/api/ai/ai-transcript/route.ts

import { NextResponse } from "next/server";
import { callAI, AI_DEFAULTS } from "@/services/ai";
import { getWeatherIntent } from "./weather-intent";
import { langfuse } from "./langfuse";
import { getCachedPrompt } from "./prompts";
import { formatResponse } from "@/services/formatting";
import { getFormIntent } from "./form-intent";
import { callMCPTool } from "./mcp-client";

type ChatHistoryItem = {
  role?: "user" | "assistant";
  sender?: "user" | "ai";
  content?: unknown;
  message?: unknown;
};

function normalizeHistory(history: unknown[]): ChatHistoryItem[] {
  return history.filter(Boolean).map((item) => item as ChatHistoryItem);
}

export async function POST(request: Request) {
  // Start an overall Langfuse Trace for this HTTP Request
  const trace = langfuse ? langfuse.trace({
    name: "ai-transcript-endpoint",
    metadata: {
      model: AI_DEFAULTS.model,
      environment: process.env.NODE_ENV,
    }
  }) : null;

  try {
    const body = await request.json();
    const { history } = body;

    if (!history || !Array.isArray(history)) {
      trace?.update({ output: { error: "Missing payload history" } });
      return NextResponse.json(
        { error: "Chat conversation history payload is required" },
        { status: 400 }
      );
    }

    // Log tracking metadata on your trace
    trace?.update({
      input: { historyLength: history.length },
    });

    // Fetch the main assistant instructions from Langfuse
    const assistantPrompt = await getCachedPrompt("weather_assistant_main");
    const compiledAssistantPrompt = assistantPrompt.compile();

    const fullMessages: any[] = [
      { role: "system", content: compiledAssistantPrompt },
    ];

    const normalizedHistory = normalizeHistory(history).map((item) => {
      const role =
        item.role ??
        (item.sender === "ai" ? "assistant" : item.sender === "user" ? "user" : undefined);
      const content =
        typeof item.content === "string"
          ? item.content
          : typeof item.message === "string"
            ? item.message
            : "";
      return role ? { role, content } : null;
    }).filter((item): item is { role: "user" | "assistant"; content: string } => item !== null);

    const latestUserMessage = [...normalizedHistory]
      .reverse()
      .find((msg) => msg.role === "user");

    if (latestUserMessage) {
      const formIntent = getFormIntent(latestUserMessage.content);

      // Weather context is optional and must not block form/chat requests.
      let isWeather = false;
      let city = "";
      if (!formIntent.isForm) {
        try {
          const weatherIntent = await getWeatherIntent(latestUserMessage.content, trace);
          isWeather = Boolean(weatherIntent.isWeather);
          city = weatherIntent.city ?? "";
        } catch (weatherIntentError) {
          console.warn("Weather intent unavailable:", weatherIntentError);
        }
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

      if (formIntent.isForm && formIntent.tool && formIntent.arguments) {
        try {
          const baseUrl = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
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
          const message = formError instanceof Error ? formError.message : String(formError);
          console.error("Form Studio MCP Error:", message);
          fullMessages.push({
            role: "system",
            content: `Form Studio MCP error: ${message}`,
          });
        }
      }
    }

    // Add conversation history after weather context
    fullMessages.push(...normalizedHistory);

    const result = await callAI({
      messages: fullMessages,
      model: AI_DEFAULTS.model,
      temperature: 0.3,
      maxTokens: 2048,
      traceName: "ai-transcript-endpoint",
      generationName: "final-response-generation",
    });

    trace?.update({ output: result.text });

    // Format the AI response using the formatting service
    const formatted = formatResponse(result.text);

    return NextResponse.json({
      response: formatted.rawText,
      formatted: formatted.blocks,
      hasBullets: formatted.hasBullets,
      hasHeadings: formatted.hasHeadings,
      hasBold: formatted.hasBold,
      wordCount: formatted.wordCount,
    }, { status: 200 });

  } catch (error: any) {
    console.error("NVIDIA API Error Detail:", error);

    trace?.update({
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
    await langfuse?.flushAsync();
  }
}