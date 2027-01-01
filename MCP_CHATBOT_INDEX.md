# AI Chatbot Documentation Index

## Purpose
This index provides the AI chatbot with quick links and references to all application documentation, API endpoints, and MCP tools available in the Manik0821/Manik0821-projects monorepo. The chatbot can use this index to reason about available capabilities and delegate to the appropriate tools.

---

## 1. Documentation Links

### Primary Documentation
- **MCP Applications Documentation**: `MCP_APPLICATIONS_DOCS.md` - Comprehensive docs for all apps (20KB)
- **MCP Weather Plan**: `MCP_WEATHER_PLAN.md` - Weather-specific MCP plan (7KB)
- **MCP Chatbot Index** (this file) - Current file

### Application-Specific Docs
- **AI Chatbot**: See `MCP_APPLICATIONS_DOCS.md` section 1
- **Form Studio**: See `MCP_APPLICATIONS_DOCS.md` section 2
- **Movie**: See `MCP_APPLICATIONS_DOCS.md` section 3
- **Scheduler**: See `MCP_APPLICATIONS_DOCS.md` section 4
- **Weather**: See `MCP_APPLICATIONS_DOCS.md` section 5 + `MCP_WEATHER_PLAN.md`
- **Shared Components**: See `MCP_APPLICATIONS_DOCS.md` sections 6-9

---

## 2. MCP Tool Index

### Weather Tools (Quick Access)
| Tool | Endpoint | Purpose | Keywords |
|------|----------|---------|----------|
| `get_weather_current` | `GET /api/weather/current?name=<CITY>` | Current conditions | "weather", "current", "now", "today" |
| `get_weather_forecast` | `GET /api/weather/forecast?name=<CITY>` | 7-day forecast | "forecast", "weekly", "next 7 days" |
| `get_weather_historical` | `GET /api/weather/historical?name=<CITY>` | Last 7 days historical | "historical", "past", "last week" |

### AI Generation Tools
| Tool | Endpoint | Purpose | Keywords |
|------|----------|---------|----------|
| `ai_generate_summary` | `POST /api/ai/ai-generate` | AI summary with Langfuse prompt | "summary", "insights", "generate", "tell me about" |
| `ai_transcript_process` | `POST /api/ai/ai-transcript` | Multi-turn conversation | "chat", "conversation", "history" |

### Form Studio Tools
| Tool | Endpoint | Purpose | Keywords |
|------|----------|---------|----------|
| `form_list` | `GET /api/forms?createdBy=<USERNAME>` | List forms by creator | "form", "list forms", "my forms" |
| `form_create` | `POST /api/forms` | Create new form | "form", "create", "new form" |
| `form_get` | `GET /api/forms/[id]?createdBy=<USERNAME>` | Get form details | "form", "get form", "view form" |
| `form_update` | `PATCH /api/forms/[id]` | Update form | "edit", "update form" |
| `form_delete` | `DELETE /api/forms/[id]?createdBy=<USERNAME>` | Delete form | "delete form", "remove form" |
| `question_add` | `POST /api/forms/[id]/questions` | Add question to form | "add question", "new question" |
| `question_update` | `PATCH /api/forms/[id]/questions/[questionIndex]` | Update question | "edit question", "update question" |
| `question_delete` | `DELETE /api/forms/[id]/questions/[questionIndex]?createdBy=<USERNAME>` | Delete question | "delete question", "remove question" |
| `question_reorder` | `POST /api/forms/[id]/questions/reorder` | Reorder questions | "reorder questions", "move question" |
| `form_clone` | `POST /api/forms/[id]/clone` | Clone form | "clone form", "duplicate form" |
| `form_publish` | `PATCH /api/forms/[id]` with `{status: "published"}` | Publish form | "publish", "make public" |
| `form_responses` | `GET /api/forms/[id]/responses?createdBy=<USERNAME>` | List form responses | "responses", "view responses" |
| `form_public_get` | `GET /api/public/forms/[id]` | Get published form | "public form", "view public form" |
| `form_response_submit` | `POST /api/public/forms/[id]/responses` | Submit response | "submit response", "fill form" |
| `ai_form_command` | `POST /api/ai/forms` | Execute AI form command | "ai form", "generate form", "ai create form" |

### Movie Tools
| Tool | Endpoint | Purpose | Keywords |
|------|----------|---------|----------|
| `movie_search` | `GET /api/movie/search?q=<query>` | Search movies | "movie", "search", "find movie" |
| `movie_popular` | `GET /api/movie/popular` | Popular movies | "popular movies", "trending" |
| `movie_details` | `GET /api/movie/details?id=<id>` | Movie details | "movie details", "info about movie" |

