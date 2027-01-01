/**
 * Chat History Types
 * 
 * Type definitions for hierarchical chat history management.
 * Supports compression, data references, and token budgeting.
 */

import { OpenAI } from "openai";

/**
 * A single chat message in the conversation
 */
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  tokens?: number;
  metadata?: MessageMetadata;
}

/**
 * Metadata for a message
 */
export interface MessageMetadata {
  hasFormData?: boolean;
  hasWeatherData?: boolean;
  hasLargeObject?: boolean;
  dataRefs?: string[]; // References to data store
}

/**
 * A compressed exchange (user + assistant pair)
 */
export interface CompressedExchange {
  id: string;
  userSummary: string;      // 1-line summary of user query
  assistantSummary: string; // 1-line summary of AI response
  keyFacts: string[];       // Extracted facts/decisions
  timestamp: number;
  originalTokenCount: number;
  dataRefs: string[];       // References to data store
}

/**
 * Data store entry for large objects
 */
export interface DataStoreEntry {
  id: string;
  type: 'form' | 'weather' | 'movie' | 'json' | 'other';
  data: any;
  createdAt: number;
  expiresAt: number; // Session end
}

/**
 * Complete chat session state
 */
export interface ChatSession {
  id: string;
  recentMessages: ChatMessage[];      // Last 6-8 exchanges (full fidelity)
  compressedHistory: CompressedExchange[]; // Older exchanges (summarized)
  dataStore: Map<string, DataStoreEntry>;  // Large objects by reference
  totalTokens: number;
  createdAt: number;
  updatedAt: number;
}

/**
 * Session statistics for monitoring
 */
export interface ChatSessionStats {
  recentExchanges: number;
  compressedExchanges: number;
  dataStoreSize: number;
  estimatedTokens: number;
  tokenBudgetUsed: number; // Percentage of budget used
}

/**
 * Result of summarizing an exchange
 */
export interface SummarizationResult {
  userSummary: string;
  assistantSummary: string;
  keyFacts: string[];
  dataRefs: string[];
}

/**
 * Configuration for chat history management
 */
export interface ChatHistoryConfig {
  maxRecentExchanges: number;      // Default: 6
  maxCompressedTokens: number;     // Default: 2000
  maxSessionTokens: number;        // Default: 12000
  sessionTimeoutMs: number;        // Default: 24 hours
}

/**
 * Default configuration
 */
export const DEFAULT_CHAT_HISTORY_CONFIG: ChatHistoryConfig = {
  maxRecentExchanges: 6,
  maxCompressedTokens: 2000,
  maxSessionTokens: 12000,
  sessionTimeoutMs: 24 * 60 * 60 * 1000, // 24 hours
};

/**
 * Type for messages sent to AI (extends OpenAI type)
 */
export type AIMessage = OpenAI.Chat.Completions.ChatCompletionMessageParam;