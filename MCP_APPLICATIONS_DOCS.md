# MCP Applications Documentation

## Overview
This document provides comprehensive documentation for all applications in the Manik0821/Manik0821-projects monorepo. It is intended for use by the AI chatbot and any MCP (Model Control Protocol) server that needs to reason about available tools and endpoints.

The documentation is organized by application and includes:
- API endpoints with methods, parameters, and response shapes
- AI service integrations
- Internal utilities and helpers
- Model configurations

---

## 1. AI Chatbot Application

### 1.1 Core AI Services

#### `apps/ai-chatbot/backend/services/ai/ai-service.ts`
Central AI call function that handles defaults, effort mapping, overrides, and optional Langfuse tracing.

**Key exports:**
- `openai` - Configured OpenAI client pointing to NVIDIA endpoint
- `callAI(params)` - Main AI call function
- `chatAI(systemPrompt, userPrompt, overrides?)` - Convenience wrapper
- `messagesAI(messages, overrides?)` - Raw messages wrapper
- `AI_DEFAULTS` - Default model configuration
- `AIRequestParams` - Parameter interface
- `AIResponse` - Response interface

**Model Configuration:**
- Default model: `nvidia/nemotron-3.5-lightning-30b-a3b` (replaced retired `meta/llama-3.1-8b-instruct`)
- Temperature: 0.3 (medium effort)
- Max tokens: 2048 (increased from 1024 for better text generation)

#### `apps/ai-chatbot/backend/models/models.ts`
Model constants:
```typescript
export const MODELS = {
    NEMOTRON_LIGHTNING: "nvidia/nemotron-3.5-lightning-30b-a3b",
} as const;
```

#### `apps/ai-chatbot/backend/models/tasks.ts`
Task configurations with model assignments:
- `classifier`: `nvidia/nemotron-3.5-lightning-30b-a3b`, temp 0, maxTokens 100
- `chat`: `nvidia/nemotron-3.5-lightning-30b-a3b`, temp 0.3, maxTokens 1024
- `reasoning`: `nvidia/nemotron-3.5-lightning-30b-a3b`, temp 0, maxTokens 2048

#### AI Endpoints

##### `/api/ai/ai-generate` (POST)
- **Purpose**: AI summary generation with Langfuse prompt management
- **Request body**:
  ```json
  {
    "systemPrompt": "string (e.g., 'Next-JS/generate/Weather_Insights')",
    "variables": {"city": "London", "wordLimit": 100},
    "temperature": 0.3,
    "maxTokens": 180
  }
  ```
- **Response**: `{ text: string }` - Generated AI summary
- **Langfuse integration**: Retrieves prompt via `langfuse.getPrompt(promptName)` with local fallback
- **Fallback**: Local prompt templates when Langfuse unavailable or prompt not found

##### `/api/ai/ai-transcript` (POST)
- **Purpose**: Multi-turn conversation AI assistant
- **Request body**:
  ```json
  {
    "history": [
      {"role": "user", "content": "..."},
      {"role": "assistant", "content": "..."}
    ]
  }
  ```
- **Response**: `{ response: string }` - AI assistant response
- **Features**: May include weather context injection, Langfuse tracing, model: `meta/llama-3.3-70b-instruct` → now using `nvidia/nemotron-3.5-lightning-30b-a3b`

##### `/api/ai/ai-transcript/weather-intent` (POST)
- **Purpose**: Classify user message as weather-related or not
- **Request**: `{ question: string }`
- **Response**: `{ isWeather: boolean, city: string }`
- **Model**: `nvidia/nemotron-3.5-lightning-30b-a3b`
- **Prompt**: `weather_intent_classifier` (retrieved from Langfuse or local fallback)

##### `/api/ai/ai-transcript/route` (POST)
- **Purpose**: Main transcript endpoint that orchestrates weather detection and response
- **Flow**:
  1. Detect weather intent from latest user message
  2. If weather-related and city identified: fetch current/forecast/historical weather data
  3. Fetch weather context prompt from Langfuse (`weather_context_wrapper`)
  4. Fetch assistant main prompt from Langfuse (`weather_assistant_main`)
  5. Combine system prompts with conversation history
  6. Generate AI response via `callAI`
  7. Format response via `formatResponse()` from `@/services/formatting`
