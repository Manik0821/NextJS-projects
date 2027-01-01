import { callAI } from "@ai-chatbot/backend/services/ai";
import { langfuse } from "./langfuse";
import { MODELS } from "@ai-chatbot/backend/models/models";

// Pass the active trace into the function to tie them together
export async function getWeatherIntent(question: string, trace: any) {
  // 3. Fetch prompt from Langfuse (looks for "production" label by default)
  const langfusePrompt = await langfuse.getPrompt("weather_intent_classifier");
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

  // 4. Create a generation block inside your Langfuse trace
  const generation = trace.generation({
    name: "weather-intent-classification",
    model: MODELS.NEMOTRON_LIGHTNING,
    modelParameters: { temperature: 0, max_tokens: 100 },
    input: messages,
    prompt: langfusePrompt, // Links the version to this run
  });

  const result = await callAI({
    messages,
    model: MODELS.NEMOTRON_LIGHTNING,
    temperature: 0,
    maxTokens: 100,
    traceName: "ai-transcript-endpoint",
    generationName: "weather-intent-classification",
  });

  const raw = result.text || "{}";

  // 5. Complete the Langfuse generation log
  generation.end({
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