# Chat History Management Plan

## Model Context Limits

| Model | Context Window | Max Output Tokens |
|-------|---------------|-------------------|
| `nvidia/nemotron-3.5-lightning-30b-a3b` | **16,384 tokens** | 4,096 tokens |

**Current Configuration:**
- `maxTokens`: 1,024 (output)
- `temperature`: 0.3
- System prompt + history + user message must fit within ~15K tokens

---

## Problem Statement

As chat history grows, we risk:
1. **Context overflow** - Exceeding 16K token limit
2. **Latency increase** - More tokens = slower inference
3. **Cost increase** - More input tokens = higher API costs
4. **Quality degradation** - Irrelevant history dilutes attention

---

## Proposed Solution: Hierarchical Chat Compression

### Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                    CHAT SESSION                             │
├─────────────────────────────────────────────────────────────┤
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────┐  │
│  │  COMPRESSED     │  │  RECENT         │  │  DATA       │  │
│  │  HISTORY (80%)  │  │  MESSAGES (20%) │  │  STORE      │  │
│  │                 │  │                 │  │             │  │
│  │ • Summaries     │  │ • Last 6-8      │  │ • Large     │  │
│  │ • Key facts     │  │   exchanges     │  │   objects   │  │
│  │ • Decisions     │  │ • Full fidelity │  │ • References│  │
│  └─────────────────┘  └─────────────────┘  └─────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

### Compression Strategy

| Layer | Content | Token Budget | Retention |
|-------|---------|--------------|-----------|
| **Recent** | Last 6-8 message pairs (full) | ~3,000 tokens | Session |
| **Summarized** | 1-line summaries of older exchanges | ~2,000 tokens | Session |
| **Data Store** | Large objects (forms, weather data, etc.) | External | Session |
| **System** | System prompt + instructions | ~1,000 tokens | Always |

**Total: ~6,000 tokens** (well within 16K limit)

---

## Implementation Plan

### Phase 1: Core Types & Storage

**File: `src/types/chat-history.ts`**
```typescript
interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  tokens?: number;
  metadata?: MessageMetadata;
}

interface MessageMetadata {
  hasFormData?: boolean;
  hasWeatherData?: boolean;
  hasLargeObject?: boolean;
  dataRefs?: string[]; // References to data store
}

interface CompressedExchange {
  id: string;
  userSummary: string;      // 1-line summary of user query
  assistantSummary: string; // 1-line summary of AI response
  keyFacts: string[];       // Extracted facts/decisions
  timestamp: number;
  originalTokenCount: number;
  dataRefs: string[];       // References to data store
}

interface DataStoreEntry {
  id: string;
  type: 'form' | 'weather' | 'movie' | 'json' | 'other';
  data: any;
  createdAt: number;
  expiresAt: number; // Session end
}

interface ChatSession {
  id: string;
  recentMessages: ChatMessage[];      // Last 6-8 exchanges (full)
  compressedHistory: CompressedExchange[]; // Older exchanges (summarized)
  dataStore: Map<string, DataStoreEntry>;  // Large objects by reference
  totalTokens: number;
  createdAt: number;
  updatedAt: number;
}
```

### Phase 2: Token Counting Utility

**File: `src/lib/token-counter.ts`**
```typescript
// Approximate token counting (1 token ≈ 4 chars for English)
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function countMessageTokens(message: ChatMessage): number {
  return estimateTokens(message.content) + 10; // +10 for role overhead
}

export function countSessionTokens(session: ChatSession): number {
  const recent = session.recentMessages.reduce((sum, m) => sum + (m.tokens || countMessageTokens(m)), 0);
  const compressed = session.compressedHistory.reduce((sum, c) => sum + estimateTokens(c.userSummary) + estimateTokens(c.assistantSummary) + 50, 0);
  return recent + compressed + 1000; // +1000 for system prompt
}
```

### Phase 3: Summarization Service

