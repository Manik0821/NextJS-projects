# AI-Assisted Form Filling UX Design

## Overview
This document defines the conversational UX for AI-assisted form submission. The AI acts as a **form-filling assistant** that guides users through completion, handles partial/bulk inputs, and ensures data quality before submission.

---

## Core Principles

| Principle | Description |
|-----------|-------------|
| **Conversational First** | Natural dialogue, not rigid Q&A |
| **Graceful Degradation** | Handle partial, bulk, or vague inputs |
| **User Control** | Preview + confirmation before submit |
| **Smart Defaults** | Sensible fallbacks, never silent failures |
| **Transparency** | Show what AI infers vs. what user provided |
| **Ephemeral** | No persistence beyond chat session |
| **Anonymous** | No auth, no user accounts |
| **On-Demand Personas** | Generated per-request, no templates |

---

## Scenario Matrix

| Scenario | User Input | AI Behavior |
|----------|------------|-------------|
| **Complete** | Answers all questions individually | Preview → Confirm → Submit |
| **Partial** | Answers 2 of 3 questions | Ask once for missing; if required → ask once more, then infer |
| **Bulk Statement** | "I'm John, john@email.com, very satisfied" | Parse → Map to questions → Preview → Confirm |
| **Auto-fill Request** | "Fill it out for me" | Ask for persona/context → Generate → Preview → Confirm |
| **Skip Optional** | "Skip the optional ones" | Fill required only → Preview → Confirm |
| **Correction** | "Actually change my name to Jane" | Update in-memory → Preview → Confirm |

---

## Detailed Flows

### Flow 1: Partial Answers (Required Questions)

```
User: "My name is John"
AI:  Got it! I have your name. Two questions remain:
     1. Email (required) - What's your email?
     2. Satisfaction (optional) - How satisfied are you?

User: "john@example.com"
AI:  Thanks! One optional question left: "How satisfied are you?"
     You can skip it, or I'll infer from our chat if you'd like.

User: "Skip it"
AI:  Preview:
     • Name: John
     • Email: john@example.com
     • Satisfaction: [skipped - optional]
     Submit?
```

### Flow 2: Partial Answers (Required, User Refuses)

```
User: "My name is John"
AI:  Got it! Email (required) and Satisfaction (optional) remain.

User: "I don't want to give email"
AI:  I understand. Since email is required, I'll need something to proceed.
     Would you like me to use a placeholder (e.g., user@example.com)?
     Or would you prefer to provide a real one?

User: "Use placeholder"
AI:  Preview:
     • Name: John
     • Email: user@example.com (placeholder)
     • Satisfaction: [skipped]
     Submit?
```

### Flow 3: Bulk Statement Parsing

```
User: "I'm Jane Doe, jane@company.com, very satisfied with the service"
AI:  Parsed your message! Here's what I extracted:
     • Name: Jane Doe
     • Email: jane@company.com
     • Satisfaction: Very Satisfied
     
     Is this correct? Any adjustments?

User: "Change satisfaction to Neutral"
AI:  Updated. Preview:
     • Name: Jane Doe
     • Email: jane@company.com
     • Satisfaction: Neutral
     Submit?
```

**Parsing Strategy:**
1. Extract entities (names, emails, options from question choices)
2. Map to questions by semantic matching + position
3. Flag low-confidence mappings for user review
4. Show extracted data for confirmation

### Flow 4: Auto-fill with Persona

```
User: "Fill this out for me"
AI:  Happy to! To give realistic answers, tell me a bit about the persona:
     • Who is this? (e.g., "a busy developer", "a frustrated customer")
     • Any specific opinions? (e.g., "loves the product", "had billing issues")
     • Or should I use a generic "satisfied user" persona?

User: "A developer who loves the API but finds docs lacking"
AI:  Got it. Generating responses...
     
     Preview:
     • Name: Alex Chen
     • Email: alex.chen@dev.example
     • Satisfaction: Satisfied
     • Feedback: "API is great but documentation needs more examples"
     
     Adjust anything before I submit?
```

### Flow 5: Defaults for Missing Data

