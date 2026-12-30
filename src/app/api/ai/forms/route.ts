import { handleRouteError, readJson, success } from "@/lib/http";
import { executeAIFormRequest } from "@/services/ai-form.service";
import { AIFormRequest } from "@/types/ai";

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
