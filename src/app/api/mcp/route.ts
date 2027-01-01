import { NextResponse } from "next/server";
import { readJson } from "@/lib/http";
import {
  listForms,
  getOwnedForm,
  createForm,
  updateForm,
  deleteForm,
  addQuestion,
  updateQuestion,
  deleteQuestion,
  reorderQuestions,
  cloneForm,
  publishForm,
} from "@/services/form.service";
import { listResponses } from "@/services/response.service";
import { getPublishedForm } from "@/services/form.service";
import { submitResponse } from "@/services/response.service";
import { executeAIFormRequest } from "@/services/ai-form.service";
import { AIFormRequest } from "@/types/ai";
import { getFormSchema } from "@/services/form-filling/form-schema.service";
import { validateResponseForMCP } from "@/services/form-filling/response-validation.service";

interface MCPTool {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, any>;
    required?: string[];
  };
}

const FORM_STUDIO_TOOLS: MCPTool[] = [
  {
    name: "form_list",
    description: "List all forms created by a user",
    inputSchema: {
      type: "object",
      properties: {
        createdBy: { type: "string", description: "Creator username" },
      },
      required: ["createdBy"],
    },
  },
  {
    name: "form_create",
    description: "Create a new form",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Form title" },
        description: { type: "string", description: "Form description" },
        createdBy: { type: "string", description: "Creator username" },
        sourceApp: { type: "string", description: "Source application" },
        externalUserId: { type: "string", description: "External user ID" },
        status: { type: "string", enum: ["draft", "published"], description: "Form status" },
        settings: {
          type: "object",
          properties: {
            collectEmail: { type: "boolean" },
            preventAIResponseAccess: { type: "boolean" },
            responseRestriction: { type: "string", enum: ["allow_multiple", "one_per_email"] },
          },
        },
        questions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              description: { type: "string" },
              type: { type: "string", enum: ["short_text", "paragraph", "multiple_choice", "checkbox", "dropdown"] },
              required: { type: "boolean" },
              options: { type: "array", items: { type: "string" } },
            },
          },
        },
      },
      required: ["title", "createdBy"],
    },
  },
  {
    name: "form_get",
    description: "Get a form by ID",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Form ID" },
        createdBy: { type: "string", description: "Creator username" },
      },
      required: ["id", "createdBy"],
    },
  },
  {
    name: "form_update",
    description: "Update a form",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Form ID" },
        createdBy: { type: "string", description: "Creator username" },
        title: { type: "string" },
        description: { type: "string" },
        status: { type: "string", enum: ["draft", "published"] },
        settings: { type: "object" },
        questions: { type: "array" },
      },
      required: ["id", "createdBy"],
    },
  },
  {
    name: "form_delete",
    description: "Delete a form and all its responses",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Form ID" },
        createdBy: { type: "string", description: "Creator username" },
      },
      required: ["id", "createdBy"],
    },
  },
  {
    name: "question_add",
    description: "Add a question to a form",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Form ID" },
        createdBy: { type: "string", description: "Creator username" },
        question: {
          type: "object",
          properties: {
            title: { type: "string" },
            description: { type: "string" },
            type: { type: "string", enum: ["short_text", "paragraph", "multiple_choice", "checkbox", "dropdown"] },
            required: { type: "boolean" },
            options: { type: "array", items: { type: "string" } },
          },
          required: ["title", "type"],
        },
      },
      required: ["id", "createdBy", "question"],
    },
  },
  {
    name: "question_update",
    description: "Update a question by index",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Form ID" },
        createdBy: { type: "string", description: "Creator username" },
        questionIndex: { type: "number", description: "Question index" },
        question: { type: "object" },
      },
      required: ["id", "createdBy", "questionIndex", "question"],
    },
  },
  {
    name: "question_delete",
    description: "Delete a question by index",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Form ID" },
        createdBy: { type: "string", description: "Creator username" },
        questionIndex: { type: "number", description: "Question index" },
      },
      required: ["id", "createdBy", "questionIndex"],
    },
  },
  {
    name: "question_reorder",
    description: "Reorder questions in a form",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Form ID" },
        createdBy: { type: "string", description: "Creator username" },
        questions: { type: "array" },
      },
      required: ["id", "createdBy", "questions"],
    },
  },
  {
    name: "form_clone",
    description: "Clone a form as a new draft",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Form ID" },
        createdBy: { type: "string", description: "Creator username" },
        newTitle: { type: "string", description: "New title for the clone" },
      },
      required: ["id", "createdBy"],
    },
  },
  {
    name: "form_publish",
    description: "Publish a draft form",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Form ID" },
        createdBy: { type: "string", description: "Creator username" },
      },
      required: ["id", "createdBy"],
    },
  },
  {
    name: "form_responses",
    description: "List responses for a form",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Form ID" },
        createdBy: { type: "string", description: "Creator username" },
      },
      required: ["id", "createdBy"],
    },
  },
  {
    name: "form_public_get",
    description: "Get a published form (public access)",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Form ID" },
      },
      required: ["id"],
    },
  },
  {
    name: "form_response_submit",
    description: "Submit a response to a published form",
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
              value: { type: ["string", "array"] },
            },
            required: ["questionId", "value"],
          },
        },
      },
      required: ["id", "answers"],
    },
  },
  {
    name: "ai_form_command",
    description: "Execute an AI form command (create, add, update, publish)",
    inputSchema: {
      type: "object",
      properties: {
        prompt: { type: "string", description: "Natural language prompt" },
        command: { type: "object", description: "Structured AI command" },
        createdBy: { type: "string", description: "Creator username" },
        sourceApp: { type: "string", description: "Source application" },
        externalUserId: { type: "string", description: "External user ID" },
        formId: { type: "string", description: "Existing form ID for updates" },
      },
      required: ["createdBy"],
    },
  },
  {
    name: "form_schema_get",
    description: "Get complete form schema including questions and response format for AI-assisted submission",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Form ID" },
      },
      required: ["id"],
    },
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
              value: { type: ["string", "array"] },
            },
            required: ["questionId", "value"],
          },
        },
      },
      required: ["id", "answers"],
    },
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
                    value: { type: ["string", "array"] },
                  },
                  required: ["questionId", "value"],
                },
              },
            },
            required: ["answers"],
          },
        },
      },
      required: ["id", "responses"],
    },
  },
];