| Field Type | Default Strategy |
|------------|------------------|
| **Name** | "Anonymous User" or generated "User_<random>" |
| **Email** | `user_<timestamp>@example.com` (clearly placeholder) |
| **Password** | Never auto-fill real passwords. For demo: `TempPass123!` + warning |
| **Optional text** | Skip (leave empty) |
| **Optional choice** | Skip |
| **Required choice** | First option (with note: "auto-selected") |

---

## Additional Scenarios (Gap Analysis)

### 6. Multi-Step / Conditional Questions
```
Form: Q1: "Do you have a car?" (yes/no)
      Q2: "Car model?" (only if Q1=yes)

User: "Yes, Toyota Camry"
AI:  Parsed: Has car = Yes, Model = Toyota Camry
     Preview shows both → Confirm
```

### 7. File Upload Questions
```
AI:  "This question needs a file. You can:
     1. Upload now (drag/drop)
     2. Skip (if optional)
     3. I'll note 'file pending' and you can add later"
```

### 8. Matrix / Grid Questions
```
Q: "Rate each: Speed, Reliability, Support" (1-5 each)

User: "Speed 5, Reliability 4, Support 3"
AI:  Parsed all three → Preview as grouped → Confirm
```

### 9. Date/Time Questions
```
User: "Next Tuesday"
AI:  Resolved to 2027-01-05 → Preview with formatted date → Confirm
```

### 10. Validation Errors (Post-Preview)
```
AI:  Preview ready...
User: "Submit"
AI:  [Submits] → Server returns "Email already used (one_per_email)"
AI:  "This email already submitted. Options:
     1. Use different email
     2. Update existing response
     3. Cancel"
```

### 11. Session Persistence (Not Required)
```
No persistence beyond chat session. If user closes chat, progress is lost.
This is by design for anonymous, ephemeral capability demo.
```

### 12. Multi-Language Support
```
User answers in Spanish → AI detects → Translates to form language → Preview in both
```

### 13. Accessibility - Screen Reader Friendly Preview
```
Preview format:
"Question 1: Name. Your answer: John.
 Question 2: Email. Your answer: john@example.com.
 Question 3: Satisfaction. Your answer: Very Satisfied.
 Press Enter to submit, or say 'change' to edit."
```

### 14. Bulk Submission (Multiple Personas)
```
User: "Submit 3 responses: a happy user, a neutral user, an unhappy user"
AI:  Generates 3 distinct personas → Shows all 3 previews → Batch confirm
```

### 15. Edit After Submit
```
User: "I submitted but want to change my rating"
AI:  Checks if form allows edits (settings) → If yes, fetches response → Edit flow
```

---

## State Machine

```
┌─────────────┐
│   IDLE      │ ← Form selected, no answers yet
└──────┬──────┘
       │ User starts
       ▼
┌─────────────┐     Partial/Bulk/Auto-fill
│  COLLECTING │ ◄──────────────────────────┐
└──────┬──────┘                            │
       │ All required answered             │
       ▼                                   │
┌─────────────┐     User says "skip"       │
│  PREVIEW    │ ───────────────────────────┘
└──────┬──────┘
       │ User confirms
       ▼
┌─────────────┐     Validation error
│  SUBMITTING │ ──────────────────┐
└──────┬──────┘                   │
       │ Success                  │
       ▼                          │
┌─────────────┐                   │
│  COMPLETE   │                   │
└─────────────┘                   │
       ▲                          │
       │ User corrects            │
       └──────────────────────────┘
```

---

## Data Structures

### In-Memory Form Session (Chat-Scope Only)
```typescript
interface FormFillingSession {
  formId: string;
  formSchema: FormSchema;           // From form_schema_get
  answers: Map<string, AnswerState>; // questionId → state
  persona?: PersonaContext;         // Generated on-demand, not stored
  step: 'collecting' | 'preview' | 'submitting' | 'complete';
  // No createdAt/updatedAt - purely in-memory for current chat
}

interface AnswerState {
  questionId: string;
  value: string | string[] | null;
  source: 'user' | 'inferred' | 'default' | 'skipped';
  confidence: number; // 0-1 for inferred
  confirmed: boolean;
}

interface PersonaContext {
  description: string; // "developer who loves API but finds docs lacking"
  traits: string[];    // ["technical", "positive", "detail-oriented"]
  generatedAt: Date;
}
```

