/**
 * Chat History Manager
 * 
 * Manages hierarchical chat history with compression, data references,
 * and token budgeting. All state is session-scoped (ephemeral).
 */

import {
  ChatMessage,
  CompressedExchange,
  DataStoreEntry,
  ChatSession,
  ChatSessionStats,
  ChatHistoryConfig,
  DEFAULT_CHAT_HISTORY_CONFIG,
  AIMessage,
} from "@/types/chat-history";
import {
  estimateTokens,
  countSessionTokens,
  calculateTokenBudgetUsage,
} from "@/lib/token-counter";
import { summarizeExchange } from "./summarization.service";

/**
 * Manages chat history for a single session
 */
export class ChatHistoryManager {
  private session: ChatSession;
  private config: ChatHistoryConfig;
  
  constructor(config?: Partial<ChatHistoryConfig>, existingSession?: ChatSession) {
    this.config = { ...DEFAULT_CHAT_HISTORY_CONFIG, ...config };
    
    if (existingSession) {
      this.session = existingSession;
    } else {
      this.session = this.createSession();
    }
  }
  
  /**
   * Get the current session
   */
  getSession(): ChatSession {
    return this.session;
  }
  
  /**
   * Get session statistics
   */
  getStats(): ChatSessionStats {
    return {
      recentExchanges: this.session.recentMessages.length / 2,
      compressedExchanges: this.session.compressedHistory.length,
      dataStoreSize: this.session.dataStore.size,
      estimatedTokens: countSessionTokens(this.session),
      tokenBudgetUsed: calculateTokenBudgetUsage(this.session, this.config.maxSessionTokens),
    };
  }
  
  /**
   * Add a new user-assistant exchange to history
   */
  async addExchange(userContent: string, assistantContent: string): Promise<void> {
    const timestamp = Date.now();
    
    const userMessage: ChatMessage = {
      id: `msg_${timestamp}_u`,
      role: 'user',
      content: userContent,
      timestamp,
      tokens: estimateTokens(userContent),
    };
    
    const assistantMessage: ChatMessage = {
      id: `msg_${timestamp}_a`,
      role: 'assistant',
      content: assistantContent,
      timestamp,
      tokens: estimateTokens(assistantContent),
    };
    
    // Add to recent messages
    this.session.recentMessages.push(userMessage, assistantMessage);
    this.session.updatedAt = timestamp;
    
    // Check if compression is needed
    await this.maybeCompress();
  }
  
