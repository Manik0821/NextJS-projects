import { NextResponse } from "next/server";
import { callAI, AI_DEFAULTS } from "@/services/ai";
import { getWeatherIntent } from "./weather-intent";
import { langfuse } from "@/lib/observability/langfuse";
import { getCachedPrompt } from "./prompts";
import { formatResponse } from "@/services/formatting";
import { getFormIntent } from "./form-intent";
import { callMCPTool } from "./mcp-client";
import { ChatHistoryManager } from "@/services/chat-history/chat-history.manager";
import type { AIMessage } from "@/types/chat-history";
import { filterFormListResult, getLatestUserMessage } from "./request-context";

export async function POST(request: Request) {
  const trace = langfuse
    ? langfuse.trace({
        name: "ai-transcript-endpoint",
        metadata: {
          model: AI_DEFAULTS.model,
          environment: process.env.NODE_ENV,
        },
      })
    : null;

  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "A chat message is required" }, { status: 400 });
    }

    const requestBody = body as Record<string, unknown>;
    const latestUserMessage = getLatestUserMessage(requestBody);
    if (!latestUserMessage) {
      trace?.update({ output: { error: "Missing user message" } });
      return NextResponse.json(
        { error: "A non-empty chat message is required" },
        { status: 400 }
      );
    }

    trace?.update({ input: { messageLength: latestUserMessage.length } });

    const assistantPrompt = await getCachedPrompt("weather_assistant_main");
    const compiledAssistantPrompt = assistantPrompt.compile();
    const historyManager =
      typeof requestBody.sessionId === "string"
        ? ChatHistoryManager.deserialize(requestBody.sessionId)
        : new ChatHistoryManager();
    if (historyManager.isExpired()) {
      historyManager.clear();
    }

    const recentMessages = historyManager.getRecentMessages();
    const hasRecentFormContext = recentMessages.some((message) =>
      /\bforms?\b/i.test(message.content)
    );
    const formIntent = getFormIntent(latestUserMessage, hasRecentFormContext);
    const contextMessages: AIMessage[] = [];

    if (!formIntent.isForm) {
      const genericListFollowUp =
        /^(?:list|show|display)\s+(?:them|those)(?:\s+(?:all|down))?[?.!]*$/i.test(
          latestUserMessage
        );
      if (!genericListFollowUp) {
        try {
          const weatherIntent = await getWeatherIntent(latestUserMessage, trace);
          const city = typeof weatherIntent.city === "string" ? weatherIntent.city : "";
          if (weatherIntent.isWeather && city) {
            try {
              const baseUrl =
                process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
              const [currentRes, forecastRes, historicalRes] = await Promise.all([
                fetch(`${baseUrl}/api/weather/current?name=${encodeURIComponent(city)}`),
                fetch(`${baseUrl}/api/weather/forecast?name=${encodeURIComponent(city)}`),
                fetch(`${baseUrl}/api/weather/historical?name=${encodeURIComponent(city)}`),
              ]);

              const current = await currentRes.json();
              const forecast = await forecastRes.json();
              const historical = await historicalRes.json();
              const contextPrompt = await getCachedPrompt("weather_context_wrapper");
              contextMessages.push({
                role: "system",
                content: contextPrompt.compile({
                  city,
                  temp: current.current?.temperature_2m ?? "N/A",
                  humidity: current.current?.relative_humidity_2m ?? "N/A",
                  wind: current.current?.wind_speed_10m ?? "N/A",
                  forecast: JSON.stringify(forecast),
                  historical: JSON.stringify(historical),
                }),
              });
            } catch (weatherError) {
              console.error("Weather API Error:", weatherError);
            }
          }
        } catch (weatherIntentError) {
          console.warn("Weather intent unavailable:", weatherIntentError);
        }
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
        const searchTitle = formIntent.arguments.searchTitle;
        const relevantResult =
          typeof searchTitle === "string"
            ? filterFormListResult(mcpResult, searchTitle)
            : mcpResult;
        contextMessages.push({
          role: "system",
          content: [
            "Authoritative Form Studio data for the latest user request:",
            JSON.stringify(relevantResult),
            "Answer only about the requested form using this data. If matchingForms is empty, say that the form was not found. Do not reuse details from earlier assistant messages.",
          ].join("\n"),
        });
      } catch (formError) {
        const message = formError instanceof Error ? formError.message : String(formError);
        console.error("Form Studio MCP Error:", message);
        trace?.update({ output: { errorMessage: message } });
        return NextResponse.json(
          { error: "Unable to retrieve form data", details: message },
          { status: 502 }
        );
      }
    }

    // The session contains completed turns; append the current user turn once.
    const fullMessages = historyManager.buildMessagesForAI(
      compiledAssistantPrompt,
      latestUserMessage
    );
    const messagesWithContext: AIMessage[] = [
      fullMessages[0],
      {
        role: "system",
        content: "You are this app's chat assistant for transcripts, Form Studio, weather, and general requests—not a weather-only assistant. Answer the latest user message in this request, treating earlier turns as context only. Use current tool data as authoritative and never invent missing details.",
      },
      ...contextMessages,
      ...fullMessages.slice(1),
    ];

    const result = await callAI({
      messages: messagesWithContext,
      model: AI_DEFAULTS.model,
      temperature: 0.3,
      maxTokens: 2048,
      traceName: "ai-transcript-endpoint",
      generationName: "final-response-generation",
    });

    trace?.update({ output: result.text });
    await historyManager.addExchange(latestUserMessage, result.text);

    const formatted = formatResponse(result.text);
    return NextResponse.json(
      {
        response: formatted.rawText,
        formatted: formatted.blocks,
        hasBullets: formatted.hasBullets,
        hasHeadings: formatted.hasHeadings,
        hasBold: formatted.hasBold,
        wordCount: formatted.wordCount,
        sessionId: historyManager.serialize(),
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    console.error("AI transcript API error:", error);
    const message = error instanceof Error ? error.message : String(error);
    trace?.update({ output: { errorMessage: message } });

    return NextResponse.json(
      { error: "Failed to generate a chat response", details: message },
      { status: 500 }
    );
  } finally {
    await langfuse?.flushAsync();
  }
}
