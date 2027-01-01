import { getFormIntent } from "@/app/api/ai/ai-transcript/form-intent";
import { ChatHistoryManager } from "@/services/chat-history/chat-history.manager";

describe("chat turn synchronization", () => {
  it("uses completed session turns and appends the pending user turn exactly once", async () => {
    const manager = new ChatHistoryManager();
    await manager.addExchange("First question", "First answer");

    const restored = ChatHistoryManager.deserialize(manager.serialize());
    const messages = restored.buildMessagesForAI("system prompt", "Current question");

    expect(messages.map(({ role, content }) => ({ role, content }))).toEqual([
      { role: "system", content: "system prompt" },
      { role: "user", content: "First question" },
      { role: "assistant", content: "First answer" },
      { role: "user", content: "Current question" },
    ]);
    expect(
      messages.filter(
        (message) => message.role === "user" && message.content === "Current question"
      )
    ).toHaveLength(1);
  });
});

describe("form request intent", () => {
  it("distinguishes a named form lookup from listing every form", () => {
    expect(getFormIntent("show me the Survey form")).toMatchObject({
      isForm: true,
      tool: "form_list",
      arguments: { searchTitle: "Survey" },
    });
    expect(getFormIntent("list all forms")).toMatchObject({
      isForm: true,
      tool: "form_list",
    });
    expect(getFormIntent("show me a movie")).toEqual({ isForm: false });
  });

  it("resolves a short list follow-up only when recent turns were about forms", () => {
    expect(getFormIntent("list them down", true)).toMatchObject({
      isForm: true,
      tool: "form_list",
    });
    expect(getFormIntent("list them down", false)).toEqual({ isForm: false });
  });
});