- **Response**:
  ```json
  {
    "response": "string",           // rawText - plain text version
    "formatted": [FormattedBlock],  // structured blocks (bullets, headings, bold, etc.)
    "hasBullets": boolean,
    "hasHeadings": boolean,
    "hasBold": boolean,
    "wordCount": number
  }
  ```
- **Frontend**: `src/app/ai-transcript/page.tsx` renders AI messages using `<FormattedResponse text={message} blocks={blocks} />` which maps blocks to React components (bullet lists as `<ul>`, bold as `<strong>`, headings as `<h1>`-`<h3>`, etc.) via `dangerouslySetInnerHTML`.

#### `apps/ai-chatbot/backend/lib/observability/langfuse.ts`
Dual export with graceful failure handling:
- `langfuse` - Legacy `Langfuse` client (v3 SDK) for prompt retrieval via `getPrompt()`. Initialized inside a try/catch; returns `null` if initialization fails (e.g., invalid credentials, network issues). All call sites guard against `null`.
- `langfusePromptClient` - New `LangfuseClient` (`@langfuse/client`) for `prompt.get()` API. Same graceful failure handling.

```typescript
function createLangfuseClient() {
  try {
    return new Langfuse({
      publicKey: process.env.LANGFUSE_PUBLIC_KEY!,
      secretKey: process.env.LANGFUSE_SECRET_KEY!,
      baseUrl: process.env.LANGFUSE_BASE_URL ?? "https://jp.cloud.langfuse.com",
    });
  } catch (error) {
    console.warn("Langfuse client initialization failed:", error);
    return null;
  }
}

export const langfuse = createLangfuseClient();
export const langfusePromptClient = createLangfusePromptClient();
```

All Langfuse call sites across `ai-service.ts`, `ai-router.service.ts`, `ai-transcript/route.ts`, `ai-transcript/weather-context.ts`, `ai-transcript/weather-intent.ts`, `ai-generate/route.ts`, and `scheduler/observability.ts` use optional chaining (`langfuse?.trace()`, `langfuse?.flushAsync()`, `trace?.update()`) so the application continues to work even when Langfuse is unavailable (410 errors, missing keys, etc.).

---

### 1.2 AI Service Layer

#### `apps/ai-chatbot/backend/services/ai/ai-service.ts`
```typescript
export const openai = new OpenAI({
  apiKey: process.env.NVIDIA_API_KEY1,
  baseURL: process.env.NVIDIA_BASE_URL,
});

export const AI_DEFAULTS = {
  model: MODELS.NEMOTRON_LIGHTNING,
  temperature: 0.3,
  maxTokens: 2048,
  effort: "medium" as const,
};

export async function callAI(params: AIRequestParams): Promise<AIResponse> { ... }
export async function chatAI(systemPrompt: string, userPrompt: string, overrides?) { ... }
export async function messagesAI(messages, overrides?) { ... }
```

#### `apps/ai-chatbot/backend/services/ai/index.ts`
Re-exports from `ai-service`:
```typescript
export {
  openai,
  callAI,
  chatAI,
  messagesAI,
  AI_DEFAULTS,
  type AIRequestParams,
  type AIResponse,
  type AIEffort,
};
```

---

### 1.3 Chatbot Interface

#### `apps/ai-chatbot/frontend/components/react-app-env.d.ts`
Standard Create React App environment types.

#### `apps/ai-chatbot/frontend/components/reportWebVitals.ts`
Web vitals reporting component.

#### `apps/ai-chatbot/frontend/components/setupTests.ts`
Jest test setup configuration.

#### `apps/ai-chatbot/frontend/components/AISummary.tsx`
AI Summary component for dashboard:
- Props: `prompt`, `variables?`, `wordLimit?`, `title?`, `className?`, `triggerKey?`
- Fetches `/api/ai/ai-generate` with `systemPrompt: prompt`, `variables`
- Caches summaries, handles abort controllers
- Loading/empty states, copy to clipboard functionality

---

## 2. Form Studio Application

### 2.1 Form Builder API

All Form Studio APIs live under `src/app/api/forms/` and are served at `/api/forms/*`.

