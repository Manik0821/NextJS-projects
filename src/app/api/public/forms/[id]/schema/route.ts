/**
 * GET /api/public/forms/[id]/schema
 * 
 * Returns complete form schema for AI-assisted filling.
 * Includes question schema, response schema (JSON Schema), and example response.
 */

import { handleRouteError, success } from "@/lib/http";
import { getFormSchema } from "@/services/form-filling/form-schema.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    return success(await getFormSchema(id));
  } catch (error) {
    return handleRouteError(error);
  }
}