**File: `src/services/chat-history/summarization.service.ts`**
```typescript
interface SummarizationResult {
  userSummary: string;
  assistantSummary: string;
  keyFacts: string[];
  dataRefs: string[];
}

/**
 * Summarize a single exchange (user + assistant pair)
 * Uses a lightweight model call or heuristic extraction
 */
export async function summarizeExchange(
  userMsg: ChatMessage,
  assistantMsg: ChatMessage,
  dataStore: Map<string, DataStoreEntry>
): Promise<SummarizationResult> {
  // Extract large objects to data store
  const dataRefs = extractLargeObjects(userMsg, assistantMsg, dataStore);
  
  // Generate 1-line summaries
  const userSummary = generateSummary(userMsg.content, 'query');
  const assistantSummary = generateSummary(assistantMsg.content, 'response');
  
  // Extract key facts
  const keyFacts = extractKeyFacts(userMsg.content, assistantMsg.content);
  
  return { userSummary, assistantSummary, keyFacts, dataRefs };
}

function generateSummary(text: string, type: 'query' | 'response'): string {
  // Heuristic: first sentence + key entities
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 10);
  const firstSentence = sentences[0]?.trim() || text.substring(0, 100);
  
  // Extract entities (emails, names, form IDs, etc.)
  const entities = extractEntities(text);
  
  return `${type === 'query' ? 'User asked' : 'AI responded'}: ${firstSentence}${entities.length ? ` [${entities.join(', ')}]` : ''}`;
}

function extractKeyFacts(userText: string, assistantText: string): string[] {
  const facts: string[] = [];
  
  // Form submissions
  if (/submit|submitted|filled/.test(assistantText)) {
    facts.push('Form submitted');
  }
  
  // Weather queries
  if (/weather|temperature|forecast/.test(userText)) {
    const city = extractCity(userText);
    if (city) facts.push(`Weather checked for ${city}`);
  }
  
  // Decisions/confirmations
  if (/confirm|confirmed|yes|approved/.test(assistantText)) {
    facts.push('User confirmed action');
  }
  
  return facts;
}

function extractLargeObjects(userMsg: ChatMessage, assistantMsg: ChatMessage, dataStore: Map<string, DataStoreEntry>): string[] {
  const refs: string[] = [];
  const combined = userMsg.content + assistantMsg.content;
  
  // Detect form data
  if (combined.includes('form') && (combined.includes('{') || combined.includes('['))) {
    const id = `data_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    dataStore.set(id, {
      id,
      type: 'form',
      data: extractFormData(combined),
      createdAt: Date.now(),
      expiresAt: Date.now() + 24 * 60 * 60 * 1000 // 24hr
    });
    refs.push(id);
  }
  
  // Detect weather data
  if (/temperature|humidity|forecast|weather/.test(combined)) {
    const id = `data_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    dataStore.set(id, {
      id,
      type: 'weather',
      data: extractWeatherData(combined),
      createdAt: Date.now(),
      expiresAt: Date.now() + 24 * 60 * 60 * 1000
    });
    refs.push(id);
  }
  
  return refs;
}
```

### Phase 4: Chat History Manager

**File: `src/services/chat-history/chat-history.manager.ts`**
```typescript
const MAX_RECENT_EXCHANGES = 6; // Keep last 6 pairs full fidelity
const MAX_COMPRESSED_TOKENS = 2000; // Token budget for summaries
const MAX_SESSION_TOKENS = 12000; // Safety margin below 16K

export class ChatHistoryManager {
  private session: ChatSession;
  
  constructor(sessionId?: string) {
    this.session = this.loadSession(sessionId) || this.createSession();
  }
  
  /**
   * Add a new message pair to history
   */
  async addExchange(userMsg: string, assistantMsg: string): Promise<void> {
    const userMessage: ChatMessage = {
      id: `msg_${Date.now()}_u`,
      role: 'user',
      content: userMsg,
      timestamp: Date.now(),
      tokens: estimateTokens(userMsg)
    };
    
    const assistantMessage: ChatMessage = {
      id: `msg_${Date.now()}_a`,
      role: 'assistant',
      content: assistantMsg,
      timestamp: Date.now(),
      tokens: estimateTokens(assistantMsg)
    };
    
    // Add to recent
    this.session.recentMessages.push(userMessage, assistantMessage);
    this.session.updatedAt = Date.now();
    
    // Check if compression needed
    await this.maybeCompress();
  }
  
  /**
   * Compress old exchanges when recent buffer exceeds limit
   */
  private async maybeCompress(): Promise<void> {
    const exchangeCount = this.session.recentMessages.length / 2;
    
    if (exchangeCount <= MAX_RECENT_EXCHANGES) return;
    
    // Calculate how many to compress
    const toCompress = exchangeCount - MAX_RECENT_EXCHANGES;
    const messagesToCompress = this.session.recentMessages.splice(0, toCompress * 2);
    
    // Group into pairs and summarize
    for (let i = 0; i < messagesToCompress.length; i += 2) {
      const userMsg = messagesToCompress[i];
      const assistantMsg = messagesToCompress[i + 1];
      
      if (userMsg && assistantMsg) {
        const summary = await summarizeExchange(userMsg, assistantMsg, this.session.dataStore);
        
        this.session.compressedHistory.push({
          id: `comp_${Date.now()}_${i}`,
          userSummary: summary.userSummary,
          assistantSummary: summary.assistantSummary,
          keyFacts: summary.keyFacts,
          timestamp: userMsg.timestamp,
          originalTokenCount: (userMsg.tokens || 0) + (assistantMsg.tokens || 0),
          dataRefs: summary.dataRefs
        });
      }
    }
    
    // Enforce compressed token budget
    this.enforceCompressedBudget();
  }
  
  /**
   * Build messages array for AI call
   */
  buildMessagesForAI(systemPrompt: string): OpenAI.Chat.Completions.ChatCompletionMessageParam[] {
    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      { role: 'system', content: systemPrompt }
    ];
    
    // Add compressed history as context
    if (this.session.compressedHistory.length > 0) {
      const context = this.session.compressedHistory
        .map(c => `${c.userSummary}\n${c.assistantSummary}`)
        .join('\n\n');
      
      messages.push({
        role: 'system',
        content: `Previous conversation context (summarized):\n${context}`
      });
    }
    
    // Add recent messages (full fidelity)
    for (const msg of this.session.recentMessages) {
      messages.push({
        role: msg.role,
        content: msg.content
      });
    }
    
    return messages;
  }
  
  /**
   * Retrieve full data by reference
   */
  getDataRef(ref: string): any {
    return this.session.dataStore.get(ref)?.data;
  }
  
  /**
   * Get session stats
   */
  getStats() {
    return {
      recentExchanges: this.session.recentMessages.length / 2,
      compressedExchanges: this.session.compressedHistory.length,
      dataStoreSize: this.session.dataStore.size,
      estimatedTokens: countSessionTokens(this.session)
    };
  }
  
  private enforceCompressedBudget(): void {
    let totalTokens = this.session.compressedHistory.reduce(
      (sum, c) => sum + estimateTokens(c.userSummary) + estimateTokens(c.assistantSummary) + 50, 0
    );
    
    while (totalTokens > MAX_COMPRESSED_TOKENS && this.session.compressedHistory.length > 0) {
      const removed = this.session.compressedHistory.shift();
      if (removed) {
        totalTokens -= estimateTokens(removed.userSummary) + estimateTokens(removed.assistantSummary) + 50;
        // Clean up data refs
        for (const ref of removed.dataRefs) {
          this.session.dataStore.delete(ref);
        }
      }
    }
  }
  
  private createSession(): ChatSession {
    return {
      id: `session_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      recentMessages: [],
      compressedHistory: [],
      dataStore: new Map(),
      totalTokens: 0,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
  }
  
  private loadSession(sessionId?: string): ChatSession | null {
    // In production: load from Redis/session store
    // For now: return null (new session)
    return null;
  }
}
```

### Phase 5: Integration with AI Transcript Route

**File: `src/app/api/ai/ai-transcript/route.ts` (modifications)**
```typescript
import { ChatHistoryManager } from '@/services/chat-history/chat-history.manager';