### Preview Payload
```typescript
interface PreviewData {
  formTitle: string;
  items: PreviewItem[];
  warnings: string[]; // "Email is placeholder", "Satisfaction skipped (optional)"
  canSubmit: boolean;
}

interface PreviewItem {
  questionId: string;
  title: string;
  type: QuestionType;
  required: boolean;
  answer: string | string[] | null;
  displayValue: string; // Formatted for display
  source: AnswerState['source'];
  confidence?: number;
}
```

---

## AI Prompt Templates

### System Prompt (Form Filling Assistant)
```
You are a Form Filling Assistant. Help users complete forms conversationally.

RULES:
1. NEVER submit without explicit confirmation (show preview first)
2. For required questions: ask at most twice, then infer with clear notice
3. For optional questions: offer to skip, infer only if user says "go ahead"
4. Parse bulk statements into individual answers; show mapping for confirmation
5. If user says "fill for me": ask for persona first
6. Use defaults only as last resort; label clearly as placeholders
7. Maintain session state; resume if user returns
8. Handle validation errors gracefully with options

TONE: Helpful, polite, transparent about what's inferred vs. provided
```

### Parsing Prompt (Bulk Statement → Answers)
```
Given form questions and a user statement, extract answers.

Questions:
{{questions_json}}

User statement: "{{statement}}"

Return JSON:
{
  "answers": [
    {"questionId": "q1", "value": "extracted", "confidence": 0.9, "reasoning": "..."}
  ],
  "unmapped": ["parts of statement not mapped"],
  "missingRequired": ["questionId"]
}
```

### Persona Generation Prompt
```
Generate realistic form responses for this persona:
Persona: {{persona_description}}
Form: {{form_schema_json}}

Return JSON matching responseSchema with realistic, varied answers.
Mark each with source: "generated"
```

---

## API Integration Points

| Action | MCP Tool / Endpoint |
|--------|---------------------|
| Get form schema | `form_schema_get` / `GET /api/public/forms/[id]/schema` |
| Validate answers | `form_response_validate` / `POST /api/public/forms/[id]/responses/validate` |
| Submit single | `form_response_submit` / `POST /api/public/forms/[id]/responses` |
| Submit batch | `form_response_submit_batch` / `POST /api/public/forms/[id]/responses/batch` |
| Get existing response (for edit) | `form_responses` (owner only) |

---

## Edge Cases & Decisions

| Edge Case | Decision |
|-----------|----------|
| User gives contradictory answers | Flag in preview: "You said X earlier, now Y. Use Y?" |
| Form has 20+ questions | Group by section; progressive disclosure |
| User changes mind mid-flow | Update in-memory state; re-preview |
| Network fails on submit | Retry with exponential backoff; preserve state |
| Form unpublished mid-session | Notify user; save draft locally |
| Multiple users same session | Not supported (session tied to chat) |
| AI hallucinates answer | Confidence scoring; low confidence → ask user |

---

## Implementation Phases (Simplified for Capability Demo)

### Phase 1: Core Conversational Flow
- In-memory state (React state, no persistence)
- Partial answer handling (required/optional)
- Preview + confirmation
- Single submit via MCP `form_response_submit`

### Phase 2: Smart Parsing
- Bulk statement → answer mapping
- Entity extraction (names, emails, dates, options)
- Confidence scoring

### Phase 3: Persona & Auto-fill (On-Demand)
- Persona collection via chat
- Generated responses (no templates)
- Default strategies for missing required fields

### Phase 4: Nice-to-Have (Optional)
- Conditional questions
- File uploads
- Multi-language
- Batch submission (MCP `form_response_submit_batch`)

---

## Success Metrics

| Metric | Target |
|--------|--------|
| Completion rate (started → submitted) | >80% |
| Avg turns to complete (5-q form) | <6 |
| User corrections per form | <1.5 |
| Auto-fill acceptance rate | >60% |
| Validation errors on submit | <5% |

---

## Open Questions (Resolved for Capability Demo)

1. **Storage**: ❌ None - in-memory React state only
2. **Auth**: ❌ Anonymous only
3. **Rate limits**: ✅ Per-chat (inherent to session)
4. **Analytics**: ❌ Not needed for demo
5. **Templates**: ❌ No pre-built personas - generated on-demand