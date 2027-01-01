import { NextRequest, NextResponse } from "next/server";
import { chatAI, AI_DEFAULTS } from "@ai-chatbot/backend/services/ai";
import { langfuse } from "../ai-transcript/langfuse";

const fallbackSystemPrompt = `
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

const pendingRequests = new Map<string, Promise<string>>();

async function resolveSystemPrompt(
  promptName: string,
  variables: Record<string, any> = {}
) {
  try {
    const langfusePrompt = await langfuse.getPrompt(promptName);

    if (!langfusePrompt) {
      console.error("Prompt not found:", promptName);
      return fallbackSystemPrompt;
    }

    const compiledPrompt =
      typeof langfusePrompt.compile === "function"
        ? langfusePrompt.compile(variables)
        : langfusePrompt.prompt;

    return typeof compiledPrompt === "string"
      ? compiledPrompt
      : JSON.stringify(compiledPrompt);
  } catch (err) {
    console.error(
      `Failed to fetch Langfuse prompt: ${promptName}`,
      err
    );

    return fallbackSystemPrompt;
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const {
      systemPrompt,
      variables = {},
      temperature = 0.3,
      maxTokens = 180,
    } = body;

    if (!systemPrompt) {
      return NextResponse.json(
        {
          error: "systemPrompt is required",
        },
        {
          status: 400,
        }
      );
    }

    const resolvedSystemPrompt = await resolveSystemPrompt(
      systemPrompt,
      variables
    );

    const cacheKey = JSON.stringify({
      systemPrompt,
      variables,
      temperature,
      maxTokens,
    });

    if (pendingRequests.has(cacheKey)) {
      const text = await pendingRequests.get(cacheKey)!;

      return NextResponse.json({
        text,
      });
    }

    const promise = (async () => {
      try {
        const result = await chatAI(
          resolvedSystemPrompt,
          "Generate the requested summary.",
          {
            model: AI_DEFAULTS.model,
            temperature,
            maxTokens,
            traceName: "ai-generate",
            generationName: "ai-summary-generation",
          }
        );

        return result.text;
      } catch (error) {
        throw error;
      }
    })();

    pendingRequests.set(cacheKey, promise);

    try {
      const text = await promise;

      return NextResponse.json({
        text,
      });
    } finally {
      pendingRequests.delete(cacheKey);
      await langfuse.flushAsync();
    }
  } catch (error: any) {
    console.error("AI Generate Error:", error);

    return NextResponse.json(
      {
        error: error.message,
      },
      {
        status: 500,
      }
    );
  }
}