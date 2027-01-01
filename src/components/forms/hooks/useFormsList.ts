"use client";

import { useCallback, useEffect, useState } from "react";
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
  const [username, setUsername] = useState(() => {
    if (typeof window === "undefined") {
      return initialUsername || "";
    }
    return initialUsername || localStorage.getItem("form-studio-username") || "";
  });
  const [forms, setForms] = useState<FormRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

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
    if (username) {
      void fetchForms(username);
    }
  }, [username, fetchForms]);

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
