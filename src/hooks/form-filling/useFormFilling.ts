/**
 * useFormFilling Hook
 * 
 * React hook for managing form filling state in the chat UI.
 * Ephemeral state - lost on unmount/refresh.
 */

import { useState, useCallback } from "react";
import { requestJson } from "@/lib/client-api";
import {
  FormFillingStep,
  PreviewData,
} from "@/types/form-filling";
import {
  createSession,
  initializeSession,
  processInput,
  FormFillingSession,
} from "@/services/form-filling/form-filling.service";

interface UseFormFillingReturn {
  // State
  session: FormFillingSession | null;
  step: FormFillingStep;
  preview: PreviewData | null;
  error: string | null;
  isLoading: boolean;
  
  // Actions
  startFilling: (formId: string) => Promise<void>;
  sendMessage: (message: string) => Promise<void>;
  submitForm: () => Promise<void>;
  cancelFilling: () => void;
  restartFilling: () => Promise<void>;
  
  // Computed
  canSubmit: boolean;
  progress: { answered: number; total: number; requiredAnswered: number; requiredTotal: number };
}

export function useFormFilling(): UseFormFillingReturn {
  const [session, setSession] = useState<FormFillingSession | null>(null);
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const step = session?.step ?? "idle";
  const error = session?.error ?? null;

  // Compute progress
  const progress = session?.formSchema
    ? {
        answered: Array.from(session.answers.values()).filter(
          (a: any) => a.value !== null && a.value !== ""
        ).length,
        total: session.formSchema.questions.length,
        requiredAnswered: session.formSchema.questions.filter((q: any) => {
          if (!q.required) return false;
          const state = session.answers.get(q.id);
          return state && state.value !== null && state.value !== "";
        }).length,
        requiredTotal: session.formSchema.questions.filter((q: any) => q.required).length,
      }
    : { answered: 0, total: 0, requiredAnswered: 0, requiredTotal: 0 };

  const canSubmit = preview?.canSubmit ?? false;

  /**
   * Start filling a form
   */
  const startFilling = useCallback(async (formId: string) => {
    setIsLoading(true);
    try {
      let newSession = createSession(formId);
      newSession = await initializeSession(newSession);
      setSession(newSession);
      setPreview(null);
    } catch (err) {
      console.error("Failed to start form filling:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Send a message (answer, command, etc.)
   */
  const sendMessage = useCallback(async (message: string): Promise<void> => {
    if (!session || isLoading) return;
    
    setIsLoading(true);
    try {
      const { session: newSession, action } = await processInput(session, message);
      setSession(newSession);

      // If preview action, build preview
      if (action === "preview" && newSession.formSchema) {
        const { buildPreview } = await import("@/services/form-filling/preview.service");
        const newPreview = buildPreview(
          newSession.formSchema.form.title,
          newSession.formSchema.questions,
          newSession.answers
        );
        setPreview(newPreview);
      }
    } catch (err) {
      console.error("Error processing input:", err);
    } finally {
      setIsLoading(false);
    }
  }, [session, isLoading]);

  /**
   * Submit the form via API
   */
  const submitForm = useCallback(async (): Promise<void> => {
    if (!session || !session.formSchema || isLoading) return;
    
    setIsLoading(true);
    try {
      // Fill missing with defaults
      const { fillMissingWithDefaults, buildSubmissionPayload } = await import("@/services/form-filling/form-filling.service");
      fillMissingWithDefaults(session);

      const payload = buildSubmissionPayload(session);
      
      // Submit via public API
      const result = await requestJson<{ success: boolean; responseId?: string }>(
        `/api/public/forms/${session.formId}/responses`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );

      if (result.success) {
        setSession((s: any) => s ? { ...s, step: "complete" } : s);
      } else {
        throw new Error("Submission failed");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Submission failed";
      setSession((s: any) => s ? { ...s, step: "error", error: message } : s);
    } finally {
      setIsLoading(false);
    }
  }, [session, isLoading]);

  /**
   * Cancel form filling
   */
  const cancelFilling = useCallback(() => {
    setSession(null);
    setPreview(null);
  }, []);

  /**
   * Restart form filling
   */
  const restartFilling = useCallback(async (): Promise<void> => {
    if (!session) return;
    
    setIsLoading(true);
    try {
      const formId = session.formId;
      let newSession = createSession(formId);
      newSession = await initializeSession(newSession);
      setSession(newSession);
      setPreview(null);
    } catch (err) {
      console.error("Failed to restart:", err);
    } finally {
      setIsLoading(false);
    }
  }, [session]);

  return {
    session,
    step,
    preview,
    error,
    isLoading,
    startFilling,
    sendMessage,
    submitForm,
    cancelFilling,
    restartFilling,
    canSubmit,
    progress,
  };
}