// In POST handler:
const historyManager = new ChatHistoryManager(sessionId);

// Build messages with managed history
const fullMessages = historyManager.buildMessagesForAI(compiledAssistantPrompt);

// After getting AI response:
await historyManager.addExchange(latestUserMessage.content, result.text);
```

### Phase 6: Frontend Session Management

**File: `src/hooks/useChatHistory.ts`**
```typescript
export function useChatHistory() {
  const [sessionId] = useState(() => `session_${Date.now()}`);
  const [stats, setStats] = useState<ChatStats>({...});
  
  // Expose stats for UI indicator
  return { sessionId, stats };
}
```

---

## Data Flow Diagram

```
USER MESSAGE
     │
     ▼
┌──────────────────────────────────────┐
│  ChatHistoryManager.addExchange()    │
│  1. Add to recentMessages            │
│  2. Check if compression needed      │
│  3. If yes: summarize old pairs      │
│  4. Extract large objects → dataStore│
└──────────────────────────────────────┘
     │
     ▼
┌──────────────────────────────────────┐
│  buildMessagesForAI()                │
│  1. System prompt                    │
│  2. Compressed history (summaries)   │
│  3. Recent messages (full)           │
└──────────────────────────────────────┘
     │
     ▼
┌──────────────────────────────────────┐
│  AI CALL (within 16K tokens)         │
└──────────────────────────────────────┘
     │
     ▼
┌──────────────────────────────────────┐
│  AI RESPONSE                         │
│  1. Add to history                   │
│  2. Return to user                   │
└──────────────────────────────────────┘
```

---

## Token Budget Breakdown

| Component | Est. Tokens | Notes |
|-----------|-------------|-------|
| System prompt | ~800 | Fixed |
| Compressed history (20 exchanges) | ~2,000 | 100 tokens/exchange |
| Recent messages (6 exchanges) | ~3,000 | 500 tokens/exchange |
| User message | ~500 | Variable |
| **Total Input** | **~6,300** | **39% of 16K** |
| Max output | 1,024 | Configured |
| **Headroom** | **~8,676** | **54% buffer** |

---

## Edge Cases Handled

| Scenario | Handling |
|----------|----------|
| Very long single message | Truncate recent message, keep summary |
| Many data objects | Store in dataStore, reference in summary |
| Session restore | Load from session store, rebuild |
| Compressed budget exceeded | Drop oldest summaries, clean data refs |
| Form submission context | Preserve form ID in keyFacts |
| Weather context | Store full data, reference in summary |

---

## Implementation Priority

1. **Types & Token Counter** (30 min)
2. **Summarization Service** (1 hr) - Heuristic first, LLM later
3. **ChatHistoryManager** (1 hr)
4. **Route Integration** (30 min)
5. **Frontend Stats UI** (30 min)
6. **Testing & Tuning** (1 hr)

**Total: ~4.5 hours**

---

## Future Enhancements

1. **LLM-based summarization** - Use a cheap model for better summaries
2. **Semantic compression** - Merge related exchanges
3. **Persistent sessions** - Redis/DB storage across logins
4. **Selective recall** - Fetch full exchange when referenced
5. **Topic segmentation** - Separate contexts per topic