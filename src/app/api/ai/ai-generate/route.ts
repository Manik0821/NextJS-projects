import { NextRequest, NextResponse } from "next/server";
import { chatAI, AI_DEFAULTS } from "@/services/ai";
import { langfuse } from "@/lib/observability/langfuse";
import { langfusePromptClient } from "@/lib/observability/langfuse";
import { formatResponse } from "@/services/formatting";

const fallbackSystemPrompt = `
You are a concise AI assistant.

Rules:
- Ignore raw JavaScript object syntax.
- If objects appear in the prompt, extract useful information only.
- Never mention "[object Object]".
- Answer using bullet points only - no long paragraphs.
- Keep each bullet point brief and readable.
- Do not say things like given incomplete info or analysis of.
- Give answer from whatever you have got.
- Format weather data as bullet points with day, high/low temperature, and rain status.
- Format movie data as bullet points with title, year, rating, and overview.
`;

const pendingRequests = new Map<string, Promise<string>>();

async function resolveSystemPrompt(
  promptName: string,
  variables: Record<string, any> = {}
) {
  if (!langfusePromptClient) {
    console.error("Langfuse prompt client is not initialized.");
    return fallbackSystemPrompt;
  }

  try {
    const langfusePrompt = await langfusePromptClient.prompt.get(promptName, {
      label: "production",
    });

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
      maxTokens = 2048,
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

    // Always enforce bullet point formatting regardless of Langfuse prompt content
    const bulletPointSystemPrompt = resolvedSystemPrompt + `

IMPORTANT: Format your response using bullet points only. Do not write long paragraphs.
- Use bullet points for each key point
- Keep each bullet point brief and readable
- For weather data: format as "- Day: High X°C, Low Y°C (rain status)"
- For movie data: format as "- Title (Year): Rating, brief overview"
- Do not write continuous paragraphs`;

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
          bulletPointSystemPrompt,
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

      // Format the AI response using the formatting service
      const formatted = formatResponse(text);

      return NextResponse.json({
        text: formatted.rawText,
        formatted: formatted.blocks,
        hasBullets: formatted.hasBullets,
        hasHeadings: formatted.hasHeadings,
        hasBold: formatted.hasBold,
        wordCount: formatted.wordCount,
      });
    } finally {
      pendingRequests.delete(cacheKey);
      await langfuse?.flushAsync();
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
