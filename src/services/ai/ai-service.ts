import OpenAI from "openai";
import { MODELS } from "@/models/models";
import { langfuse } from "@/lib/observability/langfuse";

/**
 * Default AI configuration values.
 * These are used when no override is provided by the caller.
 */
export const AI_DEFAULTS = {
  model: MODELS.NEMOTRON_LIGHTNING,
  temperature: 0.3,
  maxTokens: 1024,
  effort: "medium" as const,
} as const;

/**
 * Supported AI effort levels. Maps to temperature ranges.
 */
export type AIEffort = "low" | "medium" | "high";

const EFFORT_TO_TEMPERATURE: Record<AIEffort, number> = {
  low: 0,
  medium: 0.3,
  high: 0.7,
};

/**
 * Centralized OpenAI client. All AI calls across the application should use
 * this client (via callAI) rather than instantiating their own.
 */
export const openai = new OpenAI({
  apiKey: process.env.NVIDIA_API_KEY1,
  baseURL: process.env.NVIDIA_BASE_URL,
});

/**
 * Parameters for a single AI call.
 */
export interface AIRequestParams {
  /** The model to use (defaults to AI_DEFAULTS.model) */
  model?: string;
  /** Effort level: "low", "medium", or "high" (defaults to "medium") */
  effort?: AIEffort;
  /** Temperature (overrides effort-based default if provided) */
  temperature?: number;
  /** Max tokens (defaults to AI_DEFAULTS.maxTokens) */
  maxTokens?: number;
  /** System prompt */
  systemPrompt?: string;
  /** User message */
  userPrompt?: string;
  /** Full messages array (alternative to systemPrompt/userPrompt) */
  messages?: OpenAI.Chat.Completions.ChatCompletionMessageParam[];
  /** Optional Langfuse trace name for observability */
  traceName?: string;
  /** Optional Langfuse generation name */
  generationName?: string;
}

/**
 * Result of an AI call.
 */
export interface AIResponse {
  text: string;
  model: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
}

/**
 * Central AI call function. Handles defaults, effort mapping, overrides,
 * and optional Langfuse tracing.
 *
 * This is the single entry point for all AI calls. Application code should
 * call this instead of instantiating OpenAI directly.
 */
export async function callAI(params: AIRequestParams): Promise<AIResponse> {
  const {
    model = AI_DEFAULTS.model,
    effort = AI_DEFAULTS.effort,
    temperature = EFFORT_TO_TEMPERATURE[effort],
    maxTokens = AI_DEFAULTS.maxTokens,
    systemPrompt,
    userPrompt,
    messages,
    traceName,
    generationName = "ai-generation",
  } = params;

  // Build messages array
  const finalMessages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] =
    messages ?? [];

  if (systemPrompt && finalMessages.length === 0) {
    finalMessages.unshift({ role: "system", content: systemPrompt });
  }

  if (userPrompt && finalMessages.length === 0) {
    finalMessages.push({ role: "user", content: userPrompt });
  }

  // Optional Langfuse tracing
  let trace: any = null;
  let generation: any = null;

  if (traceName && langfuse) {
    try {
      trace = langfuse.trace({
        name: traceName,
        metadata: {
          model,
          environment: process.env.NODE_ENV,
        },
      });

      generation = trace.generation({
        name: generationName,
        model,
        modelParameters: {
          temperature,
          maxTokens,
        },
        input: finalMessages,
      });
    } catch (traceError) {
      console.warn("Langfuse trace creation failed:", traceError);
    }
  }

  try {
    const baseUrl =
      process.env.NVIDIA_BASE_URL ?? "https://integrate.api.nvidia.com/v1";
    const apiKey = process.env.NVIDIA_API_KEY1;
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature,
        max_tokens: maxTokens,
        messages: finalMessages,
      }),
    });

    if (!response.ok) {
      const details = await response.text();
      throw new Error(`NVIDIA API error ${response.status}: ${details}`);
    }

    const completion = await response.json();
    const choice = completion.choices?.[0];
    const message = choice?.message as
      | { content?: string; reasoning_content?: string }
      | undefined;
    const text =
      message?.content?.trim() ||
      message?.reasoning_content?.trim() ||
      "";

    if (generation) {
      generation.end({
        output: text,
        usage: {
          promptTokens: completion.usage?.prompt_tokens,
          completionTokens: completion.usage?.completion_tokens,
        },
      });
      trace?.update({ output: text });
    }

    return {
      text,
      model,
      usage: {
        promptTokens: completion.usage?.prompt_tokens,
        completionTokens: completion.usage?.completion_tokens,
        totalTokens: completion.usage?.total_tokens,
      },
    };
  } catch (error: any) {
    if (generation) {
      generation.end({
        output: { error: error.message },
      });
      trace?.update({ output: { error: error.message } });
    }
    throw error;
  }
}

/**
 * Convenience wrapper for simple chat completions with a system + user prompt.
 */
export async function chatAI(
  systemPrompt: string,
  userPrompt: string,
  overrides?: Partial<
    Pick<
      AIRequestParams,
      "model" | "effort" | "temperature" | "maxTokens" | "traceName" | "generationName"
    >
  >
): Promise<AIResponse> {
  return callAI({
    systemPrompt,
    userPrompt,
    ...overrides,
  });
}

/**
 * Convenience wrapper for raw messages array.
 */
export async function messagesAI(
  messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[],
  overrides?: Partial<
    Pick<
      AIRequestParams,
      "model" | "effort" | "temperature" | "maxTokens" | "traceName" | "generationName"
    >
  >
): Promise<AIResponse> {
  return callAI({
    messages,
    ...overrides,
  });
}
