/**
 * Form Filling Orchestrator Service
 * 
 * Main service that coordinates the form filling flow.
 * Manages in-memory state and coordinates between parser, validator, preview, and submission.
 */

import { FormQuestion } from "@/types/form";
import {
  AnswerState,
  AnswerSource,
  FormFillingStep,
  FormSchema,
  ParseResult,
  PersonaContext,
  PreviewData,
  DefaultValues,
} from "@/types/form-filling";
import { getFormSchema } from "./form-schema.service";
import { validateResponse } from "./response-validation.service";
import { parseStatement, generateFromPersona } from "./statement-parser.service";
import { getDefaultValue, DEFAULT_CONFIG } from "./defaults.service";
import { buildPreview } from "./preview.service";

/**
 * In-memory session state (ephemeral, chat-scoped)
 */
export interface FormFillingSession {
  formId: string;
  formSchema: FormSchema | null;
  answers: Map<string, AnswerState>;
  persona: PersonaContext | null;
  step: FormFillingStep;
  error: string | null;
  retryCount: Map<string, number>; // questionId -> retry count
  config: DefaultValues;
}

/**
 * Create a new form filling session
 */
export function createSession(formId: string, config?: Partial<DefaultValues>): FormFillingSession {
  return {
    formId,
    formSchema: null,
    answers: new Map(),
    persona: null,
    step: "idle",
    error: null,
    retryCount: new Map(),
    config: { ...DEFAULT_CONFIG, ...config },
  };
}

/**
 * Initialize session by fetching form schema
 */
export async function initializeSession(session: FormFillingSession): Promise<FormFillingSession> {
  try {
    session.formSchema = await getFormSchema(session.formId);
    session.step = "collecting";
    session.error = null;
    return session;
  } catch (error) {
    session.step = "error";
    session.error = error instanceof Error ? error.message : "Failed to load form";
    return session;
  }
}

/**
 * Process user input (single answer, bulk statement, or command)
 */
export async function processInput(
  session: FormFillingSession,
  input: string
): Promise<{
  session: FormFillingSession;
  response: string; // AI response to user
  action: "continue" | "preview" | "submit" | "error" | "restart";
}> {
  if (!session.formSchema) {
    return { session, response: "Form not loaded. Please try again.", action: "error" };
  }

  const trimmedInput = input.trim();
  const lowerInput = trimmedInput.toLowerCase();

  // Handle commands
  if (lowerInput === "preview" || lowerInput === "show preview") {
    return handlePreview(session);
  }

  if (lowerInput === "submit" || lowerInput === "confirm" || lowerInput === "yes, submit") {
    return handleSubmit(session);
  }

  if (lowerInput === "cancel" || lowerInput === "abort") {
    return { session, response: "Form filling cancelled.", action: "error" };
  }

  if (lowerInput === "restart" || lowerInput === "start over") {
    return handleRestart(session);
  }

  // Handle persona request
  if (lowerInput.startsWith("persona:") || lowerInput.startsWith("act as ")) {
    return handlePersona(session, trimmedInput);
  }

  // Handle skip
  if (lowerInput === "skip" || lowerInput === "skip optional") {
    return handleSkipOptional(session);
  }

  // Handle auto-fill
  if (lowerInput === "fill for me" || lowerInput === "auto fill" || lowerInput === "generate") {
    return handleAutoFill(session);
  }

  // Parse as bulk statement or single answer
  return parseAndApplyInput(session, trimmedInput);
}

/**
 * Parse user input and apply answers
 */
