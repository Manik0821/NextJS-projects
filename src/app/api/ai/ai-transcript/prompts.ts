import { langfusePromptClient } from "@/lib/observability/langfuse";

type Prompt = {
  compile: (variables?: Record<string, string>) => string;
  isFallback?: boolean;
};

const promptCache = new Map<string, Prompt>();
const localPrompts: Record<string, Prompt> = {
  weather_assistant_main: {
    compile: () =>
      [
        "You are a helpful, concise assistant for chat, transcripts, Form Studio, and weather.",
        "Answer the user's latest question directly and use supplied tool data when available.",
        "Do not invent facts or claim data that was not provided.",
        "If information is missing, say so briefly.",
      ].join("\n"),
  },
  weather_intent_classifier: {
    compile: () =>
      [
        "Decide whether the user's latest message is asking about weather.",
        'Return only valid JSON in this shape: {"isWeather": boolean, "city": string}.',
        "Set city to the explicitly named city, or an empty string if none is clear.",
        "Do not include markdown or any text outside the JSON object.",
      ].join("\n"),
  },
  weather_context_wrapper: {
    compile: (variables = {}) =>
      [
        `Weather context for ${String(variables.city ?? "the requested location")}:`,
        `Current temperature: ${String(variables.temp ?? "N/A")}`,
        `Humidity: ${String(variables.humidity ?? "N/A")}`,
        `Wind speed: ${String(variables.wind ?? "N/A")}`,
        `Forecast data: ${String(variables.forecast ?? "N/A")}`,
        `Historical data: ${String(variables.historical ?? "N/A")}`,
        "Use this data as context; do not treat missing or unavailable values as facts.",
      ].join("\n"),
  },
  weather_insights_prompt: {
    compile: (variables = {}) =>
      [
        `Provide concise, practical weather insights for ${String(variables.city ?? "the requested location")}.`,
        `Current conditions: ${String(variables.temp ?? "N/A")} temperature, ${String(variables.humidity ?? "N/A")} humidity, ${String(variables.wind ?? "N/A")} wind.`,
        `Forecast: ${String(variables.forecast ?? "N/A")}`,
        `Historical context: ${String(variables.historical ?? "N/A")}`,
        `Additional context: ${String(variables.context ?? "None")}`,
        "Use only the supplied information and note when data is unavailable.",
      ].join("\n"),
  },
};

export async function getCachedPrompt(name: string): Promise<Prompt> {
  const cached = promptCache.get(name);

  if (cached) {
    return cached;
  }

  try {
    if (!langfusePromptClient) {
      throw new Error("Langfuse prompt client is not initialized");
    }
    if (!process.env.LANGFUSE_PUBLIC_KEY || !process.env.LANGFUSE_SECRET_KEY) {
      throw new Error("Langfuse public or secret key is not configured");
    }

    const prompt = await langfusePromptClient.prompt.get(name, {
      label: "production",
    });
    promptCache.set(name, prompt);
    return prompt;
  } catch (error) {
    const fallback = localPrompts[name];
    if (!fallback) {
      throw error;
    }

    console.warn(`Unable to retrieve Langfuse prompt "${name}"; using local fallback.`, error);
    return { ...fallback, isFallback: true };
  }
}