  /**
   * Build messages array for AI call with hierarchical context
   */
  buildMessagesForAI(systemPrompt: string, currentUserMessage?: string): AIMessage[] {
    const messages: AIMessage[] = [
      { role: 'system', content: systemPrompt },
    ];
    
    // Add compressed history as context (if any)
    if (this.session.compressedHistory.length > 0) {
      const contextLines = this.session.compressedHistory.map(
        (exchange) => `${exchange.userSummary}\n${exchange.assistantSummary}`
      );
      
      const context = contextLines.join('\n\n');
      
      messages.push({
        role: 'system',
        content: `Previous conversation context (summarized):\n${context}`,
      });
    }
    
    // Add recent messages (full fidelity)
    for (const msg of this.session.recentMessages) {
      messages.push({
        role: msg.role,
        content: msg.content,
      });
    }

    if (currentUserMessage !== undefined) {
      messages.push({
        role: "user",
        content: currentUserMessage,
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
   * Get all data references for a compressed exchange
   */
  getDataRefsForExchange(exchangeId: string): any[] {
    const exchange = this.session.compressedHistory.find(e => e.id === exchangeId);
    if (!exchange) return [];
    
    return exchange.dataRefs.map(ref => this.session.dataStore.get(ref)?.data).filter(Boolean);
  }
  
  /**
   * Clear all history (for session end)
   */
  clear(): void {
    this.session = this.createSession();
  }
  
  /**
   * Serialize session for storage (if needed)
   */
  serialize(): string {
    // Convert Map to object for serialization
    const dataStoreObj: Record<string, DataStoreEntry> = {};
    for (const [key, value] of this.session.dataStore) {
      dataStoreObj[key] = value;
    }
    
    return JSON.stringify({
      ...this.session,
      dataStore: dataStoreObj,
    });
  }
  
  /**
   * Deserialize session from storage
   */
  static deserialize(json: string, config?: Partial<ChatHistoryConfig>): ChatHistoryManager {
    const parsed = JSON.parse(json);
    
    // Convert dataStore object back to Map
    const dataStore = new Map<string, DataStoreEntry>();
    if (parsed.dataStore) {
      for (const [key, value] of Object.entries(parsed.dataStore)) {
        dataStore.set(key, value as DataStoreEntry);
      }
    }
    
    const session: ChatSession = {
      ...parsed,
      dataStore,
    };
    
    return new ChatHistoryManager(config, session);
  }
  
  /**
   * Check if session is expired
   */
  isExpired(): boolean {
    const now = Date.now();
    return now - this.session.updatedAt > this.config.sessionTimeoutMs;
  }
  
  /**
   * Get recent messages (for debugging/UI)
   */
  getRecentMessages(limit?: number): ChatMessage[] {
    const messages = [...this.session.recentMessages];
    return limit ? messages.slice(-limit) : messages;
  }
  
  /**
   * Get compressed history (for debugging/UI)
   */
  getCompressedHistory(): CompressedExchange[] {
    return [...this.session.compressedHistory];
  }
  
  // Private methods
  
  private createSession(): ChatSession {
    return {
      id: `session_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      recentMessages: [],
      compressedHistory: [],
      dataStore: new Map(),
      totalTokens: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  }
  
  private async maybeCompress(): Promise<void> {
    const exchangeCount = this.session.recentMessages.length / 2;
    
    if (exchangeCount <= this.config.maxRecentExchanges) {
      return;
    }
    
    // Calculate how many exchanges to compress
    const toCompress = exchangeCount - this.config.maxRecentExchanges;
    const messagesToCompress = this.session.recentMessages.splice(0, toCompress * 2);
    
    // Group into pairs and summarize
    for (let i = 0; i < messagesToCompress.length; i += 2) {
      const userMsg = messagesToCompress[i];
      const assistantMsg = messagesToCompress[i + 1];
      
      if (userMsg && assistantMsg && userMsg.role === 'user' && assistantMsg.role === 'assistant') {
        const summary = summarizeExchange(userMsg, assistantMsg, this.session.dataStore);
        
        this.session.compressedHistory.push({
          id: `comp_${Date.now()}_${i}`,
          userSummary: summary.userSummary,
          assistantSummary: summary.assistantSummary,
          keyFacts: summary.keyFacts,
          timestamp: userMsg.timestamp,
          originalTokenCount: (userMsg.tokens || 0) + (assistantMsg.tokens || 0),
          dataRefs: summary.dataRefs,
        });
      }
    }
    
    // Enforce compressed token budget
    this.enforceCompressedBudget();
  }
  
  private enforceCompressedBudget(): void {
    let totalTokens = this.session.compressedHistory.reduce(
      (sum, exchange) => sum + estimateTokens(exchange.userSummary) + estimateTokens(exchange.assistantSummary) + 
        exchange.keyFacts.reduce((s, f) => s + estimateTokens(f), 0) + 50,
      0
    );
    
    while (totalTokens > this.config.maxCompressedTokens && this.session.compressedHistory.length > 0) {
      const removed = this.session.compressedHistory.shift();
      if (removed) {
        totalTokens -= estimateTokens(removed.userSummary) + estimateTokens(removed.assistantSummary) + 
          removed.keyFacts.reduce((s, f) => s + estimateTokens(f), 0) + 50;
        
        // Clean up data refs
        for (const ref of removed.dataRefs) {
          this.session.dataStore.delete(ref);
        }
      }
    }
  }
}

/**
 * Factory function to create a new chat history manager
 */
export function createChatHistoryManager(config?: Partial<ChatHistoryConfig>): ChatHistoryManager {
  return new ChatHistoryManager(config);
}