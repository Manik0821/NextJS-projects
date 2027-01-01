/**
 * Preview Service
 * 
 * Builds preview data for user confirmation before submission.
 * Formats answers for display with source attribution.
 */

import { FormQuestion } from "@/types/form";
import {
  AnswerState,
  PreviewData,
  PreviewItem,
  AnswerSource,
} from "@/types/form-filling";

/**
 * Build preview data from current answer states
 */
export function buildPreview(
  formTitle: string,
  questions: FormQuestion[],
  answers: Map<string, AnswerState>
): PreviewData {
  const items: PreviewItem[] = [];
  const warnings: string[] = [];

  for (const q of questions) {
    const answerState = answers.get(q.id);
    const item = buildPreviewItem(q, answerState);
    items.push(item);

    // Collect warnings
    if (answerState?.source === "default") {
      warnings.push(`${q.title}: using placeholder value`);
    } else if (answerState?.source === "skipped") {
      warnings.push(`${q.title}: skipped (optional)`);
    } else if (answerState?.source === "inferred" && answerState.confidence < 0.7) {
      warnings.push(`${q.title}: low confidence inference (${Math.round(answerState.confidence * 100)}%)`);
    }
  }

  const requiredAnswered = questions
    .filter((q) => q.required)
    .every((q) => {
      const state = answers.get(q.id);
      return state && state.value !== null && state.value !== "";
    });

  return {
    formTitle,
    items,
    warnings,
    canSubmit: requiredAnswered,
  };
}

/**
 * Build a single preview item
 */
function buildPreviewItem(
  question: FormQuestion,
  answerState: AnswerState | undefined
): PreviewItem {
  const value = answerState?.value ?? null;
  const source = answerState?.source ?? "skipped";
  const confidence = answerState?.confidence;

  return {
    questionId: question.id,
    title: question.title,
    type: question.type,
    required: question.required,
    answer: value,
    displayValue: formatDisplayValue(question, value),
    source,
    confidence,
  };
}

/**
 * Format answer value for human-readable display
 */
function formatDisplayValue(
  question: FormQuestion,
  value: string | string[] | null
): string {
  if (value === null || value === "") {
    return question.required ? "⚠️ Required - not answered" : "⏭️ Skipped";
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return question.required ? "⚠️ Required - no selection" : "⏭️ Skipped";
    }
    return value.join(", ");
  }

  return value;
}

/**
 * Get source badge for UI display
 */
export function getSourceBadge(source: AnswerSource): {
  label: string;
  icon: string;
  color: string;
} {
  switch (source) {
    case "user":
      return { label: "You provided", icon: "👤", color: "text-green-600" };
    case "inferred":
      return { label: "AI inferred", icon: "🤖", color: "text-blue-600" };
    case "default":
      return { label: "Placeholder", icon: "⚙️", color: "text-amber-600" };
    case "skipped":
      return { label: "Skipped", icon: "⏭️", color: "text-gray-500" };
  }
}

/**
 * Format preview as plain text (for chat/accessibility)
 */
export function formatPreviewAsText(preview: PreviewData): string {
  const lines = [
    `📋 Preview: ${preview.formTitle}`,
    "",
    ...preview.items.map((item, i) => {
      const badge = getSourceBadge(item.source);
      const req = item.required ? " (required)" : " (optional)";
      const conf = item.confidence !== undefined ? ` [${Math.round(item.confidence * 100)}% confident]` : "";
      return `${i + 1}. ${item.title}${req}: ${item.displayValue} ${badge.icon} ${badge.label}${conf}`;
    }),
    "",
    ...(preview.warnings.length > 0
      ? ["⚠️ Warnings:", ...preview.warnings.map((w) => `  • ${w}`), ""]
      : []),
    preview.canSubmit
      ? "✅ Ready to submit. Confirm?"
      : "❌ Cannot submit - required questions unanswered.",
  ];

  return lines.join("\n");
}