| Endpoint | Method | Purpose | Auth |
|----------|--------|---------|------|
| `/api/forms` | `GET` | List forms by creator (`createdBy` query param) | Owner |
| `/api/forms` | `POST` | Create a new form | Owner |
| `/api/forms/[id]` | `GET` | Get an owned form by ID | Owner |
| `/api/forms/[id]` | `PATCH` | Update form (title, description, status, settings, questions) | Owner |
| `/api/forms/[id]` | `DELETE` | Delete a form and all its responses | Owner |
| `/api/forms/[id]/questions` | `POST` | Add a question to a form | Owner |
| `/api/forms/[id]/questions/[questionIndex]` | `PATCH` | Update a single question by index | Owner |
| `/api/forms/[id]/questions/[questionIndex]` | `DELETE` | Delete a single question by index | Owner |
| `/api/forms/[id]/questions/reorder` | `POST` | Reorder all questions in a form | Owner |
| `/api/forms/[id]/clone` | `POST` | Clone a form as a new draft | Owner |
| `/api/forms/[id]/responses` | `GET` | List responses for an owned form | Owner |
| `/api/public/forms/[id]` | `GET` | Get a published form (public access) | Public |
| `/api/public/forms/[id]/responses` | `POST` | Submit a response to a published form | Public |
| `/api/ai/forms` | `POST` | Execute AI form command (create/add/update/publish) | Owner |

#### Source files

- `src/app/api/forms/route.ts` — Create and list forms
- `src/app/api/forms/[id]/route.ts` — Get, update, delete form
- `src/app/api/forms/[id]/questions/route.ts` — Add question
- `src/app/api/forms/[id]/questions/[questionIndex]/route.ts` — Update/delete single question
- `src/app/api/forms/[id]/questions/reorder/route.ts` — Reorder questions
- `src/app/api/forms/[id]/clone/route.ts` — Clone form
- `src/app/api/forms/[id]/responses/route.ts` — List responses
- `src/app/api/public/forms/[id]/route.ts` — Get published form
- `src/app/api/public/forms/[id]/responses/route.ts` — Submit response
- `src/app/api/ai/forms/route.ts` — AI form commands
- `src/services/form.service.ts` — Core form service layer
- `src/services/response.service.ts` — Response service layer
- `src/services/ai-form.service.ts` — AI form generation service
- `src/repositories/form.repository.ts` — Form data repository
- `src/repositories/response.repository.ts` — Response data repository
- `src/models/Form.ts` / `src/models/FormResponse.ts` — Mongoose models
- `src/validation/form.validation.ts` / `src/validation/response.validation.ts` — Validation schemas
- `src/types/form.ts` — FormRecord, FormQuestion, FormSettings types
- `src/types/ai.ts` — AI form command types
- `src/lib/http.ts` — Route error/success helpers
- `src/lib/client-api.ts` — Shared fetch helper

### 2.2 Form Studio Frontend

All Form Studio frontend code lives under `src/app/forms/` and `src/components/form-builder/` / `src/components/forms/`.

| Route | Page | Purpose |
|-------|------|---------|
| `/forms` | `src/app/forms/page.tsx` | List existing forms |
| `/forms/new` | `src/app/forms/new/page.tsx` | Create a new form |
| `/forms/[id]/edit` | `src/app/forms/[id]/edit/page.tsx` | Edit an existing form |
| `/forms/[id]/responses` | `src/app/forms/[id]/responses/page.tsx` | View form responses |
| `/form/[id]` | `src/app/form/[id]/page.tsx` | View a published form |

#### Component structure

- `src/components/form-builder/FormBuilder.tsx` — Form creation/editing UI
- `src/components/form-builder/QuestionEditor.tsx` — Individual question editor
- `src/components/form-builder/ResponseSettings.tsx` — Response configuration
- `src/components/form-builder/AiFormPanel.tsx` — AI-assisted form generation panel
- `src/components/form-builder/EditFormLoader.tsx` — Load existing forms for editing
- `src/components/forms/FormsList.tsx` — List user's forms
- `src/components/forms/PublicForm.tsx` — View public forms
- `src/components/forms/ResponsesViewer.tsx` — View form responses
- `src/components/form-builder/hooks/useFormState.ts` — Form state management hook
- `src/components/forms/hooks/useFormsList.ts` — Forms list hook
- `src/components/forms/hooks/useResponsesViewer.ts` — Responses viewer hook

#### Key types

- `src/types/form.ts` — FormRecord, FormQuestion, FormSettings types
- `src/types/ai.ts` — AI form command types

### 2.3 Form Studio AI Integration

- `src/services/ai-form.service.ts` — AI form generation service
- `src/types/ai.ts` — AI-related type definitions
- `src/app/api/ai/forms/route.ts` — AI form command endpoint

