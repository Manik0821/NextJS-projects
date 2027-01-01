# Response API Design for Form Studio

## Overview
This document outlines the design for a comprehensive Response API that enables:
1. **Public response submission** (already exists via `/api/public/forms/[id]/responses`)
2. **AI-assisted response submission** - AI agents can submit responses programmatically
3. **Schema exposure** - AI agents can fetch form schema (questions) and response schema (answer format)
4. **MCP integration** - New tools for AI agents to interact with forms

---

## Current State

### Existing Endpoints
| Endpoint | Method | Auth | Purpose |
|----------|--------|------|---------|
| `/api/public/forms/[id]` | GET | None | Get published form (questions, settings) |
| `/api/public/forms/[id]/responses` | POST | None | Submit response to published form |
| `/api/forms/[id]/responses` | GET | Owner | List responses (owner only) |
| MCP `form_public_get` | Tool | None | Get published form via MCP |
| MCP `form_response_submit` | Tool | None | Submit response via MCP |

### Existing Types
```typescript
// Form question schema (from types/form.ts)
interface FormQuestion {
  id: string;
  title: string;
  description: string;
  type: QuestionType; // "short_text" | "paragraph" | "multiple_choice" | "checkbox" | "dropdown"
  required: boolean;
  options: string[];
  order: number;
}

// Response submission input
interface SubmitFormResponseInput {
  respondentEmail?: string;
  answers: FormAnswer[];
}

interface FormAnswer {
  questionId: string;
  value: string | string[]; // string for text, string[] for checkbox/multiple_choice
}
```

---

## Design Goals

### 1. Schema Exposure for AI Agents
AI agents need two schemas:
- **Form Schema (Questions)**: What questions exist, their types, validation rules
- **Response Schema (Answers)**: What format answers should be in for storage

### 2. AI-Assisted Response Submission
- AI can submit responses on behalf of users
- AI can validate responses before submission
- AI can batch submit multiple responses

### 3. MCP Integration
Add new MCP tools for AI agents:
- `form_schema_get` - Get form schema (questions + response format)
- `form_response_submit` - Already exists, enhance with validation
- `form_response_validate` - Validate response against schema without submitting

---

## Proposed Architecture

### 1. New Public API Endpoints

#### `GET /api/public/forms/[id]/schema`
Returns both question schema and response schema for AI agents.

**Response:**
```json
{
  "form": {
    "id": "form_123",
    "title": "Customer Feedback",
    "description": "Share your feedback",
    "settings": {
      "collectEmail": true,
      "responseRestriction": "allow_multiple"
    }
  },
  "questionSchema": [
    {
      "id": "q1",
      "title": "What is your name?",
      "type": "short_text",
      "required": true,
      "description": "Enter your full name",
      "validation": {
        "maxLength": 500
      }
    },
    {
      "id": "q2",
      "title": "How satisfied are you?",
      "type": "multiple_choice",
      "required": true,
      "options": ["Very Satisfied", "Satisfied", "Neutral", "Dissatisfied"],
      "validation": {
        "enum": ["Very Satisfied", "Satisfied", "Neutral", "Dissatisfied"]
      }
    }
  ],
  "responseSchema": {
    "type": "object",
    "required": ["answers"],
    "properties": {
      "respondentEmail": { "type": "string", "format": "email" },
      "answers": {
        "type": "array",
        "items": {
          "type": "object",
          "required": ["questionId", "value"],
          "properties": {
            "questionId": { "type": "string" },
            "value": { "type": ["string", "array"] }
          }
        }
      }
    }
  },
  "exampleResponse": {
    "respondentEmail": "user@example.com",
    "answers": [
      { "questionId": "q1", "value": "John Doe" },
      { "questionId": "q2", "value": "Very Satisfied" }
    ]
  }
}
```

#### `POST /api/public/forms/[id]/responses/validate`
Validate a response without submitting.

**Request:** Same as submit
**Response:**
```json
{
  "valid": true,
  "errors": [],
  "warnings": []
}
```

#### `POST /api/public/forms/[id]/responses/batch`
Submit multiple responses at once (for AI agents processing multiple submissions).

**Request:**
```json
{
  "responses": [
    { "respondentEmail": "a@example.com", "answers": [...] },
    { "respondentEmail": "b@example.com", "answers": [...] }
  ]
}
```

---

### 2. New MCP Tools

#### `form_schema_get`
```json
{
  "name": "form_schema_get",
  "description": "Get complete form schema including questions and response format for AI-assisted submission",
  "inputSchema": {
    "type": "object",
    "properties": {
      "id": { "type": "string", "description": "Form ID" }
    },
    "required": ["id"]
  }
}
```

