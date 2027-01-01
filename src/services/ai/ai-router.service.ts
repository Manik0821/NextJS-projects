"use server";

import { langfuse, langfusePromptClient } from "@/lib/observability/langfuse";
import { schedulerService } from "@/services/scheduler/scheduler.service";
import { getCachedPrompt } from "@/app/api/ai/ai-transcript/prompts";
import { getWeatherIntent } from "@/app/api/ai/ai-transcript/weather-intent";
import { callAI } from "@/services/ai";
import { MODELS } from "@/models/models";

/**
 * Central AI routing service that handles all AI requests across the application
 * Routes based on task type and consolidates Langfuse tracing
 */

/**
 * Route AI request to the appropriate handler based on the request type
 * @param requestType The type of AI task (scheduler, transcript, generate, etc.)
 * @param payload The request payload with message and context
 * @returns AI response
 */
export async function routeAIRequest(
  requestType: "scheduler" | "transcript" | "generate" | "weather-insights",
  payload: any
): Promise<AnyObject> {
  try {
    switch (requestType) {
      case "scheduler":
        return await handleSchedulerAI(payload);
      
      case "transcript":
        return await handleTranscriptAI(payload);
      
      case "generate":
        return await handleGenerateAI(payload);
      
      case "weather-insights":
        return await handleWeatherInsightsAI(payload);
      
      default:
        throw new Error(`Unknown AI request type: ${requestType}`);
    }
  } catch (error: any) {
    console.error(`AI Router [${requestType}] Error:`, error);
    return {
      success: false,
      error: error.message || "Unknown AI error",
    };
  }
}

/**
 * Handle scheduler AI requests (task planning, scheduling)
 */
async function handleSchedulerAI(payload: any): Promise<AnyObject> {
  const { message, selectedDate, currentDate, confirm } = payload;
  
  if (!message || !message.trim()) {
    return { success: false, error: "Message is required" };
  }

  const result = await schedulerService.executeIntent({
    message,
    selectedDate,
    currentDate,
    confirm: confirm ?? false,
  });

  return {
    success: true,
    parsed: { intent: result.intent, task: result.task },
    result: result.result,
  };
}

/**
 * Handle AI transcript requests (chat/transcription)
 */
async function handleTranscriptAI(payload: any): Promise<AnyObject> {
  const { history } = payload;
  
  if (!history || !Array.isArray(history)) {
    return { error: "Chat conversation history payload is required" };
  }

  // Use the existing ai-transcript route logic
  const latestUserMessage = [...history]
    .reverse()
    .find((msg: any) => msg.role === "user");

  if (!latestUserMessage) {
    return { error: "No user message found in history" };
  }

  // Get weather intent if applicable (with Langfuse trace for tracking)
  const trace = langfuse ? langfuse.trace({ name: "ai-transcript-intent-classification" }) : null;
  const { isWeather, city } = await getWeatherIntent(latestUserMessage.content, trace);

  const fullMessages: any[] = [];

  if (isWeather && city) {
    // Fetch weather data
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
    
    const [currentRes, forecastRes, historicalRes] = await Promise.all([
      fetch(`${baseUrl}/api/weather/current?name=${encodeURIComponent(city)}`),
      fetch(`${baseUrl}/api/weather/forecast?name=${encodeURIComponent(city)}`),
      fetch(`${baseUrl}/api/weather/historical?name=${encodeURIComponent(city)}`)
    ]);

    const current = await currentRes.json();
    const forecast = await forecastRes.json();
    const historical = await historicalRes.json();

    // Add weather context prompt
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
  }

  // Add system prompt
  const assistantPrompt = await getCachedPrompt("weather_assistant_main");
  const compiledAssistantPrompt = assistantPrompt.compile();

  fullMessages.push({
    role: "system",
    content: compiledAssistantPrompt,
  });

  // Add conversation history
  fullMessages.push(...history);

  // Generate AI response via central service
  const result = await callAI({
    messages: fullMessages,
    model: MODELS.NEMOTRON_LIGHTNING,
    temperature: 0.3,
    maxTokens: 2048,
    traceName: "ai-transcript",
    generationName: "final-response-generation",
  });

  return { success: true, response: result.text };
}

/**
 * Handle general AI generation requests
 */
