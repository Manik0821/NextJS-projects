import { handleRouteError, readJson, success } from "@/lib/http";
import { submitResponse } from "@/services/response.service";
import { SubmitFormResponseInput } from "@/types/form";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = await readJson<SubmitFormResponseInput>(request);
    return success(await submitResponse(id, body), "Your response has been recorded.", 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