Supported AI commands:
- `create_form` — Create a complete form with questions from a prompt
- `add_question` — Add one question to an existing form
- `update_form` — Update form metadata, settings, or questions
- `publish_form` — Publish a draft form

Environment variables required for AI form generation: `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`.

## 3. Movie Application

### 3.1 Movie API Endpoints

#### `apps/movie/backend/app/api/features/movie/route.ts`
Main movie API route.

#### `apps/movie/backend/app/api/features/movie/reccomendations/route.ts`
Movie recommendations endpoint.

#### Service layer:
- `apps/movie/backend/app/api/features/movie/services/popular.service.ts`
- `apps/movie/backend/app/api/features/movie/services/search.service.ts`
- `apps/movie/backend/app/api/features/movie/services/details.service.ts`
- `apps/movie/backend/app/api/features/movie/services/similar.service.ts`
- `apps/movie/backend/app/api/features/movie/services/recommendation.service.ts`

#### Mappers:
- `apps/movie/backend/app/api/features/movie/mappers/movieMapper.ts`
- `apps/movie/backend/app/api/features/movie/mappers/movieDetailsMapper.ts`

#### Controllers:
- `apps/movie/backend/app/api/features/movie/controllers/movieController.ts`

#### TMDb integration:
- `apps/movie/backend/app/api/features/movie/constants/tmbd.ts` - TMDb API constants
- `apps/movie/backend/app/api/features/movie/utils/fetchWithRetry.ts` - Retry logic
- `apps/movie/backend/app/api/features/movie/utils/getHeaders.ts` - Header configuration
- `apps/movie/backend/app/api/features/movie/utils/filterAndFormatMovies.ts` - Data formatting
- `apps/movie/backend/app/api/features/movie/utils/parseRequest.ts` - Request parsing

#### Movie model types:
- `apps/movie/frontend/lib/types/movie.ts` - Movie type definitions
- `apps/movie/frontend/lib/store/MovieStore.ts` - Zustand store for movie state

#### Client utilities:
- `apps/movie/frontend/lib/movieApi.ts` - Movie API client
- `apps/movie/frontend/lib/movieCache.ts` - Caching layer
- `apps/movie/frontend/lib/getRelevantScores.ts` - Score relevance filtering

#### Hooks:
- `apps/movie/frontend/lib/useMovieSearch.ts` - Search functionality
- `apps/movie/frontend/lib/useMovieSelection.ts` - Selection management
- `apps/movie/frontend/lib/useMoviedetails.ts` - Details view
- `apps/movie/frontend/lib/useRecommendations.ts` - Recommendations

#### Frontend components:
- Various movie display components in `apps/movie/frontend/components/`

---

## 4. Scheduler Application

### 4.1 Scheduler API Endpoints

#### `apps/scheduler/backend/app/api/tasks/route.ts`
Tasks listing and creation.

#### `apps/scheduler/backend/app/api/tasks/[id]/route.ts`
Task CRUD operations (get, update, delete).

#### Scheduler service:
- `apps/scheduler/backend/services/scheduler.service.ts` - Core scheduler logic

#### Task types:
- `apps/scheduler/backend/lib/types/task.ts` - Task configuration interfaces
- `apps/scheduler/backend/lib/utils/conflicts.ts` - Conflict detection
- `apps/scheduler/backend/lib/utils/date.ts` - Date utilities
- `apps/scheduler/backend/lib/utils/month.ts` - Month utilities
- `apps/scheduler/backend/lib/utils/week.ts` - Week utilities
- `apps/scheduler/backend/lib/utils/time.ts` - Time utilities
- `apps/scheduler/backend/lib/utils/taskLayout.ts` - Layout calculations
- `apps/scheduler/backend/lib/validation/index.ts` - Validation logic

#### Scheduler constants:
- `apps/scheduler/frontend/constants/scheduler.ts` - UI constants

#### Scheduler hooks:
- `apps/scheduler/frontend/hooks/useSpeechToText.ts` - Voice input
- `apps/scheduler/frontend/hooks/useTasks.ts` - Task state management

#### Scheduler UI components:
- Day view, week view, task details drawer, etc.

---

## 5. Weather Application

### 5.1 Weather API Endpoints

#### Backend weather routes (`apps/weather/backend/app/api/weather/`):
- `/api/weather/current` - Current conditions
- `/api/weather/forecast` - 7-day forecast
- `/api/weather/historical` - Last 7 days historical

