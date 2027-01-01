import { callAI } from "@/services/ai";
import { MODELS } from "@/models/models";
import { getCachedPrompt } from "./prompts";

// Pass the active trace into the function to tie them together
export async function getWeatherIntent(question: string, trace: any) {
  // Use a local classifier prompt when Langfuse is unavailable.
  const langfusePrompt = await getCachedPrompt("weather_intent_classifier");
  const compiledSystemPrompt = langfusePrompt.compile();

  const messages = [
    {
      role: "system" as const,
      content: compiledSystemPrompt,
    },
    {
      role: "user" as const,
      content: question,
    },
  ];

  // 4. Create a generation block inside your Langfuse trace (if tracing is available)
  const generation = trace?.generation?.({
    name: "weather-intent-classification",
    model: MODELS.NEMOTRON_LIGHTNING,
    modelParameters: { temperature: 0, max_tokens: 2048 },
    input: messages,
    prompt: langfusePrompt.isFallback ? undefined : langfusePrompt,
  });

  const result = await callAI({
    messages,
    model: MODELS.NEMOTRON_LIGHTNING,
    temperature: 0,
    maxTokens: 2048,
    traceName: "ai-transcript-endpoint",
    generationName: "weather-intent-classification",
  });

  const raw = result.text || "{}";

  // 5. Complete the Langfuse generation log
  generation?.end?.({
    output: raw,
    usage: result.usage,
  });

  try {
    return JSON.parse(raw.replace(/```json|```/g, ""));
  } catch {
    return {
      isWeather: false,
      city: "",
    };
  }
}