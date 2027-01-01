"use client";

/**
 * useChatHistory Hook
 * 
 * React hook for managing chat history in the frontend.
 * Provides session management and stats display.
 */

import { useState, useCallback, useEffect, useRef } from "react";
import { ChatHistoryManager } from "@/services/chat-history/chat-history.manager";
import { ChatSessionStats } from "@/types/chat-history";

interface UseChatHistoryReturn {
  // Session management
  sessionId: string;
  manager: ChatHistoryManager | null;
  
  // Stats
  stats: ChatSessionStats;
  
  // Actions
  initialize: () => void;
  addExchange: (userContent: string, assistantContent: string) => Promise<void>;
  buildMessagesForAI: (systemPrompt: string) => any[];
  getDataRef: (ref: string) => any;
  clear: () => void;
  
  // Serialization (for persistence if needed)
  serialize: () => string;
  deserialize: (json: string) => void;
}

export function useChatHistory(): UseChatHistoryReturn {
  const [sessionId] = useState(() => `session_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const [stats, setStats] = useState<ChatSessionStats>({
    recentExchanges: 0,
    compressedExchanges: 0,
    dataStoreSize: 0,
    estimatedTokens: 0,
    tokenBudgetUsed: 0,
  });
  const managerRef = useRef<ChatHistoryManager | null>(null);
  const initializedRef = useRef(false);
  
  // Initialize manager
  const initialize = useCallback(() => {
    if (initializedRef.current) return;
    
    managerRef.current = new ChatHistoryManager();
    initializedRef.current = true;
    
    // Update stats
    setStats(managerRef.current.getStats());
  }, []);
  
  // Add exchange and update stats
  const addExchange = useCallback(async (userContent: string, assistantContent: string) => {
    if (!managerRef.current) {
      initialize();
    }
    
    await managerRef.current!.addExchange(userContent, assistantContent);
    setStats(managerRef.current!.getStats());
  }, [initialize]);
  
  // Build messages for AI
  const buildMessagesForAI = useCallback((systemPrompt: string) => {
    if (!managerRef.current) {
      initialize();
    }
    return managerRef.current!.buildMessagesForAI(systemPrompt);
  }, [initialize]);
  
  // Get data reference
  const getDataRef = useCallback((ref: string) => {
    if (!managerRef.current) return null;
    return managerRef.current.getDataRef(ref);
  }, []);
  
  // Clear history
  const clear = useCallback(() => {
    if (managerRef.current) {
      managerRef.current.clear();
      setStats(managerRef.current.getStats());
    }
  }, []);
  
  // Serialize session
  const serialize = useCallback(() => {
    if (!managerRef.current) return '{}';
    return managerRef.current.serialize();
  }, []);
  
  // Deserialize session
  const deserialize = useCallback((json: string) => {
    managerRef.current = ChatHistoryManager.deserialize(json);
    setStats(managerRef.current.getStats());
  }, []);
  
  // Auto-initialize on mount
  useEffect(() => {
    initialize();
  }, [initialize]);
  
  // Periodic stats update (for UI indicator)
  useEffect(() => {
    const interval = setInterval(() => {
      if (managerRef.current) {
        setStats(managerRef.current.getStats());
      }
    }, 5000); // Update every 5 seconds
    
    return () => clearInterval(interval);
  }, []);
  
  return {
    sessionId,
    manager: managerRef.current,
    stats,
    initialize,
    addExchange,
    buildMessagesForAI,
    getDataRef,
    clear,
    serialize,
    deserialize,
  };
}

/**
 * Hook for displaying chat history stats in UI
 */
export function useChatHistoryStats() {
  const { stats } = useChatHistory();
  
  const getBudgetColor = () => {
    if (stats.tokenBudgetUsed >= 90) return 'text-red-600';
    if (stats.tokenBudgetUsed >= 70) return 'text-amber-600';
    return 'text-green-600';
  };
  
  const getBudgetLabel = () => {
    if (stats.tokenBudgetUsed >= 90) return 'Critical';
    if (stats.tokenBudgetUsed >= 70) return 'High';
    if (stats.tokenBudgetUsed >= 50) return 'Moderate';
    return 'Low';
  };
  
  return {
    stats,
    budgetColor: getBudgetColor(),
    budgetLabel: getBudgetLabel(),
  };
}