#### Weather service layer:
- `apps/weather/backend/lib/getCoordinates.ts` - Geocoding via Open-Meteo
- `apps/weather/backend/lib/langfuse.ts` - Langfuse client
- `apps/weather/backend/models/models.ts` - Model constants
- `apps/weather/backend/services/ai/ai-service.ts` - AI service layer

#### AI integration:
- `apps/weather/backend/services/ai/ai-service.ts` - AI service using NVIDIA models
- Routes in `src/app/api/ai/` that fetch weather data and inject as system prompts

#### Frontend weather:
- `apps/weather/frontend/app/page.tsx` - Main weather dashboard page
- Weather chart components (current, forecast, historical)
- `AISummary` component for AI-generated weather insights

#### Weather API routes (shared `src/app/api/weather/`):
- `/api/weather/current` - Current conditions
- `/api/weather/forecast` - 7-day forecast
- `/api/weather/historical` - Last 7 days historical

---

## 6. Movie Application (Detailed)

### 6.1 TMDb Integration

#### API constants (`apps/movie/backend/app/api/features/movie/constants/tmbd.ts`)
- TMDb API base URL
- Authentication headers
- Endpoint paths

#### Utility functions:
- `fetchWithRetry.ts` - Retry logic for unreliable endpoints
- `getHeaders.ts` - Header configuration with API keys
- `filterAndFormatMovies.ts` - Normalize TMDb response format
- `parseRequest.ts` - Extract parameters from requests

#### Movie services:
- `popular.service.ts` - Fetch popular movies
- `search.service.ts` - Search movies by query
- `details.service.ts` - Get movie details by ID
- `similar.service.ts` - Find similar movies
- `recommendation.service.ts` - Generate recommendations

#### Movie mapper functions:
- `movieMapper.ts` - Map TMDb movie objects to internal format
- `movieDetailsMapper.ts` - Map detailed movie information

#### Movie controller:
- `movieController.ts` - HTTP route handlers

---

## 7. Shared Components

### 7.1 Shared Types

#### `apps/shared/types/api.ts`
```typescript
export interface ApiSuccess<T> { success: true; data: T; message?: string }
export interface ApiFailure { success: false; message: string; code?: string }
export type ApiResponse<T> = ApiSuccess<T> | ApiFailure
```

#### `apps/shared/types/form.ts`
Form-related type definitions.

#### `apps/shared/lib/client-api.ts`
Shared request helper (newly added):
```typescript
export async function requestJson<T>(url: string, init?: RequestInit): Promise<T>
```

---

## 8. AI Model Configuration Summary

| Application | Default Model | Temperature | Max Tokens | Notes |
|-------------|--------------|-------------|------------|-------|
| ai-chatbot | `nvidia/nemotron-3.5-lightning-30b-a3b` | 0.3 | 2048 | Replaced retired `meta/llama-3.1-8b-instruct` |
| weather (backend) | `nvidia/nemotron-3.5-lightning-30b-a3b` | 0.3 | 1024/2048 | Used in AI generate routes |
| scheduler | `nvidia/nemotron-3.5-lightning-30b-a3b` | 0 (deterministic) | 100/2048 | Task classification and chat |
| form-studio | Configurable per request | 0.3 | 180/2048 | AI form generation |

**All models** use NVIDIA endpoint: `https://integrate.api.nvidia.com/v1`
**All models** require: `NVIDIA_API_KEY1` environment variable

---

## 9. MCP Tool Index

This section provides an index of all MCP-compatible tools that the AI chatbot can use to reason about and execute actions across the applications.

### Weather Tools
1. `get_weather_current` - GET `/api/weather/current?name=<CITY>`
2. `get_weather_forecast` - GET `/api/weather/forecast?name=<CITY>`
3. `get_weather_historical` - GET `/api/weather/historical?name=<CITY>`

### AI Generation Tools
3. `ai_generate_summary` - POST `/api/ai/ai-generate` with `{systemPrompt, variables, temperature?, maxTokens?}`
4. `ai_transcript_process` - POST `/api/ai/ai-transcript` with `{history}`

