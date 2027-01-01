"use client";

import { useCallback, useEffect, useState } from "react";
import { requestJson } from "@/lib/client-api";
import { FormRecord, FormResponseRecord } from "@/types/form";

export interface UseResponsesViewerReturn {
  data: {
    form: FormRecord;
    responses: FormResponseRecord[];
  } | null;
  loading: boolean;
  error: string;
  answerFor: (response: FormResponseRecord, questionId: string) => string;
}

export function useResponsesViewer(
  formId: string,
  initialUsername: string
): UseResponsesViewerReturn {
  const [username] = useState(() =>
    initialUsername || (localStorage.getItem("form-studio-username") ?? "")
  );
  const [data, setData] = useState<{
    form: FormRecord;
    responses: FormResponseRecord[];
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchResponses = useCallback(async () => {
    if (!username) return;

    setLoading(true);
    setError("");

    try {
      const result = await requestJson<{
        form: FormRecord;
        responses: FormResponseRecord[];
      }>(
        `/api/forms/${formId}/responses?createdBy=${encodeURIComponent(username)}`
      );
      setData(result);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load responses."
      );
    } finally {
      setLoading(false);
    }
  }, [formId, username]);

  useEffect(() => {
    void fetchResponses();
  }, [fetchResponses]);

  const answerFor = useCallback(
    (response: FormResponseRecord, questionId: string) => {
      const answer = response.answers.find(
        (item) => item.questionId === questionId
      )?.value;
      return Array.isArray(answer) ? answer.join(", ") : answer ?? "—";
    },
    []
  );

  return {
    data,
    loading,
    error,
    answerFor,
  };
}
