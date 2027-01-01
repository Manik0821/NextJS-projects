/**
 * POST /api/public/forms/[id]/responses/validate
 * 
 * Validates a response against form schema without submitting.
 */

import { handleRouteError, readJson, success } from "@/lib/http";
import { validateResponse } from "@/services/form-filling/response-validation.service";
import { SubmitFormResponseInput } from "@/types/form";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = await readJson<SubmitFormResponseInput>(request);
    return success(await validateResponse(id, body));
  } catch (error) {
    return handleRouteError(error);
  }
}