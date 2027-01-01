import { AppError } from "@/lib/errors";
import { handleRouteError, readJson, success } from "@/lib/http";
import {
  deleteQuestion,
  updateQuestion,
} from "@/services/form.service";
import { QuestionInput } from "@/types/form";

interface RouteContext {
  params: Promise<{ id: string; questionIndex: string }>;
}

interface UpdateQuestionRequest {
  createdBy: string;
  question: QuestionInput;
}

function parseQuestionIndex(value: string) {
  const index = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(index)) {
    throw new AppError(
      "Question index must be a non-negative integer.",
      400,
      "INVALID_QUESTION_INDEX"
    );
  }
  return index;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id, questionIndex } = await context.params;
    const body = await readJson<UpdateQuestionRequest>(request);
    const index = parseQuestionIndex(questionIndex);

    return success(
      await updateQuestion(id, body.createdBy, index, body.question),
      "Question updated successfully."
    );
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { id, questionIndex } = await context.params;
    const url = new URL(request.url);
    const createdBy = url.searchParams.get("createdBy") ?? "";
    const index = parseQuestionIndex(questionIndex);

    return success(
      await deleteQuestion(id, createdBy, index),
      "Question deleted successfully."
    );
  } catch (error) {
    return handleRouteError(error);
  }
}