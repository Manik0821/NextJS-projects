/**
 * Token Counter Utility
 * 
 * Provides approximate token counting for chat history management.
 * Uses character-based estimation (1 token ≈ 4 characters for English).
 */

import { ChatMessage, CompressedExchange, ChatSession } from "@/types/chat-history";

/**
 * Rough token estimation: 1 token ≈ 4 characters for English text
 * This is a conservative estimate that works well for budgeting
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

/**
 * Count tokens for a single message
 */
export function countMessageTokens(message: ChatMessage): number {
  if (message.tokens !== undefined) {
    return message.tokens;
  }
  return estimateTokens(message.content) + 10; // +10 for role overhead
}

/**
 * Count tokens for a compressed exchange
 */
export function countCompressedExchangeTokens(exchange: CompressedExchange): number {
  return (
    estimateTokens(exchange.userSummary) +
    estimateTokens(exchange.assistantSummary) +
    exchange.keyFacts.reduce((sum, fact) => sum + estimateTokens(fact), 0) +
    50 // overhead for structure
  );
}

/**
 * Count total tokens for a chat session
 */
export function countSessionTokens(session: ChatSession): number {
  const recentTokens = session.recentMessages.reduce(
    (sum, msg) => sum + countMessageTokens(msg),
    0
  );
  
  const compressedTokens = session.compressedHistory.reduce(
    (sum, exchange) => sum + countCompressedExchangeTokens(exchange),
    0
  );
  
  // System prompt overhead (~800-1000 tokens)
  const systemOverhead = 1000;
  
  return recentTokens + compressedTokens + systemOverhead;
}

/**
 * Calculate token budget usage percentage
 */
export function calculateTokenBudgetUsage(
  session: ChatSession,
  maxTokens: number = 12000
): number {
  const used = countSessionTokens(session);
  return Math.min(100, Math.round((used / maxTokens) * 100));
}

/**
 * Check if session is within token budget
 */
export function isWithinBudget(
  session: ChatSession,
  maxTokens: number = 12000
): boolean {
  return countSessionTokens(session) <= maxTokens;
}

/**
 * Get token breakdown for debugging
 */
export function getTokenBreakdown(session: ChatSession): {
  recent: number;
  compressed: number;
  system: number;
  total: number;
} {
  const recent = session.recentMessages.reduce(
    (sum, msg) => sum + countMessageTokens(msg),
    0
  );
  
  const compressed = session.compressedHistory.reduce(
    (sum, exchange) => sum + countCompressedExchangeTokens(exchange),
    0
  );
  
  const system = 1000;
  
  return {
    recent,
    compressed,
    system,
    total: recent + compressed + system,
  };
}