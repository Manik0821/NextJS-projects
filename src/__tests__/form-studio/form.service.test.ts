import { connectToDatabase } from "@/lib/mongodb";
import {
  findOwnedFormDocument,
  isValidObjectId,
} from "@/repositories/form.repository";
import {
  deleteQuestion,
  reorderQuestions,
  updateQuestion,
} from "@/services/form.service";
import { FormQuestion } from "@/types/form";

jest.mock("@/lib/mongodb", () => ({
  connectToDatabase: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/repositories/form.repository", () => ({
  findOwnedFormDocument: jest.fn(),
  isValidObjectId: jest.fn(),
}));

jest.mock("@/repositories/response.repository", () => ({
  deleteResponsesByForm: jest.fn(),
}));

function makeForm(questions: FormQuestion[]) {
  const form = {
    questions,
    set: jest.fn((path: string, value: unknown) => {
      if (path === "questions") {
        form.questions = value as FormQuestion[];
      } else {
        const index = Number(path.split(".")[1]);
        form.questions[index] = value as FormQuestion;
      }
    }),
    save: jest.fn().mockResolvedValue(undefined),
  };
  return form;
}

const question = (title: string, order: number): FormQuestion => ({
  id: `question-${order}`,
  title,
  description: "",
  type: "short_text",
  required: false,
  options: [],
  order,
});

describe("form question service operations", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (isValidObjectId as jest.Mock).mockReturnValue(true);
  });

  it("updates one owned question and persists it", async () => {
    const form = makeForm([question("Old question", 0)]);
    (findOwnedFormDocument as jest.Mock).mockResolvedValue(form);

    await updateQuestion("valid-id", "creator", 0, {
      title: "Updated question",
      type: "paragraph",
    });

    expect(connectToDatabase).toHaveBeenCalled();
    expect(form.questions[0]).toMatchObject({
      title: "Updated question",
      type: "paragraph",
      order: 0,
    });
    expect(form.save).toHaveBeenCalled();
  });

  it("deletes a question and renumbers the remaining questions", async () => {
    const form = makeForm([
      question("First", 0),
      question("Second", 1),
    ]);
    (findOwnedFormDocument as jest.Mock).mockResolvedValue(form);

    await deleteQuestion("valid-id", "creator", 0);

    expect(form.questions).toHaveLength(1);
    expect(form.questions[0]).toMatchObject({ title: "Second", order: 0 });
    expect(form.save).toHaveBeenCalled();
  });

  it("replaces question order while preserving supplied question IDs", async () => {
    const form = makeForm([question("First", 0), question("Second", 1)]);
    (findOwnedFormDocument as jest.Mock).mockResolvedValue(form);

    await reorderQuestions("valid-id", "creator", [
      { id: "second-id", title: "Second", type: "short_text" },
      { id: "first-id", title: "First", type: "short_text" },
    ]);

    expect(form.questions.map(({ id, order }) => [id, order])).toEqual([
      ["second-id", 0],
      ["first-id", 1],
    ]);
    expect(form.set).toHaveBeenCalledWith("questions", form.questions);
    expect(form.save).toHaveBeenCalled();
  });
});