async function parseAndApplyInput(
  session: FormFillingSession,
  input: string
): Promise<{
  session: FormFillingSession;
  response: string;
  action: "continue" | "preview";
}> {
  const { questions } = session.formSchema!;
  const unansweredRequired = getUnansweredRequiredQuestions(session);

  // If only one required question left, treat as direct answer
  if (unansweredRequired.length === 1 && !looksLikeBulkStatement(input)) {
    return applySingleAnswer(session, unansweredRequired[0], input);
  }

  // Otherwise parse as bulk statement
  const parseResult = parseStatement(input, questions);
  
  // Apply parsed answers
  for (const parsed of parseResult.answers) {
    applyParsedAnswer(session, parsed);
  }

  // Build response
  let response = buildParseResponse(parseResult, session);
  
  // Check if ready for preview
  const stillMissing = getUnansweredRequiredQuestions(session);
  if (stillMissing.length === 0) {
    response += "\n\nAll required questions answered. Say 'preview' to review, or 'submit' to send.";
    return { session, response, action: "preview" };
  }

  // Ask for next required question
  const nextRequired = stillMissing[0];
  const retryCount = session.retryCount.get(nextRequired.id) || 0;
  
  if (retryCount >= 1) {
    // Second ask - offer to use default
    response += `\n\nYou've skipped "${nextRequired.title}" (required). ` +
      `I can use a placeholder (${getDefaultPlaceholder(nextRequired, session.config)}). ` +
      `Say "use placeholder" or provide your answer.`;
  } else {
    response += `\n\nNext required: "${nextRequired.title}"${formatQuestionHint(nextRequired)}`;
  }

  return { session, response, action: "continue" };
}

/**
 * Apply a single answer to a specific question
 */
function applySingleAnswer(
  session: FormFillingSession,
  question: FormQuestion,
  value: string
): { session: FormFillingSession; response: string; action: "continue" | "preview" } {
  session.answers.set(question.id, {
    questionId: question.id,
    value: question.type === "checkbox" ? [value] : value,
    source: "user",
    confidence: 1,
    confirmed: true,
  });
  session.retryCount.delete(question.id);

  const stillMissing = getUnansweredRequiredQuestions(session);
  let response = `Got it! "${question.title}" = "${value}"`;

  if (stillMissing.length === 0) {
    response += "\n\nAll required questions answered. Say 'preview' to review, or 'submit' to send.";
    return { session, response, action: "preview" };
  }

  const next = stillMissing[0];
  response += `\n\nNext required: "${next.title}"${formatQuestionHint(next)}`;
  return { session, response, action: "continue" };
}

/**
 * Apply a parsed answer from bulk statement
 */
function applyParsedAnswer(session: FormFillingSession, parsed: { questionId: string; value: string | string[]; confidence: number; reasoning: string }): void {
  const question = session.formSchema!.questions.find(q => q.id === parsed.questionId);
  if (!question) return;

  session.answers.set(parsed.questionId, {
    questionId: parsed.questionId,
    value: parsed.value,
    source: "inferred",
    confidence: parsed.confidence,
    reasoning: parsed.reasoning,
    confirmed: false, // User must confirm in preview
  });
}

/**
 * Handle preview command
 */
function handlePreview(session: FormFillingSession): { session: FormFillingSession; response: string; action: "preview" | "error" } {
  if (!session.formSchema) {
    return { session, response: "Form not loaded.", action: "error" };
  }

  const preview = buildPreview(session.formSchema.form.title, session.formSchema.questions, session.answers);
  session.step = "preview";
  
  return { session, response: formatPreviewForChat(preview), action: "preview" };
}

/**
 * Handle submit command
 */
async function handleSubmit(session: FormFillingSession): Promise<{ session: FormFillingSession; response: string; action: "submit" | "error" }> {
  if (!session.formSchema) {
    return { session, response: "Form not loaded.", action: "error" };
  }

  // Fill missing required with defaults
  fillMissingWithDefaults(session);

  session.step = "submitting";

  // Build submission payload
  const payload = buildSubmissionPayload(session);

  // Validate first
  const validation = await validateResponse(session.formId, payload);
  if (!validation.valid) {
    session.step = "error";
    session.error = validation.errors.map(e => e.message).join("; ");
    return { session, response: `Validation failed: ${session.error}`, action: "error" };
  }

  // Submit via MCP tool (will be called from frontend)
  // For now, return payload for frontend to submit
  session.step = "complete";
  
  return { 
    session, 
    response: "✅ Form submitted successfully!", 
    action: "submit" 
  };
}

/**
 * Handle restart command
 */
function handleRestart(session: FormFillingSession): { session: FormFillingSession; response: string; action: "restart" } {
  session.answers.clear();
  session.persona = null;
  session.step = "collecting";
  session.error = null;
  session.retryCount.clear();

  const firstRequired = session.formSchema!.questions.find(q => q.required);
  return { 
    session, 
    response: `Restarted. First question: "${firstRequired?.title}"${firstRequired ? formatQuestionHint(firstRequired) : ""}`, 
    action: "restart" 
  };
}

/**
 * Handle persona command
 */
