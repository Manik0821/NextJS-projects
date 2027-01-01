/**
 * Response Validation Service
 * 
 * Validates form responses against schema before submission.
 * Used by both API endpoint and MCP tool.
 */

import { getPublishedForm } from "@/services/form.service";
import {
  ValidationResult,
  ValidationError,
  ValidationWarning,
} from "@/types/form-filling";
import { FormQuestion, FormSettings, SubmitFormResponseInput, FormAnswer } from "@/types/form";

/**
 * Validate a response against form schema
 */
export async function validateResponse(
  formId: string,
  input: SubmitFormResponseInput
): Promise<ValidationResult> {
  const form = await getPublishedForm(formId);
  const errors: ValidationError[] = [];
  const warnings: ValidationWarning[] = [];

  // Validate email requirement
  validateEmail(form.settings, input.respondentEmail, errors, warnings);

  // Validate answers
  validateAnswers(form.questions, input.answers, errors, warnings);

  // Check for duplicate response restriction
  if (
    form.settings.responseRestriction === "one_per_email" &&
    input.respondentEmail
  ) {
    warnings.push({
      field: "respondentEmail",
      message:
        "This form only allows one response per email. Duplicate submissions will be rejected.",
    });
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Validate email field
 */
function validateEmail(
  settings: FormSettings,
  email: string | undefined,
  errors: ValidationError[],
  _warnings: ValidationWarning[]
): void {
  if (settings.collectEmail && !email) {
    errors.push({
      field: "respondentEmail",
      message: "Email is required for this form",
      code: "EMAIL_REQUIRED",
    });
    return;
  }

  if (email && !isValidEmail(email)) {
    errors.push({
      field: "respondentEmail",
      message: "Invalid email format",
      code: "INVALID_EMAIL",
    });
  }
}

/**
 * Validate all answers against questions
 */
function validateAnswers(
  questions: FormQuestion[],
  answers: FormAnswer[],
  errors: ValidationError[],
  _warnings: ValidationWarning[]
): void {
  const answeredQuestionIds = new Set(answers.map((a) => a.questionId));

  // Check required questions
  for (const q of questions) {
    if (q.required && !answeredQuestionIds.has(q.id)) {
      errors.push({
        field: `answers[${q.id}]`,
        message: `Required question "${q.title}" is not answered`,
        code: "REQUIRED_QUESTION_MISSING",
      });
    }
  }

  // Validate each provided answer
  for (const answer of answers) {
    const question = questions.find((q) => q.id === answer.questionId);
    if (!question) {
      errors.push({
        field: `answers[${answer.questionId}]`,
        message: `Question not found: ${answer.questionId}`,
        code: "QUESTION_NOT_FOUND",
      });
      continue;
    }

    validateSingleAnswer(question, answer, errors, _warnings);
  }
}

/**
 * Validate a single answer against its question
 */
function validateSingleAnswer(
  question: FormQuestion,
  answer: FormAnswer,
  errors: ValidationError[],
  _warnings: ValidationWarning[]
): void {
  const { value } = answer;

  // Choice types (multiple_choice, dropdown, checkbox)
  if (["multiple_choice", "dropdown", "checkbox"].includes(question.type)) {
    if (!Array.isArray(value)) {
      errors.push({
        field: `answers[${question.id}].value`,
        message: `Expected array for ${question.type} question`,
        code: "INVALID_VALUE_TYPE",
      });
      return;
    }

    // Validate each selected option
    for (const v of value) {
      if (!question.options.includes(v)) {
        errors.push({
          field: `answers[${question.id}].value`,
          message: `Invalid option: "${v}". Valid options: ${question.options.join(
            ", "
          )}`,
          code: "INVALID_OPTION",
        });
      }
    }

    if (question.required && value.length === 0) {
      errors.push({
        field: `answers[${question.id}].value`,
        message: "At least one option must be selected",
        code: "EMPTY_SELECTION",
      });
    }
    return;
  }

  // Text types (short_text, paragraph)
  if (Array.isArray(value)) {
    errors.push({
      field: `answers[${question.id}].value`,
      message: `Expected string for ${question.type} question`,
      code: "INVALID_VALUE_TYPE",
    });
    return;
  }

  const strValue = value as string;

  if (question.required && !strValue.trim()) {
    errors.push({
      field: `answers[${question.id}].value`,
      message: "This field is required",
      code: "REQUIRED_FIELD_EMPTY",
    });
  }

  const maxLength = question.type === "short_text" ? 500 : 3000;
  if (strValue.length > maxLength) {
    errors.push({
      field: `answers[${question.id}].value`,
      message: `Response exceeds maximum length of ${maxLength} characters`,
      code: "MAX_LENGTH_EXCEEDED",
    });
  }
}

/**
 * Simple email validation
 */
function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Validate response for MCP tool (slightly different input format)
 */
export async function validateResponseForMCP(
  formId: string,
  respondentEmail: string | undefined,
  answers: Array<{ questionId: string; value: string | string[] }>
): Promise<ValidationResult> {
  return validateResponse(formId, { respondentEmail, answers });
}