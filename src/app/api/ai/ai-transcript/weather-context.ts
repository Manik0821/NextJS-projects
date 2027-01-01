import { NextResponse } from "next/server";
import { callAI, AI_DEFAULTS } from "@/services/ai";
import { langfuse } from "@/lib/observability/langfuse";
import { getWeatherIntent } from "./weather-intent";
import { getCachedPrompt } from "./prompts";

export async function POST(request: Request) {
    // Start an overall Langfuse Trace for this HTTP Request
    const trace = langfuse ? langfuse.trace({
    name: "ai-transcript-endpoint",
    metadata: {
      model: AI_DEFAULTS.model,
      environment: process.env.NODE_ENV,
    },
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
      const assistantPrompt =
    await getCachedPrompt(
      "weather_assistant_main"
    );
      const compiledAssistantPrompt = assistantPrompt.compile();
  
      const fullMessages: any[] = [
        { role: "system", content: compiledAssistantPrompt },
      ];
  
      // Latest user message
      const latestUserMessage = [...history]
        .reverse()
        .find((msg) => msg.role === "user");
  
      if (latestUserMessage) {
        // Pass trace instance along
        const { isWeather, city } = await getWeatherIntent(
          latestUserMessage.content,
          trace
        );
  
        if (isWeather && city) {
          try {
            const baseUrl =
              process.env.NEXT_PUBLIC_BASE_URL ||
              "https://next-js-projects-mu-rust.vercel.app/";
  
            const [currentRes, forecastRes, historicalRes] =
              await Promise.all([
                fetch(`${baseUrl}/api/weather/current?name=${encodeURIComponent(city)}`),
                fetch(`${baseUrl}/api/weather/forecast?name=${encodeURIComponent(city)}`),
                fetch(`${baseUrl}/api/weather/historical?name=${encodeURIComponent(city)}`),
              ]);
  
            const current = await currentRes.json();
            const forecast = await forecastRes.json();
            const historical = await historicalRes.json();
  
            // Fetch context builder formatting wrapper from Langfuse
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
      }
  
      // Add conversation history after weather context
      fullMessages.push(...history);
  
      const result = await callAI({
        messages: fullMessages,
        model: AI_DEFAULTS.model,
        temperature: 0.3,
        maxTokens: 2048,
        traceName: "ai-transcript-endpoint",
        generationName: "final-response-generation",
      });

      trace?.update({ output: result.text });
      
      // Explicitly flush network buffers for serverless deployment runtimes
      await langfuse?.flushAsync();
  
      return NextResponse.json({ response: result.text }, { status: 200 });
  
    } catch (error: any) {
      console.error("NVIDIA API Error Detail:", error);
      
      trace?.update({
        output: { errorMessage: error.message }
      });
      await langfuse?.flushAsync();
  
      return NextResponse.json(
        {
          error: "Failed to communicate with Llama 3.3 via NVIDIA",
          details: error.message,
        },
        { status: 500 }
      );
    }
  }