#### `form_response_validate`
```json
{
  "name": "form_response_validate",
  "description": "Validate a response against form schema without submitting",
  "inputSchema": {
    "type": "object",
    "properties": {
      "id": { "type": "string", "description": "Form ID" },
      "respondentEmail": { "type": "string", "description": "Respondent email" },
      "answers": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "questionId": { "type": "string" },
            "value": { "type": ["string", "array"] }
          },
          "required": ["questionId", "value"]
        }
      }
    },
    "required": ["id", "answers"]
  }
}
```

#### `form_response_submit_batch`
```json
{
  "name": "form_response_submit_batch",
  "description": "Submit multiple responses at once",
  "inputSchema": {
    "type": "object",
    "properties": {
      "id": { "type": "string", "description": "Form ID" },
      "responses": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "respondentEmail": { "type": "string" },
            "answers": {
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "questionId": { "type": "string" },
                  "value": { "type": ["string", "array"] }
                },
                "required": ["questionId", "value"]
              }
            }
          },
          "required": ["answers"]
        }
      }
    },
    "required": ["id", "responses"]
  }
}
```

---

### 3. Service Layer Additions

#### `src/services/form-schema.service.ts`
```typescript
import { getPublishedForm } from "@/services/form.service";
import { FormQuestion } from "@/types/form";

export interface QuestionSchema extends FormQuestion {
  validation: {
    maxLength?: number;
    enum?: string[];
    pattern?: string;
  };
}

export interface ResponseSchema {
  type: "object";
  required: string[];
  properties: {
    respondentEmail?: { type: "string"; format: "email" };
    answers: {
      type: "array";
      items: {
        type: "object";
        required: ["questionId", "value"];
        properties: {
          questionId: { type: "string" };
          value: { type: ["string", "array"] };
        };
      };
    };
  };
}

export interface FormSchema {
  form: {
    id: string;
    title: string;
    description: string;
    settings: FormSettings;
  };
  questionSchema: QuestionSchema[];
  responseSchema: ResponseSchema;
  exampleResponse: SubmitFormResponseInput;
}

export async function getFormSchema(formId: string): Promise<FormSchema> {
  const form = await getPublishedForm(formId);
  
  const questionSchema: QuestionSchema[] = form.questions.map(q => ({
    ...q,
    validation: getQuestionValidation(q)
  }));

  const responseSchema = buildResponseSchema(form);
  const exampleResponse = buildExampleResponse(form);

  return { form, questionSchema, responseSchema, exampleResponse };
}

function getQuestionValidation(q: FormQuestion) {
  const validation: QuestionSchema["validation"] = {};
  
  if (q.type === "short_text" || q.type === "paragraph") {
    validation.maxLength = q.type === "short_text" ? 500 : 3000;
  }
  
  if (["multiple_choice", "dropdown"].includes(q.type)) {
    validation.enum = q.options;
  }
  
  if (q.type === "checkbox") {
    validation.enum = q.options; // Each selected value must be from options
  }
  
  return validation;
}

function buildResponseSchema(form: any): ResponseSchema {
  const required = ["answers"];
  if (form.settings.collectEmail) required.push("respondentEmail");
  
  return {
    type: "object",
    required,
    properties: {
      ...(form.settings.collectEmail && {
        respondentEmail: { type: "string", format: "email" }
      }),
      answers: {
        type: "array",
        items: {
          type: "object",
          required: ["questionId", "value"],
          properties: {
            questionId: { type: "string" },
            value: { type: ["string", "array"] }
          }
        }
      }
    }
  };
}

function buildExampleResponse(form: any): SubmitFormResponseInput {
  const answers = form.questions.map(q => ({
    questionId: q.id,
    value: getExampleValue(q)
  }));
  
  return {
    respondentEmail: form.settings.collectEmail ? "user@example.com" : undefined,
    answers
  };
}

function getExampleValue(q: FormQuestion): string | string[] {
  switch (q.type) {
    case "short_text": return "Example answer";
    case "paragraph": return "Example detailed response...";
    case "multiple_choice":
    case "dropdown": return q.options[0] || "Option 1";
    case "checkbox": return q.options.slice(0, 2) || ["Option 1"];
    default: return "";
  }
}
```