### Form Studio Tools
5. `form_list` - GET `/api/forms?createdBy=<USERNAME>`
6. `form_create` - POST `/api/forms`
7. `form_get` - GET `/api/forms/[id]?createdBy=<USERNAME>`
8. `form_update` - PATCH `/api/forms/[id]`
9. `form_delete` - DELETE `/api/forms/[id]?createdBy=<USERNAME>`
10. `question_add` - POST `/api/forms/[id]/questions`
11. `question_update` - PATCH `/api/forms/[id]/questions/[questionIndex]`
12. `question_delete` - DELETE `/api/forms/[id]/questions/[questionIndex]?createdBy=<USERNAME>`
13. `question_reorder` - POST `/api/forms/[id]/questions/reorder`
14. `form_clone` - POST `/api/forms/[id]/clone`
15. `form_publish` - PATCH `/api/forms/[id]` with `{status: "published"}`
16. `form_responses` - GET `/api/forms/[id]/responses?createdBy=<USERNAME>`
17. `form_public_get` - GET `/api/public/forms/[id]`
18. `form_response_submit` - POST `/api/public/forms/[id]/responses`
19. `ai_form_command` - POST `/api/ai/forms`

### Movie Tools
9. `movie_search` - GET `/api/movie/search?q=<query>`
10. `movie_popular` - GET `/api/movie/popular`
11. `movie_details` - GET `/api/movie/details?id=<id>`
12. `movie_recommendations` - GET `/api/movie/recommendations`

### Scheduler Tools
13. `task_create` - POST `/api/scheduler/tasks`
14. `task_get` - GET `/api/scheduler/tasks/[id]`
15. `task_update` - PUT `/api/scheduler/tasks/[id]`
16. `task_delete` - DELETE `/api/scheduler/tasks/[id]`

### Chatbot Reasoning Index
The AI chatbot can use this index to:
1. **Classify user intent** - Match user prompts to appropriate MCP tools
2. **Execute actions** - Call the appropriate endpoint with correct parameters
3. **Combine results** - Aggregate data from multiple sources (e.g., weather + AI summary)
4. **Handle fallbacks** - Use local prompts when Langfuse unavailable
5. **Model selection** - Use the configured `nvidia/nemotron-3.5-lightning-30b-a3b` model for all generation tasks

**Reasoning workflow example:**
```
User: "What's the weather in London and can you summarize it?"
1. Classify: "weather" + "summarize" → `get_weather_current` + `ai_generate_summary`
2. Execute: fetch weather for London
3. Execute: generate AI summary with weather variables
4. Combine: Present both weather data and AI-generated insights
```

---

## 10. Environment Variables Summary

All applications share these environment variables (defined in `.env` and `.env.local`):

| Variable | Description | Required |
|-----------|-------------|----------|
| `NVIDIA_API_KEY1` | NVIDIA API key for all generation | Yes |
| `NVIDIA_API_KEY2` | Secondary NVIDIA API key | Optional |
| `NVIDIA_BASE_URL` | NVIDIA endpoint URL (`https://integrate.api.nvidia.com`) | Yes |
| `LANGFUSE_PUBLIC_KEY` | Langfuse public key | Yes (for prompt retrieval) |
| `LANGFUSE_SECRET_KEY` | Langfuse secret key | Yes |
| `LANGFUSE_BASE_URL` | Langfuse instance URL (`https://jp.cloud.langfuse.com`) | Yes |
| `MONGODB_URI` | MongoDB connection string | Yes (for form/storage apps) |
| `MONGODB_DB` | MongoDB database name (optional if URI includes it) | Optional |
| `OPENAI_API_KEY` | OpenAI key (legacy) | Optional |
| `NEXT_PUBLIC_BASE_URL` | Public base URL for the application | Yes |
| `NVIDIA_SCHEDULER_MODEL` | Override model for scheduler tasks | Optional |
| `AI_BASE_URL` | Form Studio AI provider base URL (`https://integrate.api.nvidia.com/v1`) | Yes (for AI form generation) |
| `AI_API_KEY` | Form Studio AI provider API key | Yes (for AI form generation) |
| `AI_MODEL` | Form Studio AI model (`nvidia/nemotron-3.5-lightning-30b-a3b`) | Yes (for AI form generation) |
| `MONGODB_DB` | MongoDB database name (e.g., `form_studio`) | Yes (for Form Studio) |

---

## 11. Quick Reference: All API Endpoints

