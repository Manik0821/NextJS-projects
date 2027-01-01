type ChatHistoryItem = {
  role?: string;
  sender?: "user" | "ai";
  content?: unknown;
  message?: unknown;
};

export function getLatestUserMessage(body: Record<string, unknown>): string | null {
  if (typeof body.message === "string" && body.message.trim()) {
    return body.message.trim();
  }

  if (!Array.isArray(body.history)) {
    return null;
  }

  const history = body.history.filter(
    (item): item is ChatHistoryItem => Boolean(item) && typeof item === "object"
  );
  for (const item of history.reverse()) {
    const role =
      item.role ??
      (item.sender === "ai" ? "assistant" : item.sender === "user" ? "user" : undefined);
    const content =
      typeof item.content === "string"
        ? item.content
        : typeof item.message === "string"
          ? item.message
          : "";
    if (role === "user" && content.trim()) {
      return content.trim();
    }
  }
  return null;
}

function normalizeFormTitle(title: string): string {
  return title.toLowerCase().replace(/\s+form$/, "").trim();
}

export function filterFormListResult(result: unknown, requestedTitle: string): unknown {
  if (!result || typeof result !== "object" || !("content" in result)) {
    throw new Error("Form list returned an unexpected result.");
  }

  const content = (result as { content?: unknown }).content;
  if (!Array.isArray(content)) {
    throw new Error("Form list result did not include content.");
  }
  const text = content.find(
    (item): item is { text: string } =>
      Boolean(item) && typeof item === "object" && "text" in item &&
      typeof item.text === "string"
  )?.text;
  if (!text) {
    throw new Error("Form list result did not include readable form data.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Form list result contained invalid JSON.");
  }
  if (!Array.isArray(parsed)) {
    throw new Error("Form list result was not a form array.");
  }

  const requested = normalizeFormTitle(requestedTitle);
  const matchingForms = parsed.filter((form) => {
    if (!form || typeof form !== "object" || !("title" in form)) {
      return false;
    }
    const title = (form as { title?: unknown }).title;
    return typeof title === "string" && normalizeFormTitle(title).includes(requested);
  });

  return {
    content: [{
      type: "text",
      text: JSON.stringify({ requestedTitle, matchingForms }, null, 2),
    }],
  };
}
