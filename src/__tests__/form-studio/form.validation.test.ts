import {
  normalizeCreateFormInput,
  normalizeUpdateFormInput,
  normalizeQuestion,
  normalizeSettings,
} from "@/validation/form.validation";
import { CreateFormInput, UpdateFormInput, QuestionInput, FormSettings } from "@/types/form";

describe("Form Validation", () => {
  describe("normalizeCreateFormInput", () => {
    it("should normalize valid create form input", () => {
      const input: CreateFormInput = {
        title: "  Test Form  ",
        description: "  Test Description  ",
        createdBy: "  testuser  ",
        sourceApp: "form-studio",
        externalUserId: "ext123",
        status: "draft",
        settings: {
          collectEmail: true,
          preventAIResponseAccess: false,
          responseRestriction: "allow_multiple",
        },
        questions: [
          {
            title: "  Question 1  ",
            type: "short_text",
            required: true,
          },
        ],
      };

      const result = normalizeCreateFormInput(input);

      expect(result.title).toBe("Test Form");
      expect(result.description).toBe("Test Description");
      expect(result.createdBy).toBe("testuser");
      expect(result.createdByKey).toBe("testuser");
      expect(result.sourceApp).toBe("form-studio");
      expect(result.externalUserId).toBe("ext123");
      expect(result.status).toBe("draft");
      expect(result.settings.collectEmail).toBe(true);
      expect(result.settings.preventAIResponseAccess).toBe(false);
      expect(result.settings.responseRestriction).toBe("allow_multiple");
      expect(result.questions).toHaveLength(1);
      expect(result.questions[0].title).toBe("Question 1");
      expect(result.questions[0].type).toBe("short_text");
      expect(result.questions[0].required).toBe(true);
      expect(result.questions[0].order).toBe(0);
    });

    it("should throw error for missing title", () => {
      const input: CreateFormInput = {
        title: "",
        createdBy: "testuser",
      };

      expect(() => normalizeCreateFormInput(input)).toThrow("Form title is required.");
    });

    it("should throw error for missing createdBy", () => {
      const input: CreateFormInput = {
        title: "Test Form",
        createdBy: "",
      };

      expect(() => normalizeCreateFormInput(input)).toThrow("Creator username is required.");
    });

    it("should throw error for invalid status", () => {
      const input: CreateFormInput = {
        title: "Test Form",
        createdBy: "testuser",
        status: "invalid" as any,
      };

      expect(() => normalizeCreateFormInput(input)).toThrow("Invalid form status.");
    });

    it("should throw error for choice question without options", () => {
      const input: CreateFormInput = {
        title: "Test Form",
        createdBy: "testuser",
        questions: [
          {
            title: "Choose one",
            type: "multiple_choice",
            options: [],
          },
        ],
      };

      expect(() => normalizeCreateFormInput(input)).toThrow("Choice questions require at least one option.");
    });

    it("should default status to draft", () => {
      const input: CreateFormInput = {
        title: "Test Form",
        createdBy: "testuser",
      };

      const result = normalizeCreateFormInput(input);
      expect(result.status).toBe("draft");
    });

    it("should default settings", () => {
      const input: CreateFormInput = {
        title: "Test Form",
        createdBy: "testuser",
      };

      const result = normalizeCreateFormInput(input);
      expect(result.settings.collectEmail).toBe(true);
      expect(result.settings.preventAIResponseAccess).toBe(false);
      expect(result.settings.responseRestriction).toBe("allow_multiple");
    });

    it("normalizes the AI response access restriction", () => {
      expect(
        normalizeSettings({ preventAIResponseAccess: true }, undefined)
      ).toMatchObject({ preventAIResponseAccess: true });
      expect(() =>
        normalizeSettings(
          { preventAIResponseAccess: "true" as unknown as boolean },
          undefined
        )
      ).toThrow("Invalid AI response access setting.");
    });
  });

  describe("normalizeUpdateFormInput", () => {
    const currentSettings: FormSettings = {
      collectEmail: true,
      preventAIResponseAccess: false,
      responseRestriction: "allow_multiple",
    };

    it("should normalize valid update form input", () => {
      const input: UpdateFormInput = {
        createdBy: "testuser",
        title: "  Updated Title  ",
        description: "  Updated Description  ",
        status: "published",
        settings: {
          collectEmail: false,
          responseRestriction: "one_per_email",
        },
        questions: [
          {
            title: "  Updated Question  ",
            type: "paragraph",
            required: false,
          },
        ],
      };

      const result = normalizeUpdateFormInput(input, currentSettings);

      expect(result.title).toBe("Updated Title");
      expect(result.description).toBe("Updated Description");
      expect(result.status).toBe("published");
      expect(result.settings?.collectEmail).toBe(true);
      expect(result.settings?.responseRestriction).toBe("one_per_email");
      expect(result.questions).toHaveLength(1);
      expect(result.questions?.[0].title).toBe("Updated Question");
    });

    it("should throw error for missing createdBy", () => {
      const input: UpdateFormInput = {
        createdBy: "",
      };

      expect(() => normalizeUpdateFormInput(input, currentSettings)).toThrow("Creator username is required.");
    });

    it("should throw error for invalid status", () => {
      const input: UpdateFormInput = {
        createdBy: "testuser",
        status: "invalid" as any,
      };

      expect(() => normalizeUpdateFormInput(input, currentSettings)).toThrow("Invalid form status.");
    });

    it("should preserve current settings when not provided", () => {
      const input: UpdateFormInput = {
        createdBy: "testuser",
        title: "New Title",
      };

      const result = normalizeUpdateFormInput(input, currentSettings);
      expect(result.settings).toBeUndefined();
    });
  });

  describe("normalizeQuestion", () => {
    it("should normalize short_text question", () => {
      const input: QuestionInput = {
        title: "  What is your name?  ",
        description: "  Enter your full name  ",
        type: "short_text",
        required: true,
      };

      const result = normalizeQuestion(input, 0);

      expect(result.title).toBe("What is your name?");
      expect(result.description).toBe("Enter your full name");
      expect(result.type).toBe("short_text");
      expect(result.required).toBe(true);
      expect(result.options).toEqual([]);
      expect(result.order).toBe(0);
      expect(result.id).toBeDefined();
    });

    it("should normalize multiple_choice question with options", () => {
      const input: QuestionInput = {
        title: "  Choose color  ",
        type: "multiple_choice",
        options: ["  Red  ", "  Blue  ", "  Green  "],
        required: true,
      };

      const result = normalizeQuestion(input, 1);

      expect(result.title).toBe("Choose color");
      expect(result.type).toBe("multiple_choice");
      expect(result.options).toEqual(["Red", "Blue", "Green"]);
      expect(result.required).toBe(true);
      expect(result.order).toBe(1);
    });

    it("should filter empty options", () => {
      const input: QuestionInput = {
        title: "Choose",
        type: "dropdown",
        options: ["Option 1", "", "  ", "Option 2"],
      };

      const result = normalizeQuestion(input, 0);
      expect(result.options).toEqual(["Option 1", "Option 2"]);
    });

    it("should throw error for invalid question type", () => {
      const input: QuestionInput = {
        title: "Test",
        type: "invalid" as any,
      };

      expect(() => normalizeQuestion(input, 0)).toThrow("Invalid question type.");
    });

    it("should throw error for choice question without options", () => {
      const input: QuestionInput = {
        title: "Choose",
        type: "checkbox",
        options: [],
      };

      expect(() => normalizeQuestion(input, 0)).toThrow("Choice questions require at least one option.");
    });

    it("should use provided id if valid", () => {
      const input: QuestionInput = {
        id: "custom-id",
        title: "Test",
        type: "short_text",
      };

      const result = normalizeQuestion(input, 0);
      expect(result.id).toBe("custom-id");
    });

    it("should generate new id if not provided", () => {
      const input: QuestionInput = {
        title: "Test",
        type: "short_text",
      };

      const result = normalizeQuestion(input, 0);
      expect(result.id).toBeDefined();
      expect(result.id.length).toBeGreaterThan(0);
    });
  });

  describe("normalizeSettings", () => {
    it("should default to allow_multiple and collectEmail true", () => {
      const result = normalizeSettings(undefined, undefined);
      expect(result.collectEmail).toBe(true);
      expect(result.responseRestriction).toBe("allow_multiple");
    });

    it("should set collectEmail true when responseRestriction is one_per_email", () => {
      const result = normalizeSettings({ responseRestriction: "one_per_email" }, undefined);
      expect(result.collectEmail).toBe(true);
      expect(result.responseRestriction).toBe("one_per_email");
    });

    it("should preserve current settings when not provided", () => {
      const current: FormSettings = {
        collectEmail: true,
        preventAIResponseAccess: false,
        responseRestriction: "one_per_email",
      };
      const result = normalizeSettings({}, current);
      expect(result.collectEmail).toBe(true);
      expect(result.responseRestriction).toBe("one_per_email");
    });

    it("should throw error for invalid responseRestriction", () => {
      expect(() => normalizeSettings({ responseRestriction: "invalid" as any }, undefined)).toThrow("Invalid response restriction.");
    });
  });
});