/**
 * POST /api/public/forms/[id]/responses/batch
 * 
 * Submits multiple responses at once.
 */

import { handleRouteError, readJson, success } from "@/lib/http";
import { submitResponse } from "@/services/response.service";
import { SubmitFormResponseInput } from "@/types/form";

interface RouteContext {
  params: Promise<{ id: string }>;
}

interface BatchSubmitInput {
  responses: SubmitFormResponseInput[];
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = await readJson<BatchSubmitInput>(request);
    
    const results = await Promise.allSettled(
      body.responses.map((r) => submitResponse(id, r))
    );

    const successful = results
      .filter((r): r is PromiseFulfilledResult<any> => r.status === "fulfilled")
      .map((r) => r.value);
    
    const failed = results
      .filter((r): r is PromiseRejectedResult => r.status === "rejected")
      .map((r) => ({ error: r.reason.message }));

    return success(
      { successful, failed },
      "Batch submission completed",
      207 // Multi-status
    );
  } catch (error) {
    return handleRouteError(error);
  }
}