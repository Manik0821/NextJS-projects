import {
  filterFormListResult,
  getLatestUserMessage,
} from "@/app/api/ai/ai-transcript/request-context";

describe("chat request context", () => {
  it("reads the pending user message from odd-length legacy history", () => {
    expect(getLatestUserMessage({
      history: [
        { role: "assistant", content: "Welcome" },
        { role: "user", content: "First question" },
        { role: "assistant", content: "First answer" },
        { role: "user", content: "Pending question" },
      ],
    })).toBe("Pending question");
  });

  it("prefers the new single-message request field", () => {
    expect(getLatestUserMessage({
      message: "Current question",
      history: [{ role: "user", content: "Old question" }],
    })).toBe("Current question");
  });

  it("filters form-list data to the specifically requested form", () => {
    const result = filterFormListResult(
      {
        content: [{
          type: "text",
          text: JSON.stringify([
            { title: "Survey Form", status: "published" },
            { title: "Student Info Form", status: "draft" },
          ]),
        }],
      },
      "Survey"
    );

    const content = (result as { content: Array<{ text: string }> }).content;
    expect(JSON.parse(content[0].text)).toEqual({
      requestedTitle: "Survey",
      matchingForms: [{ title: "Survey Form", status: "published" }],
    });
  });
});
