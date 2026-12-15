import { NextResponse } from "next/server";

import { formatDate } from "./helper";
import { runSchedulerRequest } from "./scheduler.service";

import {
  createSchedulerTrace,
  safeFlushLangfuse,
  updateTrace,
} from "./observability";

import type {
  SchedulerAIRequest,
} from "./types";

import {
  safeJsonParse,
  normalizeParsedDates,
  normalizeLookupFields,
  getFallbackSchedulerIntent,
  executeSchedulerAction,
  BASE_URL,
  openaiClient,
  createActionGeneration,
  endGeneration,
  SCHEDULER_MODEL,
} from "./helper";
import { getCachedPrompt as promptLoader } from "./prompts";

const fallbackPrompt = {
  compile: (vars: any) =>
    `You are a scheduler AI. Extract intent from user message.
Current date: ${vars.currentDate}
Selected date: ${vars.selectedDate}

User message: {{userMessage}}

Return JSON with intent and task details.`,
};

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const requestId = crypto.randomUUID();
  const startedAt = Date.now();

  console.log(
    `[AI Scheduler][${requestId}] POST request started`
  );

  const trace = createSchedulerTrace({
    requestId,
  });

  // Check if client wants streaming
  const url = new URL(request.url);
  const wantsStream = url.searchParams.get("stream") === "true";

  try {
    const body = await parseRequestBody(
      request,
      requestId
    );

    console.log(`[AI Scheduler][${requestId}] Body after parse:`, JSON.stringify(body));
    console.log(`[AI Scheduler][${requestId}] Body.message:`, body.message);
    console.log(`[AI Scheduler][${requestId}] Body.context:`, body.context);

    const selectedDate =
      body.context?.selectedDate ??
      formatDate(new Date());

    const currentDate =
      body.context?.currentDate ??
      formatDate(new Date());

    console.log(
      `[AI Scheduler][${requestId}] Request input:`,
      {
        message: body.message,
        selectedDate,
        currentDate,
        confirm: body.confirm ?? false,
        stream: wantsStream,
      }
    );

    const validationResponse =
      validateMessage(
        body,
        requestId
      );

    if (validationResponse) {
      updateTrace(
        trace,
        {
          output: {
            error: "Missing message",
          },
        },
        requestId
      );

      return validationResponse;
    }

    updateTrace(
      trace,
      {
        input: {
          message: body.message,
          selectedDate,
          currentDate,
        },
      },
      requestId
    );

    if (wantsStream) {
      return streamSchedulerResponse({
        body,
        selectedDate,
        currentDate,
        requestId,
        trace,
        startedAt,
      });
    }

    const { parsed, result } =
      await runSchedulerRequest({
        body,
        selectedDate,
        currentDate,
        requestId,
        trace,
      });

    await safeFlushLangfuse(
      requestId
    );

    console.log(
      `[AI Scheduler][${requestId}] Request completed in ${
        Date.now() - startedAt
      }ms`
    );

    return NextResponse.json(
      {
        success: true,
        requestId,
        parsed,
        result,
      },
      {
        status: 200,
      }
    );
  } catch (error: unknown) {
    return handleSchedulerError({
      error,
      trace,
      requestId,
      startedAt,
    });
  }
}

async function streamSchedulerResponse({
  body,
  selectedDate,
  currentDate,
  requestId,
  trace,
  startedAt,
}: {
  body: SchedulerAIRequest;
  selectedDate: string;
  currentDate: string;
  requestId: string;
  trace: any;
  startedAt: number;
}) {
  const encoder = new TextEncoder();
  
  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (event: string, data: any) => {
        const payload = `event: ${event}\n${JSON.stringify(data)}\n\n`;
        controller.enqueue(encoder.encode(payload));
      };

      try {
        // Send initial status
        sendEvent("status", {
          stage: "starting",
          message: "Processing your request...",
        });

        // Run the scheduler request with progress updates
        const { parsed, result } = await runSchedulerRequestWithStreaming({
          body,
          selectedDate,
          currentDate,
          requestId,
          trace,
          onProgress: (stage: string, message: string, data?: any) => {
            sendEvent("status", { stage, message, data });
          },
        });

        await safeFlushLangfuse(requestId);

        console.log(
          `[AI Scheduler][${requestId}] Request completed in ${
            Date.now() - startedAt
          }ms`
        );

        // Send final result
        sendEvent("result", {
          success: true,
          requestId,
          parsed,
          result,
        });

        controller.close();
      } catch (error: unknown) {
        const message =
          error instanceof Error
            ? error.message
            : "Unknown scheduler error.";

        const status =
          error instanceof SchedulerRequestError
            ? error.status
            : isTimeoutError(message)
              ? 504
              : 500;

        console.error(
          `[AI Scheduler][${requestId}] Request failed after ${
            Date.now() - startedAt
          }ms`
        );
        console.error(error);

        updateTrace(
          trace,
          {
            output: {
              errorMessage: message,
            },
          },
          requestId
        );

        await safeFlushLangfuse(requestId);

        sendEvent("error", {
          success: false,
          requestId,
          message:
            status === 504
              ? "The AI provider took too long to respond."
              : status === 400
                ? message
                : "AI scheduler action failed.",
          details:
            status === 400
              ? undefined
              : message,
        });

        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
    },
  });
}

