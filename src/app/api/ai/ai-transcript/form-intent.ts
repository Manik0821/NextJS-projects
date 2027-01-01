export interface FormIntent {
  isForm: boolean;
  tool?: string;
  arguments?: Record<string, unknown>;
}

const FORM_KEYWORDS = [
  "form",
  "forms",
  "question",
  "response",
  "publish",
  "clone",
  "duplicate",
];

export function getFormIntent(message: string): FormIntent {
  const normalized = message.toLowerCase().trim();
  const formIdMatch = message.match(/\b([a-f\d]{24})\b/i);
  const formId = formIdMatch?.[1];
  const forUserMatch =
    message.match(/\bcreatedBy\s*[=:]\s*([a-z0-9_-]+)/i) ??
    message.match(/\bfor\s+(default|[a-z][a-z0-9_-]*)\s*$/i);
  const createdBy = forUserMatch?.[1] ?? "default";

  if (!FORM_KEYWORDS.some((keyword) => normalized.includes(keyword))) {
    return { isForm: false };
  }

  if (normalized.includes("list") || normalized.includes("show") || normalized.includes("my forms")) {
    return { isForm: true, tool: "form_list", arguments: { createdBy } };
  }

  if (normalized.includes("create") || normalized.includes("new form") || normalized.includes("build")) {
    const titleMatch =
      message.match(/(?:create|new|build)\s+(?:a\s+)?(?:form(?:\s+called|\s+named)?\s+)?(.+)/i);
    const title =
      titleMatch?.[1]
        ?.replace(/^\s*(for|called|named)\s+/i, "")
        .replace(/\s+for\s+[a-z0-9_-]+$/i, "")
        .trim() || "Untitled Form";
    return {
      isForm: true,
      tool: "form_create",
      arguments: {
        title: title.endsWith("form") ? title : `${title} Form`,
        createdBy,
      },
    };
  }

  if (normalized.includes("publish")) {
    return { isForm: true, tool: "form_publish", arguments: { id: formId ?? "default-id", createdBy } };
  }

  if (normalized.includes("submit") && normalized.includes("response")) {
    return {
      isForm: true,
      tool: "form_response_submit",
      arguments: {
        id: formId ?? "default-id",
        answers: [],
      },
    };
  }

  if (normalized.includes("public") || (normalized.includes("view") && normalized.includes("form"))) {
    if (formId) {
      return { isForm: true, tool: "form_public_get", arguments: { id: formId } };
    }
  }

  if (normalized.includes("delete") || normalized.includes("remove")) {
    if (normalized.includes("question")) {
      return {
        isForm: true,
        tool: "question_delete",
        arguments: { id: formId ?? "default-id", createdBy, questionIndex: 0 },
      };
    }
    return { isForm: true, tool: "form_delete", arguments: { id: formId ?? "default-id", createdBy } };
  }

  if (normalized.includes("add") && normalized.includes("question")) {
    return {
      isForm: true,
      tool: "question_add",
      arguments: {
        id: formId ?? "default-id",
        createdBy,
        question: { title: "New Question", type: "short_text" },
      },
    };
  }

  if (normalized.includes("responses") || normalized.includes("response")) {
    return { isForm: true, tool: "form_responses", arguments: { id: formId ?? "default-id", createdBy } };
  }

  if (normalized.includes("clone") || normalized.includes("duplicate")) {
    return { isForm: true, tool: "form_clone", arguments: { id: formId ?? "default-id", createdBy } };
  }

  if (normalized.includes("reorder")) {
    return {
      isForm: true,
      tool: "question_reorder",
      arguments: { id: formId ?? "default-id", createdBy, questions: [] },
    };
  }

  if ((normalized.includes("update") || normalized.includes("edit")) && normalized.includes("question")) {
    return {
      isForm: true,
      tool: "question_update",
      arguments: {
        id: formId ?? "default-id",
        createdBy,
        questionIndex: 0,
        question: { title: "Updated Question", type: "short_text" },
      },
    };
  }

  if (normalized.includes("update") || normalized.includes("edit")) {
    const titleMatch = message.match(/(?:title|name)\s+(?:to\s+)?["']?([^,"']+)["']?/i);
    const extractedTitle = titleMatch?.[1]
      ?.replace(/\s+for\s+(?:form\s+)?[a-f\d]{24}.*$/i, "")
      .replace(/\s+for\s+[a-z0-9_-]+$/i, "")
      .trim();
    const status = normalized.includes("published")
      ? "published"
      : normalized.includes("draft")
        ? "draft"
        : undefined;
    return {
      isForm: true,
      tool: "form_update",
      arguments: {
        id: formId ?? "default-id",
        createdBy,
        ...(extractedTitle ? { title: extractedTitle } : {}),
        ...(status ? { status } : {}),
      },
    };
  }

  return { isForm: true, tool: "form_list", arguments: { createdBy: "default" } };
}
