import { NextRequest, NextResponse } from "next/server";
import { chatAI, AI_DEFAULTS } from "@weather/backend/services/ai";

const pendingRequests = new Map<string, Promise<string>>();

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
          systemPrompt,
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
