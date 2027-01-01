/**
 * Form Schema Service
 * 
 * Builds AI-friendly form schemas from published forms.
 * Includes question schema, response schema (JSON Schema), and example responses.
 */

import { getPublishedForm } from "@/services/form.service";
import {
  FormSchema,
  QuestionSchema,
  ResponseSchema,
  ExampleResponse,
  QuestionValidation,
} from "@/types/form-filling";
import { FormSettings, FormQuestion, QuestionType } from "@/types/form";

/**
 * Get complete form schema for AI-assisted filling
 */
export async function getFormSchema(formId: string): Promise<FormSchema> {
  const form = await getPublishedForm(formId);
  
  const questions: QuestionSchema[] = form.questions.map((q) => ({
    ...q,
    validation: buildQuestionValidation(q),
  }));

  const responseSchema = buildResponseSchema(form.settings);
  const exampleResponse = buildExampleResponse(form.questions, form.settings);

  return {
    form: {
      id: form._id.toString(),
      title: form.title,
      description: form.description,
      settings: form.settings,
    },
    questions,
    responseSchema,
    exampleResponse,
  };
}

/**
 * Build validation rules for a question based on its type and settings
 */
function buildQuestionValidation(q: FormQuestion): QuestionValidation {
  const validation: QuestionValidation = {
    required: q.required,
  };

  // Text types have max length
  if (q.type === "short_text") {
    validation.maxLength = 500;
  } else if (q.type === "paragraph") {
    validation.maxLength = 3000;
  }

  // Choice types have enum of valid options
  if (["multiple_choice", "dropdown", "checkbox"].includes(q.type)) {
    validation.enum = q.options;
  }

  return validation;
}

/**
 * Build JSON Schema for response format
 */
function buildResponseSchema(settings: FormSettings): ResponseSchema {
  const required = ["answers"];
  if (settings.collectEmail) {
    required.push("respondentEmail");
  }

  return {
    type: "object",
    required,
    properties: {
      ...(settings.collectEmail && {
        respondentEmail: { type: "string", format: "email" },
      }),
      answers: {
        type: "array",
        items: {
          type: "object",
          required: ["questionId", "value"],
          properties: {
            questionId: { type: "string" },
            value: { type: ["string", "array"] },
          },
        },
      },
    },
  };
}

/**
 * Build example response for one-shot learning
 */
function buildExampleResponse(
  questions: FormQuestion[],
  settings: FormSettings
): ExampleResponse {
  const answers = questions.map((q) => ({
    questionId: q.id,
    value: getExampleValue(q),
  }));

  return {
    respondentEmail: settings.collectEmail ? "user@example.com" : undefined,
    answers,
  };
}

/**
 * Get example value for a question type
 */
function getExampleValue(q: FormQuestion): string | string[] {
  switch (q.type) {
    case "short_text":
      return q.title.toLowerCase().includes("name")
        ? "John Doe"
        : "Example answer";
    case "paragraph":
      return "This is a detailed response example...";
    case "multiple_choice":
    case "dropdown":
      return q.options[0] || "Option 1";
    case "checkbox":
      return q.options.slice(0, 2).length > 0
        ? q.options.slice(0, 2)
        : ["Option 1", "Option 2"];
    default:
      return "";
  }
}

/**
 * Get simplified schema for quick AI context (minimal token usage)
 */
export async function getMinimalFormSchema(formId: string): Promise<{
  formId: string;
  title: string;
  questions: Array<{
    id: string;
    title: string;
    type: QuestionType;
    required: boolean;
    options: string[];
  }>;
  requiresEmail: boolean;
}> {
  const form = await getPublishedForm(formId);
  
  return {
    formId: form._id.toString(),
    title: form.title,
    questions: form.questions.map((q) => ({
      id: q.id,
      title: q.title,
      type: q.type,
      required: q.required,
      options: q.options,
    })),
    requiresEmail: form.settings.collectEmail,
  };
}