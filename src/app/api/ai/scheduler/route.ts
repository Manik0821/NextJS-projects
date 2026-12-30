import { NextResponse } from "next/server";
import { schedulerService } from "@/services/scheduler/scheduler.service";
import { createSchedulerTrace, safeFlushLangfuse, updateTrace } from "./observability";
import type { SchedulerAIRequest } from "./types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const requestId = crypto.randomUUID();
  const startedAt = Date.now();

  console.log(`[AI Scheduler][${requestId}] POST request started`);

  const trace = createSchedulerTrace({ requestId });

  const url = new URL(request.url);
  const wantsStream = url.searchParams.get("stream") === "true";

  try {
    const body: SchedulerAIRequest = await request.json();

    const selectedDate = body.context?.selectedDate ?? new Date().toISOString().substring(0, 10);
    const currentDate = body.context?.currentDate ?? new Date().toISOString().substring(0, 10);

    if (!body.message || !body.message.trim()) {
      updateTrace(trace, { output: { error: "Missing message" } }, requestId);
      return NextResponse.json(
        { success: false, requestId, message: "Message is required." },
        { status: 400 }
      );
    }

    updateTrace(trace, {
      input: { message: body.message, selectedDate, currentDate },
    }, requestId);

    if (wantsStream) {
      return streamSchedulerResponse({ body, selectedDate, currentDate, requestId, trace, startedAt });
    }

    const result = await schedulerService.executeIntent({
      message: body.message,
      selectedDate,
      currentDate,
      confirm: body.confirm ?? false,
    });

    await safeFlushLangfuse(requestId);

    console.log(`[AI Scheduler][${requestId}] Request completed in ${Date.now() - startedAt}ms`);

    return NextResponse.json({
      success: true,
      requestId,
      parsed: { intent: result.intent, task: result.task },
      result: result.result,
    }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown scheduler error.";
    console.error(`[AI Scheduler][${requestId}] Error:`, error);

    updateTrace(trace, { output: { errorMessage: message } }, requestId);
    await safeFlushLangfuse(requestId);

    return NextResponse.json(
      {
        success: false,
        requestId,
        message: "AI scheduler action failed.",
        details: message,
      },
      { status: 500 }
    );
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
        sendEvent("status", { stage: "starting", message: "Processing your request..." });

        const result = await schedulerService.executeIntent({
          message: body.message,
          selectedDate,
          currentDate,
          confirm: body.confirm ?? false,
        });

        await safeFlushLangfuse(requestId);

        console.log(`[AI Scheduler][${requestId}] Request completed in ${Date.now() - startedAt}ms`);

        sendEvent("result", {
          success: true,
          requestId,
          parsed: { intent: result.intent, task: result.task },
          result: result.result,
        });

        controller.close();
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : "Unknown scheduler error.";
        console.error(`[AI Scheduler][${requestId}] Stream error:`, error);

        updateTrace(trace, { output: { errorMessage: message } }, requestId);
        await safeFlushLangfuse(requestId);

        sendEvent("error", {
          success: false,
          requestId,
          message: "AI scheduler action failed.",
          details: message,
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
