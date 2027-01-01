import { connectToDatabase } from "@/lib/mongodb";
import {
  findOwnedFormLean,
  isValidObjectId,
} from "@/repositories/form.repository";
import { listResponsesByForm } from "@/repositories/response.repository";
import { listResponses } from "@/services/response.service";

jest.mock("@/lib/mongodb", () => ({
  connectToDatabase: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/repositories/form.repository", () => ({
  findOwnedFormLean: jest.fn(),
  isValidObjectId: jest.fn(),
}));

jest.mock("@/repositories/response.repository", () => ({
  listResponsesByForm: jest.fn(),
}));

describe("listResponses", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (isValidObjectId as jest.Mock).mockReturnValue(true);
  });

  it("does not retrieve response data for AI when access is disabled", async () => {
    (findOwnedFormLean as jest.Mock).mockResolvedValue({
      settings: { preventAIResponseAccess: true },
    });

    await expect(
      listResponses("valid-id", "creator", { requestedByAI: true })
    ).rejects.toMatchObject({
      status: 403,
      code: "AI_RESPONSE_ACCESS_DISABLED",
    });

    expect(listResponsesByForm).not.toHaveBeenCalled();
  });

  it("allows AI to retrieve responses when access is enabled", async () => {
    const responses = [{ answers: [{ questionId: "question", value: "answer" }] }];
    (findOwnedFormLean as jest.Mock).mockResolvedValue({
      settings: { preventAIResponseAccess: false },
    });
    (listResponsesByForm as jest.Mock).mockResolvedValue(responses);

    await expect(
      listResponses("valid-id", "creator", { requestedByAI: true })
    ).resolves.toMatchObject({ responses });

    expect(connectToDatabase).toHaveBeenCalled();
    expect(listResponsesByForm).toHaveBeenCalledWith("valid-id");
  });

  it("keeps manual response viewing available when AI access is disabled", async () => {
    const responses = [{ answers: [{ questionId: "question", value: "answer" }] }];
    (findOwnedFormLean as jest.Mock).mockResolvedValue({
      settings: { preventAIResponseAccess: true },
    });
    (listResponsesByForm as jest.Mock).mockResolvedValue(responses);

    await expect(
      listResponses("valid-id", "creator")
    ).resolves.toMatchObject({ responses });
  });
});
