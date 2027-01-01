import { randomUUID } from "node:crypto";
import { AppError, isMongoDuplicateKeyError } from "@/lib/errors";
import { connectToDatabase } from "@/lib/mongodb";
import { normalizeEmail } from "@/lib/text";
import { findOwnedFormLean, isValidObjectId } from "@/repositories/form.repository";
import {
  createResponseDocument,
  listResponsesByForm,
} from "@/repositories/response.repository";
import { getPublishedForm } from "@/services/form.service";
import { SubmitFormResponseInput } from "@/types/form";
import { normalizeSubmission } from "@/validation/response.validation";
import { usernameKey } from "@/lib/text";

export async function submitResponse(
  formId: string,
  input: SubmitFormResponseInput
) {
  const form = await getPublishedForm(formId);
  const settings = {
    collectEmail: form.settings.collectEmail,
    preventAIResponseAccess: form.settings.preventAIResponseAccess ?? false,
    responseRestriction: form.settings.responseRestriction,
  };
  const normalized = normalizeSubmission(input, settings, form.questions);

  const responseKey =
    settings.responseRestriction === "one_per_email"
      ? normalizeEmail(normalized.respondentEmail)
      : randomUUID();

  try {
    const response = await createResponseDocument({
      formId: form._id,
      respondentEmail: normalized.respondentEmail,
      responseKey,
      answers: normalized.answers,
      submittedAt: new Date(),
    });

    return response;
  } catch (error) {
    if (isMongoDuplicateKeyError(error)) {
      throw new AppError(
        "A response has already been submitted with this email.",
        409,
        "DUPLICATE_RESPONSE"
      );
    }
    throw error;
  }
}

export async function listResponses(
  formId: string,
  createdBy: string,
  options: { requestedByAI?: boolean } = {}
) {
  await connectToDatabase();

  if (!isValidObjectId(formId)) {
    throw new AppError("Invalid form ID.", 400, "INVALID_FORM_ID");
  }

  const form = await findOwnedFormLean(formId, usernameKey(createdBy));
  if (!form) {
    throw new AppError("Form not found.", 404, "FORM_NOT_FOUND");
  }

  if (options.requestedByAI && form.settings?.preventAIResponseAccess) {
    throw new AppError(
      "AI access to this form's response data is disabled.",
      403,
      "AI_RESPONSE_ACCESS_DISABLED"
    );
  }

  const responses = await listResponsesByForm(formId);
  return { form, responses };
}