### Scheduler Tools
| Tool | Endpoint | Purpose | Keywords |
|------|----------|---------|----------|
| `task_create` | `POST /api/scheduler/tasks` | Create task | "task", "schedule", "plan" |
| `task_get` | `GET /api/scheduler/tasks/[id]` | Get task details | "task details", "view task" |
| `task_update` | `PUT /api/scheduler/tasks/[id]` | Update task | "update task", "modify task" |

---

## 3. Reasoning Workflow Patterns

### Pattern 1: Weather Query
```
User says: "What's the weather like in [CITY]?"
1. Match: `get_weather_current` (keywords: weather, current, now, today)
2. Execute: GET /api/weather/current?name=<CITY>
3. Return: Current weather data
```

### Pattern 2: Weather + AI Summary
```
User says: "Give me a summary of the weather in [CITY]"
1. Match: `get_weather_current` + `ai_generate_summary` (keywords: summary, weather, city)
2. Execute: GET /api/weather/current?name=<CITY>
3. Execute: POST /api/ai/ai-generate with {systemPrompt: "Next-JS/generate/Weather_Insights", variables: {city: "<CITY>"}}
4. Return: Both raw data and AI-generated summary
```

### Pattern 3: Movie Search
```
User says: "Find movies about [TOPIC]"
1. Match: `movie_search` (keywords: movie, search, find)
2. Execute: GET /api/movie/search?q=<TOPIC>
3. Return: Search results
```

### Pattern 4: Task Scheduling
```
User says: "Schedule a task for [DATE] about [TOPIC]"
1. Match: `task_create` (keywords: task, schedule, plan)
2. Execute: POST /api/scheduler/tasks with {title, date, description}
3. Return: Task created confirmation
```

### Pattern 4: Form Creation
```
User says: "Create a form for [PURPOSE]"
1. Match: `form_create` (keywords: form, create, new form)
2. Execute: POST /api/forms with {title, description, questions, createdBy}
3. Return: Form creation confirmation
```

---

## 4. Model Configuration (for reasoning)

| Task Type | Model | Temperature | Max Tokens |
|-----------|-------|-------------|------------|
| Classification/Deterministic | `nvidia/nemotron-3.5-lightning-30b-a3b` | 0 | 100-2048 |
| Creative Generation | `nvidia/nemotron-3.5-lightning-30b-a3b` | 0.3 | 2048 |
| Chat/Conversation | `nvidia/nemotron-3.5-lightning-30b-a3b` | 0.3 | 2048 |

**All models use**: `https://integrate.api.nvidia.com/v1`
**All models require**: `NVIDIA_API_KEY1` environment variable

---

## 5. Langfuse Prompt Management

### Prompt Retrieval
- **Primary**: `langfusePromptClient.prompt.get("prompt-name", { label: "production" })`
- **Fallback**: Local prompt templates when Langfuse unavailable
- **Prompts managed**:
  - `weather_assistant_main` - Main assistant system prompt
  - `weather_intent_classifier` - Weather classification prompt
  - `weather_context_wrapper` - Weather data formatting prompt
  - `weather_insights_prompt` - Weather insights generation prompt
  - `Next-JS/generate/Weather_Insights` - Application-specific prompt

### Fallback Behavior
- If Langfuse credentials missing → use local prompt templates
- If remote prompt not found → use local fallback
- Prompt compilation supports Mustache-style `{{variable}}` substitution

---

## 5. Environment Variables (for chatbot awareness)

| Variable | Value/Range | Used By |
|----------|-------------|---------|
| `NVIDIA_API_KEY1` | Provided in `.env` | All AI generation |
| `NVIDIA_BASE_URL` | `https://integrate.api.nvidia.com` | All AI generation |
| `LANGFUSE_PUBLIC_KEY` | Provided in `.env` | Prompt retrieval |
| `LANGFUSE_SECRET_KEY` | Provided in `.env` | Prompt retrieval |
| `LANGFUSE_BASE_URL` | `https://jp.cloud.langfuse.com` | Prompt retrieval |
| `MONGODB_URI` | Provided in `.env` | Form/storage apps |
| `NEXT_PUBLIC_BASE_URL` | Application base URL | All apps |

---

## 6. Quick Reference: All MCP Tools

