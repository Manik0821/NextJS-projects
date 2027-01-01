import { langfusePromptClient } from "@/lib/observability/langfuse";

const promptCache = new Map<string, any>();

export async function getCachedPrompt(name: string) {
  const cached = promptCache.get(name);

  if (cached) {
    return cached;
  }

  if (!langfusePromptClient) {
    throw new Error("Langfuse prompt client is not initialized");
  }

  const prompt = await langfusePromptClient.prompt.get(name, {
    label: "latest",
  });

  promptCache.set(name, prompt);

  return prompt;
}
