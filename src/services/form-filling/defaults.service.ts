/**
 * Defaults Service
 * 
 * Provides sensible default values for missing required fields.
 * All defaults are clearly marked as placeholders.
 */

import { FormQuestion } from "@/types/form";
import { DefaultValues, AnswerSource } from "@/types/form-filling";

/**
 * Default configuration
 */
export const DEFAULT_CONFIG: DefaultValues = {
  name: "Anonymous User",
  email: "user@example.com",
  password: "TempPass123!",
};

/**
 * Generate default value for a required question
 */
export function getDefaultValue(
  question: FormQuestion,
  config: DefaultValues = DEFAULT_CONFIG
): { value: string | string[]; source: AnswerSource; warning: string } {
  const { type, title } = question;
  const titleLower = title.toLowerCase();

  // Name fields
  if (type === "short_text" && titleLower.includes("name")) {
    return {
      value: config.name,
      source: "default",
      warning: `Name set to placeholder: "${config.name}"`,
    };
  }

  // Email fields
  if (type === "short_text" && (titleLower.includes("email") || titleLower.includes("e-mail"))) {
    return {
      value: config.email,
      source: "default",
      warning: `Email set to placeholder: "${config.email}"`,
    };
  }

  // Password fields
  if (type === "short_text" && titleLower.includes("password")) {
    return {
      value: config.password,
      source: "default",
      warning: `Password set to temporary placeholder. Please change after submission.`,
    };
  }

  // Generic short_text
  if (type === "short_text") {
    return {
      value: "Not provided",
      source: "default",
      warning: `Answer set to placeholder: "Not provided"`,
    };
  }

  // Paragraph
  if (type === "paragraph") {
    return {
      value: "No response provided",
      source: "default",
      warning: `Answer set to placeholder: "No response provided"`,
    };
  }

  // Choice types - pick first option
  if (["multiple_choice", "dropdown"].includes(type)) {
    const option = question.options[0] || "Option 1";
    return {
      value: option,
      source: "default",
      warning: `Auto-selected first option: "${option}"`,
    };
  }

  // Checkbox - pick first option
  if (type === "checkbox") {
    const option = question.options[0] || "Option 1";
    return {
      value: [option],
      source: "default",
      warning: `Auto-selected first option: "${option}"`,
    };
  }

  // Fallback
  return {
    value: "",
    source: "default",
    warning: "Empty placeholder used",
  };
}

/**
 * Generate placeholder email with timestamp
 */
export function generatePlaceholderEmail(domain = "example.com"): string {
  const timestamp = Date.now().toString(36);
  return `user_${timestamp}@${domain}`;
}

/**
 * Check if a value is a placeholder/default
 */
export function isPlaceholderValue(
  _question: FormQuestion,
  value: string | string[] | null
): boolean {
  if (value === null) return true;
  
  const strValue = Array.isArray(value) ? value[0] : value;
  const placeholders = [
    "Anonymous User",
    "Not provided",
    "No response provided",
    "user@example.com",
    "TempPass123!",
  ];
  
  return placeholders.some((p) => strValue.includes(p));
}