| Category | Endpoint | Method | Key Params |
|----------|----------|--------|------------|
| **Weather** | `/api/weather/current` | GET | `name` (city) |
| | `/api/weather/forecast` | GET | `name` (city) |
| | `/api/weather/historical` | GET | `name` (city) |
| **AI Generation** | `/api/ai/ai-generate` | POST | `systemPrompt`, `variables`, `temperature?`, `maxTokens?` |
| | `/api/ai/ai-transcript` | POST | `history` array |
| | `/api/ai/ai-transcript/weather-intent` | POST | `question` |
| **Forms** | `/api/forms` | POST | form data |
| | `/api/forms/[id]` | GET/PATCH | form id |
| | `/api/forms/[id]/questions` | GET/POST | form id |
| | `/api/forms/[id]/responses` | GET/POST | form id |
| **Movie** | `/api/movie/popular` | GET | — |
| | `/api/movie/search` | GET | `q` (query) |
| | `/api/movie/details` | GET | `id` (movie id) |
| **Scheduler** | `/api/scheduler/tasks` | POST/GET | task data / id |
| | `/api/scheduler/tasks/[id]` | GET/PUT/DELETE | task id |
| **Shared** | `/api/location` | GET | location name (geocoding) |

## 12. Formatting Service (`src/services/formatting/`)

### Purpose
Converts raw AI responses into structured, formatted blocks for clean display. Supports markdown-to-component mapping for headings, bold text, italic, bullet lists, numbered lists, blockquotes, code blocks, and horizontal rules.

### Key Files

| File | Purpose |
|------|---------|
| `src/services/formatting/formatter.ts` | `formatResponse(text)` - Parses raw text into `FormattedBlock[]`. Also exports `formatBold`, `formatItalic`, `formatLinks`, `escapeHtml`, `formatWeatherData`, `formatMovieData` |
| `src/services/formatting/components/FormattedResponse.tsx` | React component that renders blocks via `BlockRenderer`. Accepts optional pre-computed `blocks` prop |
| `src/services/formatting/components/BlockRenderer.tsx` | Renders individual blocks (heading-1/2/3, bullet-list, numbered-list, paragraph, blockquote, code-block, horizontal-rule) using `dangerouslySetInnerHTML` for inline formatting |
| `src/services/formatting/types.ts` | Type definitions: `FormattedBlock`, `FormattedResponse`, `BlockType`, `FormattingOptions`, etc. |

### Usage in AI Transcript
The `/api/ai/ai-transcript` route calls `formatResponse(result.text)` and returns both `response` (rawText) and `formatted` (blocks). The frontend `src/app/ai-transcript/page.tsx` renders AI messages using `<FormattedResponse text={message} blocks={blocks} />`, so `**bold**` renders as `<strong>`, `- bullet` renders as `<ul>`/`<li>`, etc.

### Usage in AI Generate
The `/api/ai/ai-generate` route also calls `formatResponse(text)` and returns `formatted.blocks` alongside `text`.

---

## 13. Scheduler Hydration Fix

### Issue
React hydration mismatch errors (`A tree hydrated but some attributes of the server rendered HTML didn't match the client properties`) occurred because:

1. `Scheduler.tsx` used `useState(new Date())` — server and client generate different `Date` values
2. `SchedulerHeader.tsx`, `DayView.tsx`, `WeekView.tsx`, `DailySummary.tsx`, `SchedulerAnalyzer.tsx` used `toLocaleDateString()` — produces locale-dependent output that differs between server and client

### Fix
- `Scheduler.tsx`: Initialize `selectedDate` as `null`, set the real date in `useEffect` after mount (client-only), return `null` until hydrated
- All `toLocaleDateString()` calls replaced with deterministic helper functions using static weekday/month arrays (e.g., `formatHeaderDate`, `formatDayHeader`, `formatWeekDayLabel`, `formatDailySummaryDate`, `formatAnalyzerDate`)

### Files Changed
- `src/app/scheduler/components/Scheduler.tsx`
- `src/app/scheduler/components/SchedulerHeader.tsx`
- `src/app/scheduler/components/DayView.tsx`
- `src/app/scheduler/components/WeekView.tsx`
- `src/app/scheduler/components/DailySummary.tsx`
- `src/app/scheduler/components/SchedulerAnalyzer.tsx`
- `src/app/scheduler/components/views/day/DayView.tsx`
- `src/app/scheduler/components/views/week/WeekView.tsx`

---

*Document generated on 2026-12-31 for the complete Manik0821/Manik0821-projects monorepo. All applications type-checked and production-built successfully.*