async function handleGenerateAI(payload: any): Promise<AnyObject> {
  const { systemPrompt, variables = {}, temperature = 0.3, maxTokens = 2048 } = payload;

  if (!systemPrompt) {
    return { error: "systemPrompt is required" };
  }

  // Resolve Langfuse prompt
  const resolvedSystemPrompt = await resolveSystemPrompt(systemPrompt, variables);

  const trace = langfuse ? langfuse.trace({
    name: "ai-generate",
    metadata: {
      promptName: systemPrompt,
      environment: process.env.NODE_ENV,
    },
  }) : null;

  const generation = trace ? trace.generation({
    name: "ai-summary-generation",
    model: MODELS.NEMOTRON_LIGHTNING,
    modelParameters: {
      temperature,
      maxTokens,
    },
    input: {
      systemPrompt: resolvedSystemPrompt,
      variables,
    },
  }) : null;

  try {
    const result = await callAI({
      messages: [
        {
          role: "system",
          content: resolvedSystemPrompt,
        },
        {
          role: "user",
          content: "Generate the requested summary.",
        },
      ],
      model: MODELS.NEMOTRON_LIGHTNING,
      temperature,
      maxTokens,
      traceName: "ai-generate",
      generationName: "ai-summary-generation",
    });

    const text = result.text;

    generation?.end({
      output: text,
      usage: result.usage,
    });

    trace?.update({ output: text });

    return { success: true, text };
  } catch (error: any) {
    generation?.end({
      output: { error: error.message },
    });

    trace?.update({ output: { error: error.message } });

    throw error;
  }
}

/**
 * Handle weather insights AI requests
 */
async function handleWeatherInsightsAI(payload: any): Promise<AnyObject> {
  const { city, context } = payload;

  if (!city) {
    return { error: "City is required for weather insights" };
  }

  // Fetch weather data
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
  
  const [currentRes, forecastRes, historicalRes] = await Promise.all([
    fetch(`${baseUrl}/api/weather/current?name=${encodeURIComponent(city)}`),
    fetch(`${baseUrl}/api/weather/forecast?name=${encodeURIComponent(city)}`),
    fetch(`${baseUrl}/api/weather/historical?name=${encodeURIComponent(city)}`)
  ]);

  const current = await currentRes.json();
  const forecast = await forecastRes.json();
  const historical = await historicalRes.json();

  // Build weather context prompt
  const contextPrompt = await getCachedPrompt("weather_insights_prompt");
  const weatherContext = contextPrompt.compile({
    city: city,
    temp: current.current?.temperature_2m ?? "N/A",
    humidity: current.current?.relative_humidity_2m ?? "N/A",
    wind: current.current?.wind_speed_10m ?? "N/A",
    forecast: JSON.stringify(forecast.slice(0, 7)),
    historical: JSON.stringify(historical.daily?.slice(0, 7) ?? []),
    context,
  });

  return { success: true, weatherContext };
}

/**
 * Resolve Langfuse prompt by name
 */
async function resolveSystemPrompt(
  promptName: string,
  variables: Record<string, any> = {}
): Promise<string> {
  if (!langfusePromptClient) {
    console.error("Langfuse prompt client is not initialized.");
    return `
You are a concise AI assistant.

Rules:
- Ignore raw JavaScript object syntax.
- If objects appear in the prompt, extract useful information only.
- Never mention "[object Object]".
- Answer naturally.
- Keep responses brief and readable.
- Do not say things like given incomplete info or analysis of.
- Give answer from whatever you have got.
`;
  }

  try {
    const langfusePrompt = await langfusePromptClient.prompt.get(promptName, {
      label: "production",
    });

    if (!langfusePrompt) {
      console.error(`Prompt not found: ${promptName}`);
      return `
You are a concise AI assistant.

Rules:
- Ignore raw JavaScript object syntax.
- If objects appear in the prompt, extract useful information only.
- Never mention "[object Object]".
- Answer naturally.
- Keep responses brief and readable.
- Do not say things like given incomplete info or analysis of.
- Give answer from whatever you have got.
`;
    }

    const compiledPrompt =
      typeof langfusePrompt.compile === "function"
        ? langfusePrompt.compile(variables)
        : langfusePrompt.prompt;

    return typeof compiledPrompt === "string"
      ? compiledPrompt
      : JSON.stringify(compiledPrompt);
  } catch (err) {
    console.error(`Failed to fetch Langfuse prompt: ${promptName}`, err);
    
    return `
You are a concise AI assistant.

Rules:
- Ignore raw JavaScript object syntax.
- If objects appear in the prompt, extract useful information only.
- Never mention "[object Object]".
- Answer naturally.
- Keep responses brief and readable.
- Do not say things like given incomplete info or analysis of.
- Give answer from whatever you have got.
`;
  }
}

/**
 * Type helpers
 */
type AnyObject = Record<string, any>;
