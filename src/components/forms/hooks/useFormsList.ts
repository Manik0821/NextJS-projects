"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { requestJson } from "@/lib/client-api";
import { FormRecord } from "@/types/form";

export interface UseFormsListReturn {
  username: string;
  setUsername: (username: string) => void;
  forms: FormRecord[];
  loading: boolean;
  error: string;
  fetchForms: (value: string) => Promise<void>;
  loadForms: () => void;
  deleteForm: (formId: string) => Promise<void>;
  copyLink: (formId: string) => Promise<void>;
}

export function useFormsList(initialUsername: string): UseFormsListReturn {
  const [username, setUsername] = useState(() => initialUsername || "");
  const [forms, setForms] = useState<FormRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const hydratedRef = useRef(false);

  const fetchForms = useCallback(async (value: string) => {
    const normalized = value.trim();
    if (!normalized) return;

    setLoading(true);
    setError("");

    try {
      localStorage.setItem("form-studio-username", normalized);
      setForms(
        await requestJson<FormRecord[]>(
          `/api/forms?createdBy=${encodeURIComponent(normalized)}`
        )
      );
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load forms."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadForms = useCallback(() => fetchForms(username), [username, fetchForms]);

  useEffect(() => {
    if (typeof window !== "undefined" && !hydratedRef.current) {
      const stored = localStorage.getItem("form-studio-username");
      if (stored) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setUsername(stored);
      }
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHydrated(true);
      hydratedRef.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (username && hydrated) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void fetchForms(username);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username, hydrated, fetchForms]);

  const deleteForm = async (formId: string) => {
    if (!confirm("Delete this form and all of its responses?")) return;

    try {
      await requestJson<{ id: string }>(
        `/api/forms/${formId}?createdBy=${encodeURIComponent(username)}`,
        { method: "DELETE" }
      );
      setForms((current) =>
        current.filter((form) => form._id !== formId)
      );
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Unable to delete form."
      );
    }
  };

  const copyLink = async (formId: string) => {
    const link = `${window.location.origin}/form/${formId}`;
    await navigator.clipboard.writeText(link);
  };

  return {
    username,
    setUsername,
    forms,
    loading,
    error,
    fetchForms,
    loadForms,
    deleteForm,
    copyLink,
  };
}
