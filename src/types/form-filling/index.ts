/**
 * Form Filling Types
 * 
 * Type definitions for AI-assisted form filling capability.
 * All state is ephemeral (in-memory only, lost on chat close).
 */

import { FormQuestion, FormSettings, QuestionType, SubmitFormResponseInput, FormAnswer } from "@/types/form";

/**
 * Source of an answer value
 */
export type AnswerSource = 
  | "user"        // Explicitly provided by user
  | "inferred"    // AI inferred from context/bulk statement
  | "default"     // System default (placeholder)
  | "skipped";    // User chose to skip (optional only)

/**
 * Current step in form filling flow
 */
export type FormFillingStep = 
  | "idle"           // Not started
  | "collecting"     // Gathering answers
  | "preview"        // Showing preview for confirmation
  | "submitting"     // Submitting to API
  | "complete"       // Successfully submitted
  | "error";         // Submission failed

/**
 * State of a single question's answer
 */
export interface AnswerState {
  questionId: string;
  value: string | string[] | null;
  source: AnswerSource;
  confidence: number;        // 0-1, only meaningful for "inferred"
  reasoning?: string;        // Why AI chose this value (for inferred)
  confirmed: boolean;        // User has explicitly confirmed this answer
}

/**
 * Parsed answer from bulk statement
 */
export interface ParsedAnswer {
  questionId: string;
  value: string | string[];
  confidence: number;
  reasoning: string;
}

/**
 * Result of bulk statement parsing
 */
export interface ParseResult {
  answers: ParsedAnswer[];
  unmapped: string[];           // Parts of statement not mapped to questions
  missingRequired: string[];    // Required question IDs not answered
}

/**
 * Persona context for auto-generation
 */
export interface PersonaContext {
  description: string;          // User's description: "frustrated developer"
  traits: string[];             // Extracted traits: ["technical", "negative", "detailed"]
  generatedAt: Date;
}

/**
 * Complete form schema for AI consumption
 */
export interface FormSchema {
  form: {
    id: string;
    title: string;
    description: string;
    settings: FormSettings;
  };
  questions: QuestionSchema[];
  responseSchema: ResponseSchema;
  exampleResponse: ExampleResponse;
}

/**
 * Question with validation metadata for AI
 */
export interface QuestionSchema extends FormQuestion {
  validation: QuestionValidation;
}

/**
 * Validation rules for a question
 */
export interface QuestionValidation {
  maxLength?: number;           // For text types
  enum?: string[];              // For choice types (valid options)
  pattern?: string;             // Regex pattern if applicable
  required: boolean;
}

/**
 * JSON Schema for response format
 */
export interface ResponseSchema {
  type: "object";
  required: string[];
  properties: {
    respondentEmail?: { type: "string"; format: "email" };
    answers: {
      type: "array";
      items: {
        type: "object";
        required: ["questionId", "value"];
        properties: {
          questionId: { type: "string" };
          value: { type: ["string", "array"] };
        };
      };
    };
  };
}

/**
 * Example response for one-shot learning
 */
export interface ExampleResponse {
  respondentEmail?: string;
  answers: Array<{
    questionId: string;
    value: string | string[];
  }>;
}

/**
 * Preview item for confirmation UI
 */
export interface PreviewItem {
  questionId: string;
  title: string;
  type: QuestionType;
  required: boolean;
  answer: string | string[] | null;
  displayValue: string;         // Human-readable formatted value
  source: AnswerSource;
  confidence?: number;
}

/**
 * Complete preview data
 */
export interface PreviewData {
  formTitle: string;
  items: PreviewItem[];
  warnings: string[];
  canSubmit: boolean;
}

/**
 * Validation result from API
 */
export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
}

export interface ValidationError {
  field: string;
  message: string;
  code: string;
}

export interface ValidationWarning {
  field: string;
  message: string;
}

/**
 * Submission result
 */
export interface SubmissionResult {
  success: boolean;
  responseId?: string;
  errors?: ValidationError[];
  message?: string;
}

/**
 * Default values for missing required fields
 */
export interface DefaultValues {
  name: string;
  email: string;
  password: string;
}

/**
 * Configuration for form filling behavior
 */
export interface FormFillingConfig {
  maxRetriesForRequired: number;    // How many times to ask for required (default: 2)
  defaultValues: DefaultValues;
  placeholderDomain: string;        // Domain for placeholder emails (default: "example.com")
}

// Re-export form types for convenience
export type { FormQuestion, FormSettings, QuestionType, SubmitFormResponseInput, FormAnswer };