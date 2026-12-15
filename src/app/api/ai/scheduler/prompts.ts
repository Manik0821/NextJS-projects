import { langfuse } from "@/lib/observability/langfuse";

const promptCache = new Map<string, any>();

export async function getCachedPrompt(name: string) {
  const cached = promptCache.get(name);

  if (cached) {
    return cached;
  }

  const prompt = await langfuse.getPrompt(name, undefined, {
    label: "latest",
  });

  promptCache.set(name, prompt);

  return prompt;
}