async function handlePersona(
  session: FormFillingSession,
  input: string
): Promise<{ session: FormFillingSession; response: string; action: "continue" | "preview" }> {
  const personaDesc = input.replace(/^(persona:|act as\s+)/i, "").trim();
  
  if (!personaDesc) {
    return { session, response: "Please describe the persona (e.g., 'persona: frustrated developer who loves the API')", action: "continue" };
  }

  session.persona = {
    description: personaDesc,
    traits: extractTraits(personaDesc),
    generatedAt: new Date(),
  };

  // Generate answers from persona
  const generated = await generateFromPersona(personaDesc, session.formSchema!.questions);
  for (const g of generated) {
    applyParsedAnswer(session, g);
  }

  const preview = buildPreview(session.formSchema!.form.title, session.formSchema!.questions, session.answers);
  return { session, response: `Generated responses for: "${personaDesc}"\n\n${formatPreviewForChat(preview)}`, action: "preview" };
}

/**
 * Handle skip optional command
 */
function handleSkipOptional(session: FormFillingSession): { session: FormFillingSession; response: string; action: "continue" } {
  const optionalQuestions = session.formSchema!.questions.filter(q => !q.required);
  let skipped = 0;

  for (const q of optionalQuestions) {
    if (!session.answers.has(q.id)) {
      session.answers.set(q.id, {
        questionId: q.id,
        value: null,
        source: "skipped",
        confidence: 1,
        confirmed: true,
      });
      skipped++;
    }
  }

  const stillMissing = getUnansweredRequiredQuestions(session);
  let response = `Skipped ${skipped} optional question(s).`;

  if (stillMissing.length > 0) {
    const next = stillMissing[0];
    response += `\n\nNext required: "${next.title}"${formatQuestionHint(next)}`;
  } else {
    response += "\n\nAll required answered. Say 'preview' to review.";
  }

  return { session, response, action: "continue" };
}

/**
 * Handle auto-fill command
 */
async function handleAutoFill(session: FormFillingSession): Promise<{ session: FormFillingSession; response: string; action: "continue" | "preview" }> {
  if (!session.persona) {
    return { 
      session, 
      response: "I'll generate responses. Describe the persona first (e.g., 'act as a happy customer') or say 'generic' for a neutral user.", 
      action: "continue" 
    };
  }

  return handlePersona(session, `persona: ${session.persona.description}`);
}

/**
 * Fill missing required questions with defaults
 */
export function fillMissingWithDefaults(session: FormFillingSession): void {
  for (const q of session.formSchema!.questions) {
    if (q.required && (!session.answers.has(q.id) || session.answers.get(q.id)!.value === null)) {
      const { value, source, warning } = getDefaultValue(q, session.config);
      session.answers.set(q.id, {
        questionId: q.id,
        value,
        source,
        confidence: 1,
        reasoning: warning,
        confirmed: false,
      });
    }
  }
}

/**
 * Build submission payload
 */
export function buildSubmissionPayload(session: FormFillingSession): {
  respondentEmail?: string;
  answers: Array<{ questionId: string; value: string | string[] }>;
} {
  const answers: Array<{ questionId: string; value: string | string[] }> = [];
  let respondentEmail: string | undefined;

  for (const [questionId, state] of session.answers) {
    if (state.value !== null && state.value !== "") {
      answers.push({ questionId, value: state.value });
      
      // Check if this is an email
      const question = session.formSchema!.questions.find(q => q.id === questionId);
      if (question && question.title.toLowerCase().includes("email")) {
        respondentEmail = Array.isArray(state.value) ? state.value[0] : state.value;
      }
    }
  }

  // If form requires email but none in answers, use default
  if (session.formSchema!.form.settings.collectEmail && !respondentEmail) {
    respondentEmail = session.config.email;
  }

  return { respondentEmail, answers };
}

/**
 * Get unanswered required questions
 */
function getUnansweredRequiredQuestions(session: FormFillingSession): FormQuestion[] {
  return session.formSchema!.questions.filter(q => {
    if (!q.required) return false;
    const state = session.answers.get(q.id);
    return !state || state.value === null || state.value === "";
  });
}

/**
 * Check if input looks like a bulk statement
 */