const TOOL_MAP: Record<string, MCPTool> = {};
FORM_STUDIO_TOOLS.forEach((t) => {
  TOOL_MAP[t.name] = t;
});

async function handleMCPRequest(body: any) {
  const { jsonrpc, id, method, params } = body;

  if (jsonrpc !== "2.0") {
    return { jsonrpc: "2.0", id, error: { code: -32600, message: "Invalid Request" } };
  }

  switch (method) {
    case "initialize":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: {
            tools: {},
          },
          serverInfo: {
            name: "form-studio-mcp",
            version: "1.0.0",
          },
        },
      };

    case "tools/list":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          tools: FORM_STUDIO_TOOLS,
        },
      };

    case "tools/call": {
      const { name: toolName, arguments: args } = params ?? {};
      const tool = TOOL_MAP[toolName];

      if (!tool) {
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Tool not found: ${toolName}` },
        };
      }

      try {
        let result: any;

        switch (toolName) {
          case "form_list":
            result = await listForms(args.createdBy);
            break;
          case "form_create":
            result = await createForm(args);
            break;
          case "form_get":
            result = await getOwnedForm(args.id, args.createdBy);
            break;
          case "form_update":
            result = await updateForm(args.id, args);
            break;
          case "form_delete":
            result = await deleteForm(args.id, args.createdBy);
            break;
          case "question_add":
            result = await addQuestion(args.id, args.createdBy, args.question);
            break;
          case "question_update":
            result = await updateQuestion(args.id, args.createdBy, args.questionIndex, args.question);
            break;
          case "question_delete":
            result = await deleteQuestion(args.id, args.createdBy, args.questionIndex);
            break;
          case "question_reorder":
            result = await reorderQuestions(args.id, args.createdBy, args.questions);
            break;
          case "form_clone":
            result = await cloneForm(args.id, args.createdBy, args.newTitle);
            break;
          case "form_publish":
            result = await publishForm(args.id, args.createdBy);
            break;
          case "form_responses":
            result = await listResponses(args.id, args.createdBy, {
              requestedByAI: true,
            });
            break;
          case "form_public_get":
            result = await getPublishedForm(args.id);
            break;
          case "form_response_submit":
            result = await submitResponse(args.id, args);
            break;
          case "ai_form_command": {
            const aiRequest: AIFormRequest = {
              prompt: args.prompt,
              command: args.command,
              createdBy: args.createdBy,
              sourceApp: args.sourceApp,
              externalUserId: args.externalUserId,
              formId: args.formId,
            };
            result = await executeAIFormRequest(aiRequest);
            break;
          }
          case "form_schema_get":
            result = await getFormSchema(args.id);
            break;
          case "form_response_validate":
            result = await validateResponseForMCP(args.id, args.respondentEmail, args.answers);
            break;
          case "form_response_submit_batch": {
            const { submitResponse } = await import("@/services/response.service");
            const results = await Promise.allSettled(
              args.responses.map((r: any) => submitResponse(args.id, r))
            );
            result = {
              successful: results
                .filter((r): r is PromiseFulfilledResult<any> => r.status === "fulfilled")
                .map((r) => r.value),
              failed: results
                .filter((r): r is PromiseRejectedResult => r.status === "rejected")
                .map((r) => ({ error: r.reason.message })),
            };
            break;
          }
          default:
            return {
              jsonrpc: "2.0",
              id,
              error: { code: -32603, message: `Unsupported tool: ${toolName}` },
            };
        }

        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          },
        };
      } catch (error: any) {
        return {
          jsonrpc: "2.0",
          id,
          error: {
            code: -32603,
            message: error.message || "Internal error",
          },
        };
      }
    }

    default:
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      };
  }
}

export async function POST(request: Request) {
  try {
    const body = await readJson<any>(request);
    const result = await handleMCPRequest(body);
    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error" },
      },
      { status: 400 }
    );
  }
}