#### `src/services/response-validation.service.ts`
```typescript
import { AppError } from "@/lib/errors";
import { getPublishedForm } from "@/services/form.service";
import { SubmitFormResponseInput } from "@/types/form";

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
}

export interface ValidationError {
  field: string;
  message: string;
  code: string;
}

export interface ValidationWarning {
  field: string;
  message: string;
}

export async function validateResponse(
  formId: string,
  input: SubmitFormResponseInput
): Promise<ValidationResult> {
  const form = await getPublishedForm(formId);
  const errors: ValidationError[] = [];
  const warnings: ValidationWarning[] = [];

  // Check email requirement
  if (form.settings.collectEmail && !input.respondentEmail) {
    errors.push({
      field: "respondentEmail",
      message: "Email is required for this form",
      code: "EMAIL_REQUIRED"
    });
  }

  if (input.respondentEmail && !isValidEmail(input.respondentEmail)) {
    errors.push({
      field: "respondentEmail",
      message: "Invalid email format",
      code: "INVALID_EMAIL"
    });
  }

  // Check required questions
  const requiredQuestions = form.questions.filter(q => q.required);
  const answeredQuestionIds = new Set(input.answers.map(a => a.questionId));

  for (const q of requiredQuestions) {
    if (!answeredQuestionIds.has(q.id)) {
      errors.push({
        field: `answers[${q.id}]`,
        message: `Required question "${q.title}" is not answered`,
        code: "REQUIRED_QUESTION_MISSING"
      });
    }
  }

  // Validate each answer
  for (const answer of input.answers) {
    const question = form.questions.find(q => q.id === answer.questionId);
    if (!question) {
      errors.push({
        field: `answers[${answer.questionId}]`,
        message: `Question not found: ${answer.questionId}`,
        code: "QUESTION_NOT_FOUND"
      });
      continue;
    }

    validateAnswer(question, answer, errors, warnings);
  }

  // Check for duplicate responses if restricted
  if (form.settings.responseRestriction === "one_per_email" && input.respondentEmail) {
    warnings.push({
      field: "respondentEmail",
      message: "This form only allows one response per email. Duplicate will be rejected."
    });
  }

  return { valid: errors.length === 0, errors, warnings };
}

function validateAnswer(
  question: FormQuestion,
  answer: FormAnswer,
  errors: ValidationError[],
  warnings: ValidationWarning[]
) {
  const { value } = answer;

  // Type validation
  if (question.type === "checkbox" || question.type === "multiple_choice") {
    if (!Array.isArray(value)) {
      errors.push({
        field: `answers[${question.id}].value`,
        message: `Expected array for ${question.type} question`,
        code: "INVALID_VALUE_TYPE"
      });
      return;
    }

    // Validate each selected option
    for (const v of value) {
      if (!question.options.includes(v)) {
        errors.push({
          field: `answers[${question.id}].value`,
          message: `Invalid option: "${v}". Valid options: ${question.options.join(", ")}`,
          code: "INVALID_OPTION"
        });
      }
    }

    if (question.required && value.length === 0) {
      errors.push({
        field: `answers[${question.id}].value`,
        message: "At least one option must be selected",
        code: "EMPTY_SELECTION"
      });
    }
  } else {
    // Text types
    if (Array.isArray(value)) {
      errors.push({
        field: `answers[${question.id}].value`,
        message: `Expected string for ${question.type} question`,
        code: "INVALID_VALUE_TYPE"
      });
      return;
    }

    const strValue = value as string;
    if (question.required && !strValue.trim()) {
      errors.push({
        field: `answers[${question.id}].value`,
        message: "This field is required",
        code: "REQUIRED_FIELD_EMPTY"
      });
    }

    const maxLength = question.type === "short_text" ? 500 : 3000;
    if (strValue.length > maxLength) {
      errors.push({
        field: `answers[${question.id}].value`,
        message: `Response exceeds maximum length of ${maxLength} characters`,
        code: "MAX_LENGTH_EXCEEDED"
      });
    }
  }
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
```

---

### 4. Route Handlers

#### `src/app/api/public/forms/[id]/schema/route.ts`
```typescript
import { handleRouteError, success } from "@/lib/http";
import { getFormSchema } from "@/services/form-schema.service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    return success(await getFormSchema(id));
  } catch (error) {
    return handleRouteError(error);
  }
}
```

#### `src/app/api/public/forms/[id]/responses/validate/route.ts`
```typescript
import { handleRouteError, readJson, success } from "@/lib/http";
import { validateResponse } from "@/services/response-validation.service";
import { SubmitFormResponseInput } from "@/types/form";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = await readJson<SubmitFormResponseInput>(request);
    return success(await validateResponse(id, body));
  } catch (error) {
    return handleRouteError(error);
  }
}
```