async function runSchedulerRequestWithStreaming({
  body,
  selectedDate,
  currentDate,
  requestId,
  trace,
  onProgress,
}: {
  body: SchedulerAIRequest;
  selectedDate: string;
  currentDate: string;
  requestId: string;
  trace: any;
  onProgress: (stage: string, message: string, data?: any) => void;
}): Promise<{ parsed: any; result: any }> {
  console.log(
    `[AI Scheduler][${requestId}] Starting intent extraction`
  );

  onProgress("intent", "Extracting intent from your message...");

  const intentStartedAt = Date.now();

  let parsed: any =
    await getSchedulerIntentWithStreaming(
      body.message.trim(),
      selectedDate,
      currentDate,
      trace,
      onProgress
    );

  console.log(
    `[AI Scheduler][${requestId}] Intent extracted in ${
      Date.now() - intentStartedAt
    }ms`
  );

  console.dir(parsed, {
    depth: null,
  });

  onProgress("normalize", "Normalizing dates and fields...");

  parsed = normalizeParsedDates(
    parsed,
    body.message,
    selectedDate,
    currentDate
  );

  console.log(
    `[AI Scheduler][${requestId}] After date normalization`
  );

  console.dir(parsed, {
    depth: null,
  });

  parsed = normalizeLookupFields(
    parsed,
    selectedDate
  );

  console.log(
    `[AI Scheduler][${requestId}] After lookup normalization`
  );

  console.dir(parsed, {
    depth: null,
  });

  if (body.confirm === true) {
    parsed.confirm = true;

    console.log(
      `[AI Scheduler][${requestId}] Confirmation applied`
    );
  }

  onProgress("execute", "Executing scheduler action...", { intent: parsed.intent });

  const actionGeneration =
    createActionGeneration(
      trace,
      parsed,
      requestId
    );

  console.log(
    `[AI Scheduler][${requestId}] Executing action: ${parsed.intent}`
  );

  const actionStartedAt = Date.now();

  const result =
    await executeSchedulerAction(
      parsed,
      selectedDate,
      BASE_URL
    );

  console.log(
    `[AI Scheduler][${requestId}] Action completed in ${
      Date.now() - actionStartedAt
    }ms`
  );

  console.dir(result, {
    depth: null,
  });

  endGeneration(
    actionGeneration,
    result,
    requestId
  );

  updateTrace(
    trace,
    {
      output: {
        parsed,
        result,
      },
    },
    requestId
  );

  onProgress("complete", "Done!", { result });

  return {
    parsed,
    result,
  };
}

