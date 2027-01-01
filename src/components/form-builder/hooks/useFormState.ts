"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { requestJson } from "@/lib/client-api";
import {
  FormQuestion,
  FormRecord,
  FormSettings,
  FormStatus,
} from "@/types/form";

export function createQuestion(order: number): FormQuestion {
  return {
    id: crypto.randomUUID(),
    title: "",
    description: "",
    type: "short_text",
    required: false,
    options: [],
    order,
  };
}

interface UseFormStateProps {
  mode: "create" | "edit";
  initialUsername: string;
  initialPrompt?: string;
  sourceApp?: string;
  externalUserId?: string;
  initialForm?: FormRecord;
}

interface UseFormStateReturn {
  username: string;
  setUsername: (username: string) => void;
  title: string;
  setTitle: (title: string) => void;
  description: string;
  setDescription: (description: string) => void;
  status: FormStatus;
  setStatus: (status: FormStatus) => void;
  settings: FormSettings;
  setSettings: (settings: FormSettings) => void;
  questions: FormQuestion[];
  setQuestions: React.Dispatch<React.SetStateAction<FormQuestion[]>>;
  prompt: string;
  setPrompt: (prompt: string) => void;
  saving: boolean;
  setSaving: (saving: boolean) => void;
  aiLoading: boolean;
  setAiLoading: (aiLoading: boolean) => void;
  error: string;
  setError: (error: string) => void;
  aiError: string;
  setAiError: (aiError: string) => void;
  savedMessage: string;
  setSavedMessage: (savedMessage: string) => void;
  formId: string | undefined;
  publicUrl: string;
  normalizedQuestions: FormQuestion[];
  save: (status: FormStatus) => Promise<void>;
  generateWithAI: () => Promise<void>;
  updateQuestion: (index: number, question: FormQuestion) => void;
  moveQuestion: (index: number, direction: -1 | 1) => void;
}

export function useFormState({
  mode,
  initialUsername,
  initialPrompt = "",
  sourceApp = "form-studio",
  externalUserId = "",
  initialForm,
}: UseFormStateProps): UseFormStateReturn {
  const router = useRouter();

  const [username, setUsername] = useState(
    initialForm?.createdBy ?? initialUsername
  );
  const [title, setTitle] = useState(initialForm?.title ?? "Untitled form");
  const [description, setDescription] = useState(
    initialForm?.description ?? ""
  );
  const [status, setStatus] = useState<FormStatus>(
    initialForm?.status ?? "draft"
  );
  const [settings, setSettings] = useState<FormSettings>(
    {
      collectEmail: true,
      preventAIResponseAccess: false,
      responseRestriction: "allow_multiple",
      ...initialForm?.settings,
    }
  );
  const [questions, setQuestions] = useState<FormQuestion[]>(
    initialForm?.questions?.length ? initialForm.questions : [createQuestion(0)]
  );
  const [prompt, setPrompt] = useState(initialPrompt);
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState("");
  const [aiError, setAiError] = useState("");
  const [savedMessage, setSavedMessage] = useState("");

  const formId = initialForm?._id;
  const publicUrl = useMemo(
    () =>
      formId && typeof window !== "undefined"
        ? `${window.location.origin}/form/${formId}`
        : "",
    [formId]
  );

  const normalizedQuestions = questions.map((question, index) => ({
    ...question,
    order: index,
  }));

  const save = async (status: FormStatus) => {
    setSaving(true);
    setError("");
    setSavedMessage("");

    try {
      if (!username.trim()) throw new Error("Username is required.");
      if (!title.trim()) throw new Error("Form title is required.");

      if (mode === "create") {
        const result = await requestJson<{
          form: FormRecord;
          editUrl: string;
          publicUrl: string;
        }>("/api/forms", {
          method: "POST",
          body: JSON.stringify({
            title,
            description,
            createdBy: username,
            sourceApp,
            externalUserId,
            status,
            settings,
            questions: normalizedQuestions,
          }),
        });

        localStorage.setItem("form-studio-username", username.trim());
        router.push(
          `${result.editUrl}?username=${encodeURIComponent(username.trim())}`
        );
        return;
      }

      if (!formId) throw new Error("Form ID is missing.");

      await requestJson<FormRecord>(`/api/forms/${formId}`, {
        method: "PATCH",
        body: JSON.stringify({
          createdBy: username,
          title,
          description,
          status,
          settings,
          questions: normalizedQuestions,
        }),
      });

      setStatus(status);
      setSavedMessage(
        status === "published" ? "Form published." : "Draft saved."
      );
      router.refresh();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "Unable to save form."
      );
    } finally {
      setSaving(false);
    }
  };

  const generateWithAI = async () => {
    setAiLoading(true);
    setAiError("");

    try {
      const result = await requestJson<{
        intent: string;
        form: FormRecord;
      }>("/api/ai/forms", {
        method: "POST",
        body: JSON.stringify({
          prompt,
          createdBy: username,
          sourceApp,
          externalUserId,
          formId,
        }),
      });

      const generated = result.form;
      localStorage.setItem("form-studio-username", username.trim());

      if (mode === "create" || generated._id !== formId) {
        router.push(
          `/forms/${generated._id}/edit?username=${encodeURIComponent(username.trim())}`
        );
        return;
      }

      setTitle(generated.title);
      setDescription(generated.description);
      setSettings(generated.settings);
      setStatus(generated.status);
      setQuestions(generated.questions);
      setSavedMessage("AI changes applied.");
    } catch (generateError) {
      setAiError(
        generateError instanceof Error
          ? generateError.message
          : "Unable to generate form."
      );
    } finally {
      setAiLoading(false);
    }
  };

  const updateQuestion = (index: number, question: FormQuestion) => {
    setQuestions((current) =>
      current.map((item, currentIndex) =>
        currentIndex === index ? question : item
      )
    );
  };

  const moveQuestion = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= questions.length) return;

    setQuestions((current) => {
      const copy = [...current];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });
  };

  return {
    username,
    setUsername,
    title,
    setTitle,
    description,
    setDescription,
    status,
    setStatus,
    settings,
    setSettings,
    questions,
    setQuestions,
    prompt,
    setPrompt,
    saving,
    setSaving,
    aiLoading,
    setAiLoading,
    error,
    setError,
    aiError,
    setAiError,
    savedMessage,
    setSavedMessage,
    formId,
    publicUrl,
    normalizedQuestions,
    save,
    generateWithAI,
    updateQuestion,
    moveQuestion,
  };
}
