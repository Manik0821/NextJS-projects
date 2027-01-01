import { handleRouteError, readJson, success } from "@/lib/http";
import { reorderQuestions } from "@/services/form.service";
import { QuestionInput } from "@/types/form";

interface RouteContext {
  params: Promise<{ id: string }>;
}

interface ReorderQuestionsRequest {
  createdBy: string;
  questions: QuestionInput[];
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = await readJson<ReorderQuestionsRequest>(request);

    return success(
      await reorderQuestions(id, body.createdBy, body.questions),
      "Questions reordered successfully."
    );
  } catch (error) {
    return handleRouteError(error);
  }
}