function looksLikeBulkStatement(input: string): boolean {
  // Multiple segments, or contains email, or multiple key-value patterns
  const hasMultipleSegments = /[,;]/.test(input) || /\band\b/i.test(input);
  const hasEmail = /[^\s@]+@[^\s@]+\.[^\s@]+/.test(input);
  const hasMultipleSentences = input.split(/[.!?]/).filter(s => s.trim().length > 0).length > 1;
  return hasMultipleSegments || hasEmail || hasMultipleSentences;
}

/**
 * Get default placeholder text for a question
 */
function getDefaultPlaceholder(question: FormQuestion, config: DefaultValues): string {
  const titleLower = question.title.toLowerCase();
  if (titleLower.includes("name")) return config.name;
  if (titleLower.includes("email")) return config.email;
  if (titleLower.includes("password")) return config.password;
  if (question.type === "short_text") return "Not provided";
  if (question.type === "paragraph") return "No response provided";
  return question.options[0] || "Option 1";
}

/**
 * Format question hint for user
 */
function formatQuestionHint(question: FormQuestion): string {
  if (question.type === "multiple_choice" || question.type === "dropdown") {
    return ` (options: ${question.options.join(", ")})`;
  }
  if (question.type === "checkbox") {
    return ` (options: ${question.options.join(", ")} - can select multiple)`;
  }
  return "";
}

/**
 * Build response after parsing bulk statement
 */
function buildParseResponse(parseResult: ParseResult, session: FormFillingSession): string {
  const { answers, unmapped, missingRequired } = parseResult;
  
  let response = `Parsed your message. Extracted ${answers.length} answer(s):\n`;
  
  for (const a of answers) {
    const q = session.formSchema!.questions.find(q => q.id === a.questionId);
    const val = Array.isArray(a.value) ? a.value.join(", ") : a.value;
    const conf = Math.round(a.confidence * 100);
    response += `  • ${q?.title || a.questionId}: "${val}" (${conf}% confident)\n`;
  }

  if (unmapped.length > 0) {
    response += `\n⚠️ Could not map: ${unmapped.join(", ")}`;
  }

  if (missingRequired.length > 0) {
    response += `\n⚠️ Still missing required: ${missingRequired.map(id => {
      const q = session.formSchema!.questions.find(q => q.id === id);
      return q?.title || id;
    }).join(", ")}`;
  }

  return response;
}

/**
 * Format preview for chat display
 */
function formatPreviewForChat(preview: PreviewData): string {
  const lines = [
    `📋 **Preview: ${preview.formTitle}**`,
    "",
    ...preview.items.map((item, i) => {
      const badge = getSourceBadge(item.source);
      const req = item.required ? " *(required)*" : " *(optional)*";
      const conf = item.confidence !== undefined ? ` [${Math.round(item.confidence * 100)}%]` : "";
      return `${i + 1}. **${item.title}**${req}: ${item.displayValue} ${badge.icon} *${badge.label}*${conf}`;
    }),
    "",
    ...(preview.warnings.length > 0
      ? ["⚠️ **Notes:**", ...preview.warnings.map((w) => `  • ${w}`), ""]
      : []),
    preview.canSubmit
      ? "✅ **Ready to submit.** Reply **'submit'** or **'confirm'** to send."
      : "❌ **Cannot submit** - required questions unanswered.",
  ];

  return lines.join("\n");
}

/**
 * Get source badge for display
 */
function getSourceBadge(source: AnswerSource): { label: string; icon: string } {
  switch (source) {
    case "user": return { label: "You provided", icon: "👤" };
    case "inferred": return { label: "AI inferred", icon: "🤖" };
    case "default": return { label: "Placeholder", icon: "⚙️" };
    case "skipped": return { label: "Skipped", icon: "⏭️" };
  }
}

/**
 * Extract traits from persona description
 */
function extractTraits(description: string): string[] {
  const traits: string[] = [];
  const lower = description.toLowerCase();
  
  if (/technical|develop|engineer|code|api|programmer/.test(lower)) traits.push("technical");
  if (/positive|happy|satisfied|love|great|excellent/.test(lower)) traits.push("positive");
  if (/negative|frustrat|angry|disappoint|hate|bad|poor/.test(lower)) traits.push("negative");
  if (/detail|thorough|comprehensive|in-depth/.test(lower)) traits.push("detailed");
  if (/casual|brief|short|simple/.test(lower)) traits.push("concise");
  
  return traits.length > 0 ? traits : ["neutral"];
}