#### `src/app/api/public/forms/[id]/responses/batch/route.ts`
```typescript
import { handleRouteError, readJson, success } from "@/lib/http";
import { submitResponse } from "@/services/response.service";
import { SubmitFormResponseInput } from "@/types/form";

interface RouteContext {
  params: Promise<{ id: string }>;
}

interface BatchSubmitInput {
  responses: SubmitFormResponseInput[];
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = await readJson<BatchSubmitInput>(request);
    
    const results = await Promise.allSettled(
      body.responses.map(r => submitResponse(id, r))
    );

    const successful = results
      .filter((r): r is PromiseFulfilledResult<any> => r.status === "fulfilled")
      .map(r => r.value);
    
    const failed = results
      .filter((r): r is PromiseRejectedResult => r.status === "rejected")
      .map(r => ({ error: r.reason.message }));

    return success({ successful, failed }, "Batch submission completed", 207);
  } catch (error) {
    return handleRouteError(error);
  }
}
```

---

### 5. MCP Tool Handlers

Add to `src/app/api/mcp/route.ts`:

```typescript
// In FORM_STUDIO_TOOLS array
{
  name: "form_schema_get",
  description: "Get complete form schema including questions and response format for AI-assisted submission",
  inputSchema: {
    type: "object",
    properties: {
      id: { type: "string", description: "Form ID" }
    },
    required: ["id"]
  }
},
{
  name: "form_response_validate",
  description: "Validate a response against form schema without submitting",
  inputSchema: {
    type: "object",
    properties: {
      id: { type: "string", description: "Form ID" },
      respondentEmail: { type: "string", description: "Respondent email" },
      answers: {
        type: "array",
        items: {
          type: "object",
          properties: {
            questionId: { type: "string" },
            value: { type: ["string", "array"] }
          },
          required: ["questionId", "value"]
        }
      }
    },
    required: ["id", "answers"]
  }
},
{
  name: "form_response_submit_batch",
  description: "Submit multiple responses at once",
  inputSchema: {
    type: "object",
    properties: {
      id: { type: "string", description: "Form ID" },
      responses: {
        type: "array",
        items: {
          type: "object",
          properties: {
            respondentEmail: { type: "string" },
            answers: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  questionId: { type: "string" },
                  value: { type: ["string", "array"] }
                },
                required: ["questionId", "value"]
              }
            }
          },
          required: ["answers"]
        }
      }
    },
    required: ["id", "responses"]
  }
}

// In handleMCPRequest switch
case "form_schema_get":
  result = await getFormSchema(args.id);
  break;
case "form_response_validate":
  result = await validateResponse(args.id, {
    respondentEmail: args.respondentEmail,
    answers: args.answers
  });
  break;
case "form_response_submit_batch":
  result = await submitBatchResponses(args.id, args.responses);
  break;
```

---

## AI Agent Usage Flow

### 1. Agent Discovers Form
```
User: "I want to submit feedback for form abc123"
Agent: calls form_schema_get({ id: "abc123" })
```

### 2. Agent Receives Schema
```json
{
  "questionSchema": [...],
  "responseSchema": {...},
  "exampleResponse": {...}
}
```

### 3. Agent Collects Answers from User
```
Agent: "What's your name?"
User: "John Doe"
Agent: "How satisfied are you? (Very Satisfied/Satisfied/Neutral/Dissatisfied)"
User: "Very Satisfied"
```

### 4. Agent Validates (Optional)
```
Agent: calls form_response_validate({ id: "abc123", answers: [...] })
```

### 5. Agent Submits
```
Agent: calls form_response_submit({ id: "abc123", ... })
```

---

## Benefits of This Design

| Aspect | Benefit |
|--------|---------|
| **Schema as JSON Schema** | Standard format, AI agents can use for validation, code generation |
| **Example Response** | One-shot learning for AI agents |
| **Validation Endpoint** | Fail fast, better UX |
| **Batch Submission** | Efficient for AI processing multiple responses |
| **MCP Integration** | Native AI agent support, no custom code needed |
| **Public Access** | No auth required for published forms |
| **Type Safety** | TypeScript types shared between client/server/AI |

---

## Implementation Priority

1. **Phase 1** (Core): `form_schema_get` MCP tool + `/schema` endpoint
2. **Phase 2** (Validation): `form_response_validate` MCP tool + `/validate` endpoint
3. **Phase 3** (Batch): `form_response_submit_batch` MCP tool + `/batch` endpoint
4. **Phase 4** (Enhancement): Add JSON Schema export, OpenAPI spec generation

---

## Security Considerations

- All endpoints are **public** (for published forms only)
- Rate limiting should be added to prevent abuse
- `preventAIResponseAccess` setting (already implemented) blocks AI from *reading* responses, not submitting
- Email validation prevents spam
- Duplicate detection via `responseRestriction: "one_per_email"`

---

## Future Enhancements

1. **Webhook notifications** - Notify external systems on response submission
2. **Response transformation** - Allow AI to transform responses before storage
3. **Conditional questions** - Schema includes logic for show/hide questions
4. **File upload support** - Add `file` question type with signed URLs
5. **Analytics endpoint** - AI can query response statistics