| # | Tool Name | HTTP Method | Path | Required Params |
|---|-----------|-------------|------|-----------------|
| 1 | `get_weather_current` | GET | `/api/weather/current` | `name` (city) |
| 2 | `get_weather_forecast` | GET | `/api/weather/forecast` | `name` (city) |
| 3 | `get_weather_historical` | GET | `/api/weather/historical` | `name` (city) |
| 4 | `ai_generate_summary` | POST | `/api/ai/ai-generate` | `systemPrompt`, `variables` |
| 5 | `ai_transcript_process` | POST | `/api/ai/ai-transcript` | `history` array |
| 6 | `form_list` | GET | `/api/forms` | `createdBy` |
| 7 | `form_create` | POST | `/api/forms` | form data (title, description, questions, createdBy) |
| 8 | `form_get` | GET | `/api/forms/[id]` | `createdBy` |
| 9 | `form_update` | PATCH | `/api/forms/[id]` | form id + updates |
| 10 | `form_delete` | DELETE | `/api/forms/[id]` | `createdBy` |
| 11 | `question_add` | POST | `/api/forms/[id]/questions` | form id + question data |
| 12 | `question_update` | PATCH | `/api/forms/[id]/questions/[questionIndex]` | form id + question index + question data |
| 13 | `question_delete` | DELETE | `/api/forms/[id]/questions/[questionIndex]` | `createdBy` |
| 14 | `question_reorder` | POST | `/api/forms/[id]/questions/reorder` | form id + questions array |
| 15 | `form_clone` | POST | `/api/forms/[id]/clone` | form id + createdBy |
| 16 | `form_publish` | PATCH | `/api/forms/[id]` | `{status: "published"}` |
| 17 | `form_responses` | GET | `/api/forms/[id]/responses` | `createdBy` |
| 18 | `form_public_get` | GET | `/api/public/forms/[id]` | form id |
| 19 | `form_response_submit` | POST | `/api/public/forms/[id]/responses` | form id + answers |
| 20 | `ai_form_command` | POST | `/api/ai/forms` | AI form command |
| 21 | `movie_search` | GET | `/api/movie/search` | `q` (query) |
| 22 | `movie_popular` | GET | `/api/movie/popular` | — |
| 23 | `movie_details` | GET | `/api/movie/details` | `id` (movie id) |
| 24 | `task_create` | POST | `/api/scheduler/tasks` | task data (title, date, description) |
| 25 | `task_get` | GET | `/api/scheduler/tasks/[id]` | task id |
| 26 | `task_update` | PUT | `/api/scheduler/tasks/[id]` | task id + updates |

---

## 7. How to Use This Index

### Step 1: Classify User Intent
Read the user's message and match keywords to one of the tool categories above.

### Step 2: Select the Appropriate Tool
Choose the matching MCP tool from the index.

### Step 3: Execute the Tool
Call the endpoint with the required parameters (extract any entities like city names, dates, topics from the user message).

### Step 4: Combine and Present
Merge the tool's output with any additional context and present to the user.

### Step 5: Handle Fallbacks
If a tool fails (e.g., Langfuse unavailable), use the documented fallback behaviors (local prompts, cached data, etc.).

---

## 8. Examples

### Example 1: Weather Query
```
User: "What's the current weather in Tokyo?"
1. Keywords: "weather", "current", "Tokyo"
2. Match: `get_weather_current`
3. Execute: GET /api/weather/current?name=Tokyo
4. Result: { current: {temp: 18, humidity: 65, wind: 3}, hourly: [...] }
5. Present: "Currently in Tokyo: 18°C, 65% humidity, 3m/s wind. Hourly forecast: ..."
```

### Example 2: AI Summary + Weather
```
User: "Summarize today's weather in Paris"
1. Keywords: "summarize", "weather", "Paris"
2. Match: `get_weather_current` + `ai_generate_summary`
3. Execute 1: GET /api/weather/current?name=Paris
4. Execute 2: POST /api/ai/ai-generate with {systemPrompt: "Next-JS/generate/Weather_Insights", variables: {city: "Paris"}}
5. Result 1: Current weather data
6. Result 2: AI-generated summary text
7. Present: "In Paris today: 22°C, partly cloudy. [AI summary: ...]"
```

### Example 3: Movie Search
```
User: "What movies are similar to Inception?"
1. Keywords: "movie", "similar", "Inception"
2. Match: Could use `movie_details` (if Inception ID known) or create a custom search
3. Execute: GET /api/movie/search?q=movies+similar+to+Inception
   OR: GET /api/movie/popular then filter
4. Present: Search results or similar movies
```

---

## 9. Maintenance Notes

- **Add new tools**: Append to the MCP Tool Index table and update the reasoning workflow patterns
- **Update models**: If model changes, update the Model Configuration table
- **New endpoints**: Add to the Quick Reference table and update reasoning workflows
- **Langfuse prompts**: Update the Prompt Retrieval section if prompts change
- **Environment variables**: Update the Environment Variables table if new vars added

---

*Index generated 2026-12-31 for the AI chatbot in the Manik0821/Manik0821-projects monorepo. All applications type-checked and production-built. The chatbot can use this index to reason about available capabilities and delegate to appropriate MCP tools.*