# MCP Server Plan — Weather App

## 1. Overview
This plan documents **all public API endpoints** for the Weather app in this repository, grouped by function, so they can be consumed by an MCP (Model Control Protocol) server or a lightweight orchestrator. The orchestrator will receive a natural‑language prompt, classify the intent, and route to the appropriate endpoint below — no chatbot wiring is required yet.

---

## 2. Core Weather Data Endpoints

| # | Endpoint | Method | Required Query Parameters | Response | Description |
|---|----------|--------|--------------------------|----------|-------------|
| W1 | `/api/weather/current` | `GET` | `name` (city) | `{ current: {...}, hourly: {time, temperature_2m, relative_humidity_2m, wind_speed_10m} }` | Returns the current weather conditions for a city. Uses Open-Meteo geocoding + current API. |
| W2 | `/api/weather/forecast` | `GET` | `name` (city) | `{ daily: {time, temperature_2m_max, temperature_2m_min, precipitation_sum} }` | 7‑day daily forecast. |
| W3 | `/api/weather/historical` | `GET` | `name` (city) | `{ daily: {time, temperature_2m_max, temperature_2m_min, precipitation_sum} }` | Last 7‑day historical weather. |
| W4 | `/api/weather` (root) | `GET` | `name` (city) | Same shape as W1 (current only) | Convenience alias; delegates to `/api/weather/current`. |

**Geocoding** (internal, not exposed publicly): each endpoint first calls `/lib/getCoordinates` which queries `https://geocoding-api.open-meteo.com/v1/search?name={city}&count=1` to obtain `latitude`/`longitude`.

---

## 3. AI‑Integrated Endpoints (already in the codebase)

| # | Endpoint | Method | Body | Response | Description |
|---|----------|--------|------|----------|-------------|
| A1 | `/api/ai/ai-generate` | `POST` | `{ systemPrompt: string, variables?: {}, temperature?: number, maxTokens?: number }` | `{ text: string }` | Generates AI summary using a Langfuse‑managed prompt (currently `Next‑JS/generate/Weather_Insights`). The prompt is retrieved via the new `LangfuseClient.prompt.get` API; if Langfuse is unavailable, a local fallback prompt is used. |
| A2 | `/api/ai/ai-transcript` | `POST` | `{ history: [{role, content}] }` | `{ response: string }` | Full‑conversation AI assistant that may include weather context (fetches current/forecast/historical data and injects it as a system prompt). |
| A3 | `/api/ai/scheduler` | `POST` | `{ message, selectedDate, currentDate, confirm? }` | `{ success, parsed: {intent, task}, result }` | Scheduling‑oriented AI routing (not weather‑specific but part of the same AI surface). |

---

## 3. MCP‑Friendly Tool Calls

The orchestrator (or any downstream consumer) can invoke these endpoints directly. Below is the exact `curl`‑style contract each tool should implement.

### Tool: `get_weather_current`
```text
GET /api/weather/current?name=<CITY>
```
- **Purpose**: Instant current conditions.
- **Example**: `get_weather_current(city="London")` → `{ current: {temperature: 15, humidity: 78, wind_speed: 5}, hourly: [...] }`

### Tool: `get_weather_forecast`
```text
GET /api/weather/forecast?name=<CITY>
```
- **Purpose**: 7‑day forecast summary.
- **Example**: `get_weather_forecast(city="Paris")` → `{ daily: [{date, temp_max, temp_min, precip}...] }`

### Tool: `get_weather_historical`
```text
GET /api/weather/historical?name=<CITY>
```
- **Purpose**: Last 7 days of historical data.
- **Example**: `get_weather_historical(city="Rome")` → `{ daily: [{date, temp_max, temp_min, precip}...] }`

### Tool: `ai_generate_summary`
```text
POST /api/ai/ai-generate
Content-Type: application/json
{
  "systemPrompt": "Next-JS/generate/Weather_Insights",
  "variables": {"city": "London", "wordLimit": 100}
}
```
- **Purpose**: AI‑generated weather‑insights summary, using the Langfuse prompt (with local fallback).
- **Example**: Returns a concise paragraph about today's weather and near‑term outlook.

