import { callAI } from "@ai-chatbot/backend/services/ai";
import { MODELS } from "@ai-chatbot/backend/models/models";

export interface FormIntent {
  isForm: boolean;
  tool?: string;
  arguments?: Record<string, any>;
}

const FORM_INTENT_PROMPT = `You classify user messages into Form Studio MCP tool calls.

Return valid JSON only. Do not use markdown. Do not include explanations.

Supported tools and their arguments:

1. form_list: { createdBy: string }
   - Keywords: "list my forms", "show forms", "my forms", "all forms"

2. form_create: { title: string, description?: string, createdBy: string, questions?: [...] }
   - Keywords: "create form", "new form", "make a form", "build a form"

3. form_get: { id: string, createdBy: string }
   - Keywords: "get form", "view form", "show form details"

4. form_update: { id: string, createdBy: string, title?: string, description?: string, status?: "draft"|"published" }
   - Keywords: "update form", "edit form", "change form"

5. form_delete: { id: string, createdBy: string }
   - Keywords: "delete form", "remove form"

6. question_add: { id: string, createdBy: string, question: { title: string, type: string, required?: boolean, options?: string[] } }
   - Keywords: "add question", "new question"

7. question_update: { id: string, createdBy: string, questionIndex: number, question: {...} }
   - Keywords: "update question", "edit question"

8. question_delete: { id: string, createdBy: string, questionIndex: number }
   - Keywords: "delete question", "remove question"

9. question_reorder: { id: string, createdBy: string, questions: [...] }
   - Keywords: "reorder questions", "move question"

10. form_clone: { id: string, createdBy: string, newTitle?: string }
    - Keywords: "clone form", "duplicate form"

11. form_publish: { id: string, createdBy: string }
    - Keywords: "publish form", "make public"

12. form_responses: { id: string, createdBy: string }
    - Keywords: "form responses", "view responses"

13. form_public_get: { id: string }
    - Keywords: "public form", "view public form"

14. form_response_submit: { id: string, respondentEmail?: string, answers: [{ questionId: string, value: string|string[] }] }
    - Keywords: "submit response", "fill form"

15. ai_form_command: { prompt: string, createdBy: string, formId?: string }
    - Keywords: "ai form", "generate form with AI"

If the message is NOT about forms, return: { "isForm": false }

If it IS about forms, return: { "isForm": true, "tool": "<tool_name>", "arguments": { ... } }

For createdBy, use "default" if no username is mentioned.
For form IDs, use "default-id" if no specific ID is mentioned.
For questionIndex, use 0 if not specified.
`;

// Simple keyword-based classifier as fallback (no Langfuse dependency for speed)
const FORM_KEYWORDS = [
  "form", "create form", "new form", "my forms", "list forms",
  "add question", "delete question", "update question", "publish form",
  "clone form", "duplicate form", "form responses", "submit response",
  "public form", "ai form", "generate form", "edit form", "remove form",
];

function keywordClassifier(message: string): FormIntent {
  const lower = message.toLowerCase();
  const hasFormKeyword = FORM_KEYWORDS.some((kw) => lower.includes(kw));

  if (!hasFormKeyword) {
    return { isForm: false };
  }

  // Simple heuristic mapping
  if (lower.includes("list") || lower.includes("my forms") || lower.includes("all forms")) {
    return { isForm: true, tool: "form_list", arguments: { createdBy: "default" } };
  }

  if (lower.includes("create") || lower.includes("new form") || lower.includes("build a form")) {
    return { isForm: true, tool: "form_create", arguments: { title: "Untitled Form", createdBy: "default" } };
  }

  if (lower.includes("publish")) {
    return { isForm: true, tool: "form_publish", arguments: { id: "default-id", createdBy: "default" } };
  }

  if (lower.includes("delete form") || lower.includes("remove form")) {
    return { isForm: true, tool: "form_delete", arguments: { id: "default-id", createdBy: "default" } };
  }

  if (lower.includes("add question") || lower.includes("new question")) {
    return { isForm: true, tool: "question_add", arguments: { id: "default-id", createdBy: "default", question: { title: "New Question", type: "short_text" } } };
  }

  if (lower.includes("responses") || lower.includes("view responses")) {
    return { isForm: true, tool: "form_responses", arguments: { id: "default-id", createdBy: "default" } };
  }

  if (lower.includes("clone") || lower.includes("duplicate")) {
    return { isForm: true, tool: "form_clone", arguments: { id: "default-id", createdBy: "default" } };
  }

  if (lower.includes("update") || lower.includes("edit")) {
    return { isForm: true, tool: "form_update", arguments: { id: "default-id", createdBy: "default" } };
  }

  if (lower.includes("ai form") || lower.includes("generate form")) {
    return { isForm: true, tool: "ai_form_command", arguments: { prompt: message, createdBy: "default" } };
  }

  return { isForm: true, tool: "form_list", arguments: { createdBy: "default" } };
}

export async function getFormIntent(message: string, trace: any): Promise<FormIntent> {
  // Try AI-based classification first
  try {
    const generation = trace.generation({
      name: "form-intent-classification",
      model: MODELS.NEMOTRON_LIGHTNING,
      modelParameters: { temperature: 0, max_tokens: 200 },
      input: [{ role: "user", content: message }],
    });

    const result = await callAI({
      messages: [
        { role: "system", content: FORM_INTENT_PROMPT },
        { role: "user", content: message },
      ],
      model: MODELS.NEMOTRON_LIGHTNING,
      temperature: 0,
      maxTokens: 200,
      traceName: "ai-transcript-endpoint",
      generationName: "form-intent-classification",
    });

    const raw = result.text || "{}";
    generation.end({ output: raw, usage: result.usage });

    try {
      const parsed = JSON.parse(raw.replace(/```json|```/g, "").trim());
      if (parsed.isForm) {
        return parsed;
      }
      return { isForm: false };
    } catch {
      // Fall through to keyword classifier
    }
  } catch (aiError) {
    console.warn("AI form intent classification failed, using keyword fallback:", aiError);
  }

  // Fallback to keyword-based classification
  return keywordClassifier(message);
}