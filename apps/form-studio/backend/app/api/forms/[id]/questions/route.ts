import { handleRouteError, readJson, success } from "@form-studio/backend/lib/http";
import { addQuestion } from "@form-studio/backend/services/form.service";
import { QuestionInput } from "@form-studio/backend/types/form";

interface RouteContext {
  params: Promise<{ id: string }>;
}

interface AddQuestionRequest {
  createdBy: string;
  question: QuestionInput;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = await readJson<AddQuestionRequest>(request);
    return success(
      await addQuestion(id, body.createdBy, body.question),
      "Question added successfully.",
      201
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