### Tool: `ai_transcript_process`
```text
POST /api/ai/ai-transcript
Content-Type: application/json
{
  "history": [
    {"role":"user","content":"What's the weather in Berlin?"},
    {"role":"assistant","content":"It's 12°C and cloudy."}
  ]
}
```
- **Purpose**: Multi‑turn chat that may include weather data injection.

---

## 4. Orchestrator Routing Logic (lightweight)

The orchestrator does **not** need to understand weather semantics; it only needs to classify the user prompt into one of the buckets below and forward the matching tool call.

| Prompt Classification | Target Tool | Required Parameters |
|----------------------|-------------|---------------------|
| `current weather in <city>` | `get_weather_current` | `city` |
| `forecast for <city>` | `get_weather_forecast` | `city` |
| `historical weather for <city>` | `get_weather_historical` | `city` |
| `summarize weather for <city>` or `weather insights for <city>` | `ai_generate_summary` | `city` (placed in `variables`) |
| `chat about weather with history` | `ai_transcript_process` | `history` array |

**Classification heuristics** (very simple, rule‑based):
- Contains keywords `current`, `now`, `today` → `get_weather_current`
- Contains `forecast`, `next 7`, `weekly` → `get_weather_forecast`
- Contains `historical`, `past`, `last week` → `get_weather_historical`
- Contains `summary`, `insights`, `tell me about` + city name → `ai_generate_summary`
- Contains conversational history (`user: ... assistant: ...`) → `ai_transcript_process`

---

## 5. Implementation Notes

1. **All weather endpoints are read‑only** and rely on the free Open-Meteo API (no API key needed). The only secret‑handling in the repo is the Langfuse keys for AI generation — those are already in `.env` and used by the existing `/api/ai/ai-generate` route.

2. **Geocaching is internal**: the `/lib/getCoordinates` helper queries Open-Meteo's own geocoder (`https://geocoding-api.open-meteo.com/v1/search`). No external credentials are required.

3. **AI generation** (`/api/ai/ai-generate`) already has a local fallback prompt (added in this session) so it works even if Langfuse credentials are missing or the remote prompt is unavailable.

4. **MCP tool signatures** should map 1:1 to the endpoints above. The orchestrator can be as simple as a switch‑statement on the classified intent.

5. **No chatbot‑specific code** is needed for this plan. The orchestrator can be a standalone function or CLI script that reads a prompt and calls the appropriate `fetch`/`curl` URL.

---

## 6. Tool Call Summary Table

| Tool Name | HTTP Method | Path | Key Params | Returns |
|-----------|-------------|------|------------|---------|
| `get_weather_current` | GET | `/api/weather/current` | `name` (city) | Current weather + hourly forecast |
| `get_weather_forecast` | GET | `/api/weather/forecast` | `name` (city) | 7‑day daily forecast |
| `get_weather_historical` | GET | `/api/weather/historical` | `name` (city) | Last 7‑day historical |
| `ai_generate_summary` | POST | `/api/ai/ai-generate` | `systemPrompt`, `variables.city`, `temperature?`, `maxTokens?` | AI‑generated text summary |
| `ai_transcript_process` | POST | `/api/ai/ai-transcript` | `history` array | AI response (may include weather context) |

---

## 7. Next Steps (if/when wiring to a chatbot)

- The orchestrator function can be exposed as an MCP tool itself (`route_weather_prompt`) that receives a free‑form user message, classifies it using the heuristics above, and delegates to one of the five tools listed.
- Prompt‑template variables (`variables.city`, `variables.wordLimit`) are already typed in the `AIRequestParams` interface; no changes needed.
- Langfuse prompt retrieval is already resilient; no further changes required.

---
*Plan generated on `2026‑12‑31` for the Weather app only. All endpoints are operational and type‑checked.*