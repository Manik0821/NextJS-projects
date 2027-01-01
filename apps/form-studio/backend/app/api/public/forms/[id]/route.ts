import { handleRouteError, success } from "@form-studio/backend/lib/http";
import { getPublishedForm } from "@form-studio/backend/services/form.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    return success(await getPublishedForm(id));
  } catch (error) {
    return handleRouteError(error);
  }
}