async function getSchedulerIntentWithStreaming(
  userMessage: string,
  selectedDate: string,
  currentDate: string,
  trace: any,
  _onProgress: (stage: string, message: string, data?: any) => void
): Promise<any> {
  console.log("[Scheduler Intent] Loading prompt...");

  let prompt: any;
  try {
    prompt = await promptLoader(
      "Next-JS/Scheduler/scheduler_intent_extractor"
    );
    console.log("[Scheduler Intent] Prompt loaded from Langfuse");
  } catch (error) {
    console.warn(
      "[Scheduler Intent] Failed to load prompt from Langfuse, using fallback:",
      error
    );
    prompt = fallbackPrompt;
  }

  const compiledPrompt = prompt.compile({
    selectedDate,
    currentDate,
  });

  // Langfuse chat prompts compile to an array of messages; extract the system content
  const systemContent =
    Array.isArray(compiledPrompt) && compiledPrompt.length > 0
      ? compiledPrompt[0]?.content ?? ""
      : typeof compiledPrompt === "string"
        ? compiledPrompt
        : "";

  console.log("[Scheduler Intent] Prompt loaded");
  console.log("[Scheduler Intent] Calling NVIDIA model...");

  let generation: any = null;

  try {
    generation = trace?.generation({
      name: "scheduler-intent-extraction",
      model: SCHEDULER_MODEL,
      input: {
        userMessage,
        selectedDate,
        currentDate,
      },
      prompt,
    });
  } catch (error) {
    console.warn(
      "[Scheduler Intent] Langfuse generation failed:",
      error
    );
  }

  try {
    const completion =
      await openaiClient.chat.completions.create(
        {
          model: SCHEDULER_MODEL,
          temperature: 0,
          max_tokens: 1000,
          messages: [
            {
              role: "system",
              content: systemContent,
            },
            {
              role: "user",
              content: userMessage,
            },
          ],
        },
        {
          timeout: 120_000,
          maxRetries: 0,
        }
      );

    const raw =
      completion.choices?.[0]?.message?.content ??
      (completion.choices?.[0]?.message as any)?.reasoning_content ??
      "";

    console.log("[Scheduler Intent] NVIDIA response:");
    console.log(raw);

    const parsed =
      safeJsonParse<any>(raw);

    if (!parsed) {
      console.error(
        "[Scheduler Intent] Invalid JSON returned by NVIDIA"
      );

      return {
        intent: "unknown",
      };
    }

    try {
      generation?.end({
        output: parsed,
        usage: {
          promptTokens:
            completion.usage?.prompt_tokens,
          completionTokens:
            completion.usage?.completion_tokens,
          totalTokens:
            completion.usage?.total_tokens,
        },
      });
    } catch (error) {
      console.warn(
        "[Scheduler Intent] Langfuse generation end failed:",
        error
      );
    }

    return parsed;
  } catch (error) {
    console.error(
      "[Scheduler Intent] NVIDIA request failed:",
      error
    );

    const fallback = getFallbackSchedulerIntent(
      userMessage,
      selectedDate
    );

    console.log(
      "[Scheduler Intent] Using fallback parser:",
      fallback
    );

    return fallback;
  }
}

async function parseRequestBody(
  request: Request,
  requestId: string
): Promise<SchedulerAIRequest> {
  try {
    const text = await request.text();
    console.log(`[AI Scheduler][${requestId}] Raw request body:`, text);
    if (!text || text.trim() === "") {
      throw new Error("Empty request body");
    }
    const parsed = JSON.parse(text);
    console.log(`[AI Scheduler][${requestId}] Parsed body type:`, typeof parsed);
    console.log(`[AI Scheduler][${requestId}] Parsed body keys:`, Object.keys(parsed));
    console.log(`[AI Scheduler][${requestId}] Parsed body:`, JSON.stringify(parsed));
    return parsed as SchedulerAIRequest;
  } catch (error) {
    console.error(
      `[AI Scheduler][${requestId}] Invalid JSON request body:`,
      error
    );

    throw new SchedulerRequestError(
      "Invalid JSON request body.",
      400
    );
  }
}

function validateMessage(
  body: SchedulerAIRequest,
  requestId: string
) {
  if (
    typeof body.message === "string" &&
    body.message.trim()
  ) {
    return null;
  }

  console.error(
    `[AI Scheduler][${requestId}] Message is missing`
  );

  return NextResponse.json(
    {
      success: false,
      requestId,
      message: "Message is required.",
    },
    {
      status: 400,
    }
  );
}

interface HandleErrorOptions {
  error: unknown;
  trace: any;
  requestId: string;
  startedAt: number;
}

async function handleSchedulerError({
  error,
  trace,
  requestId,
  startedAt,
}: HandleErrorOptions) {
  const message =
    error instanceof Error
      ? error.message
      : "Unknown scheduler error.";

  const status =
    error instanceof SchedulerRequestError
      ? error.status
      : isTimeoutError(message)
        ? 504
        : 500;

  console.error(
    `[AI Scheduler][${requestId}] Request failed after ${
      Date.now() - startedAt
    }ms`
  );

  console.error(error);

  updateTrace(
    trace,
    {
      output: {
        errorMessage: message,
      },
    },
    requestId
  );

  await safeFlushLangfuse(
    requestId
  );

  return NextResponse.json(
    {
      success: false,
      requestId,
      message:
        status === 504
          ? "The AI provider took too long to respond."
          : status === 400
            ? message
            : "AI scheduler action failed.",
      details:
        status === 400
          ? undefined
          : message,
    },
    {
      status,
    }
  );
}

function isTimeoutError(
  message: string
) {
  const normalized =
    message.toLowerCase();

  return (
    normalized.includes("timeout") ||
    normalized.includes("timed out")
  );
}

class SchedulerRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = "SchedulerRequestError";
  }
}