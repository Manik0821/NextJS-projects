import { handleRouteError, readJson, success } from "@/lib/http";
import { cloneForm } from "@/services/form.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

interface CloneFormRequest {
  createdBy: string;
  newTitle?: string;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = await readJson<CloneFormRequest>(request);

    return success(
      await cloneForm(id, body.createdBy, body.newTitle),
      "Form cloned successfully.",
      201
    );
  } catch (error) {
    return handleRouteError(error);
  }
}