/**
 * Form Filling Service Tests
 */

import {
  parseStatement,
  generateFromPersona,
} from "@/services/form-filling/statement-parser.service";
import { getDefaultValue } from "@/services/form-filling/defaults.service";
import { buildPreview } from "@/services/form-filling/preview.service";
import { FormQuestion } from "@/types/form";
import { AnswerState } from "@/types/form-filling";

describe("Statement Parser", () => {
  const mockQuestions: FormQuestion[] = [
    {
      id: "q1",
      title: "What is your name?",
      description: "",
      type: "short_text",
      required: true,
      options: [],
      order: 0,
    },
    {
      id: "q2",
      title: "What is your email?",
      description: "",
      type: "short_text",
      required: true,
      options: [],
      order: 1,
    },
    {
      id: "q3",
      title: "How satisfied are you?",
      description: "",
      type: "multiple_choice",
      required: true,
      options: ["Very Satisfied", "Satisfied", "Neutral", "Dissatisfied"],
      order: 2,
    },
    {
      id: "q4",
      title: "Any feedback?",
      description: "",
      type: "paragraph",
      required: false,
      options: [],
      order: 3,
    },
  ];

  it("parses bulk statement with name and email", () => {
    const statement = "I'm John Doe, john@example.com, very satisfied";
    const result = parseStatement(statement, mockQuestions);

    expect(result.answers.length).toBeGreaterThanOrEqual(2);
    expect(result.missingRequired).not.toContain("q1");
    expect(result.missingRequired).not.toContain("q2");
  });

  it("parses exact option match", () => {
    const statement = "Very Satisfied";
    const result = parseStatement(statement, mockQuestions);

    const satisfactionAnswer = result.answers.find(a => a.questionId === "q3");
    expect(satisfactionAnswer).toBeDefined();
    expect(satisfactionAnswer?.value).toBe("Very Satisfied");
    expect(satisfactionAnswer?.confidence).toBeGreaterThan(0.9);
  });

  it("detects email format", () => {
    const statement = "my email is test@company.com";
    const result = parseStatement(statement, mockQuestions);

    const emailAnswer = result.answers.find(a => a.questionId === "q2");
    expect(emailAnswer).toBeDefined();
    expect(emailAnswer?.value).toBe("test@company.com");
  });

  it("detects name format", () => {
    const statement = "Jane Smith";
    const result = parseStatement(statement, mockQuestions);

    const nameAnswer = result.answers.find(a => a.questionId === "q1");
    expect(nameAnswer).toBeDefined();
    expect(nameAnswer?.value).toBe("Jane Smith");
  });

  it("handles missing required questions", () => {
    const statement = "John Doe";
    const result = parseStatement(statement, mockQuestions);

    expect(result.missingRequired).toContain("q2");
    expect(result.missingRequired).toContain("q3");
  });
});

describe("Persona Generation", () => {
  const mockQuestions: FormQuestion[] = [
    {
      id: "q1",
      title: "Name",
      description: "",
      type: "short_text",
      required: true,
      options: [],
      order: 0,
    },
    {
      id: "q2",
      title: "Satisfaction",
      description: "",
      type: "multiple_choice",
      required: true,
      options: ["Very Satisfied", "Satisfied", "Neutral", "Dissatisfied"],
      order: 1,
    },
  ];

  it("generates positive responses for positive persona", async () => {
    const answers = await generateFromPersona("happy customer who loves the product", mockQuestions);
    
    const satisfactionAnswer = answers.find(a => a.questionId === "q2");
    expect(satisfactionAnswer).toBeDefined();
    expect(["Very Satisfied", "Satisfied"]).toContain(satisfactionAnswer?.value);
  });

  it("generates negative responses for negative persona", async () => {
    const answers = await generateFromPersona("frustrated user who hates the service", mockQuestions);
    
    const satisfactionAnswer = answers.find(a => a.questionId === "q2");
    expect(satisfactionAnswer).toBeDefined();
    expect(["Dissatisfied", "Neutral"]).toContain(satisfactionAnswer?.value);
  });
});

describe("Defaults Service", () => {
  const nameQuestion: FormQuestion = {
    id: "q1",
    title: "Full Name",
    description: "",
    type: "short_text",
    required: true,
    options: [],
    order: 0,
  };

  const emailQuestion: FormQuestion = {
    id: "q2",
    title: "Email Address",
    description: "",
    type: "short_text",
    required: true,
    options: [],
    order: 1,
  };

  const choiceQuestion: FormQuestion = {
    id: "q3",
    title: "Choose one",
    description: "",
    type: "multiple_choice",
    required: true,
    options: ["Option A", "Option B"],
    order: 2,
  };

  it("returns name placeholder for name question", () => {
    const result = getDefaultValue(nameQuestion);
    expect(result.value).toBe("Anonymous User");
    expect(result.source).toBe("default");
  });

  it("returns email placeholder for email question", () => {
    const result = getDefaultValue(emailQuestion);
    expect(result.value).toBe("user@example.com");
    expect(result.source).toBe("default");
  });

  it("returns first option for choice question", () => {
    const result = getDefaultValue(choiceQuestion);
    expect(result.value).toBe("Option A");
    expect(result.source).toBe("default");
  });
});

describe("Preview Service", () => {
  const mockQuestions: FormQuestion[] = [
    {
      id: "q1",
      title: "Name",
      description: "",
      type: "short_text",
      required: true,
      options: [],
      order: 0,
    },
    {
      id: "q2",
      title: "Feedback",
      description: "",
      type: "paragraph",
      required: false,
      options: [],
      order: 1,
    },
  ];

  it("builds preview with user answers", () => {
    const answers = new Map<string, AnswerState>([
      ["q1", { questionId: "q1", value: "John", source: "user", confidence: 1, confirmed: true }],
    ]);

    const preview = buildPreview("Test Form", mockQuestions, answers);

    expect(preview.items).toHaveLength(2);
    expect(preview.items[0].source).toBe("user");
    expect(preview.items[0].displayValue).toBe("John");
    expect(preview.items[1].source).toBe("skipped");
    expect(preview.canSubmit).toBe(true); // Only q1 is required
  });

  it("marks required unanswered as not submittable", () => {
    const answers = new Map<string, AnswerState>([
      ["q2", { questionId: "q2", value: "Some feedback", source: "user", confidence: 1, confirmed: true }],
    ]);

    const preview = buildPreview("Test Form", mockQuestions, answers);

    expect(preview.canSubmit).toBe(false);
    expect(preview.items[0].displayValue).toContain("Required");
  });

  it("includes warnings for default values", () => {
    const answers = new Map<string, AnswerState>([
      ["q1", { questionId: "q1", value: "Anonymous User", source: "default", confidence: 1, confirmed: false }],
    ]);

    const preview = buildPreview("Test Form", mockQuestions, answers);

    expect(preview.warnings.length).toBeGreaterThan(0);
    expect(preview.warnings[0]).toContain("placeholder");
  });
});