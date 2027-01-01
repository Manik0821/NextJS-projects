import { handleRouteError, readJson, success } from "@form-studio/backend/lib/http";
import { executeAIFormRequest } from "@form-studio/backend/services/ai-form.service";
import { AIFormRequest } from "@form-studio/backend/types/ai";

export async function POST(request: Request) {
  try {
    const body = await readJson<AIFormRequest>(request);
    return success(
      await executeAIFormRequest(body),
      "AI form command completed successfully."
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
