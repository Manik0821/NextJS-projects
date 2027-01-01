"use client";

import { useEffect, useState } from "react";
import { requestJson } from "@shared/lib/client-api";
import { AnswerValue, FormRecord } from "@shared/types/form";

interface PublicFormProps {
  formId: string;
}

export default function PublicForm({ formId }: PublicFormProps) {
  const [form, setForm] = useState<FormRecord | null>(null);
  const [email, setEmail] = useState("");
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    requestJson<FormRecord>(`/api/public/forms/${formId}`)
      .then(setForm)
      .catch((loadError: unknown) =>
        setError(loadError instanceof Error ? loadError.message : "Unable to load form.")
      )
      .finally(() => setLoading(false));
  }, [formId]);

  const setAnswer = (questionId: string, value: AnswerValue) => {
    setAnswers((current) => ({ ...current, [questionId]: value }));
  };

  const toggleCheckbox = (questionId: string, option: string) => {
    const current = Array.isArray(answers[questionId]) ? (answers[questionId] as string[]) : [];
    setAnswer(
      questionId,
      current.includes(option)
        ? current.filter((item) => item !== option)
        : [...current, option]
    );
  };

  const submit = async () => {
    if (!form) return;
    setSubmitting(true);
    setError("");

    try {
      await requestJson(`/api/public/forms/${formId}/responses`, {
        method: "POST",
        body: JSON.stringify({
          respondentEmail: email,
          answers: form.questions.map((question) => ({
            questionId: question.id,
            value: answers[question.id] ?? (question.type === "checkbox" ? [] : ""),
          })),
        }),
      });
      setSubmitted(true);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to submit response.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center">
          <p className="text-slate-500 animate-pulse">Loading form…</p>
        </div>
      </main>
    );
  }
  if (error && !form) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center">
          <p className="text-red-600">{error}</p>
        </div>
      </main>
    );
  }
  if (!form) return null;

  if (submitted) {
    return (
      <main className="min-h-screen bg-slate-50 p-4 md:p-8">
        <div className="max-w-md mx-auto">
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center shadow-sm">
            <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-emerald-600 font-bold text-xl">✓</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">Your response has been recorded.</h2>
            <p className="text-slate-500">Thank you for completing {form.title}.</p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="max-w-2xl mx-auto">
        <section className="mb-8">
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Public form</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mb-2">{form.title}</h1>
            {form.description && <p className="text-slate-500">{form.description}</p>}
          </div>
        </section>

        {form.settings.collectEmail && (
          <section className="mb-8">
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
              <label className="block text-sm font-medium text-slate-700 mb-2 flex items-center gap-1">
                <span className="text-red-500">*</span> Email address
              </label>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@example.com"
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
              />
              <p className="mt-2 text-xs text-slate-500">
                {form.settings.responseRestriction === "one_per_email"
                  ? "Only one response is allowed per email address."
                  : "Repeated responses are allowed."}
              </p>
            </div>
          </section>
        )}

        {form.questions.map((question) => (
          <section key={question.id} className="mb-8">
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
              <label className="block text-sm font-medium text-slate-700 mb-2 flex items-center gap-1">
                {question.title}
                {question.required && <span className="text-red-500">*</span>}
              </label>
              {question.description && (
                <p className="text-xs text-slate-500 mb-3">{question.description}</p>
              )}

              {question.type === "short_text" && (
                <input
                  value={(answers[question.id] as string) ?? ""}
                  onChange={(event) => setAnswer(question.id, event.target.value)}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                />
              )}

              {question.type === "paragraph" && (
                <textarea
                  rows={4}
                  value={(answers[question.id] as string) ?? ""}
                  onChange={(event) => setAnswer(question.id, event.target.value)}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                />
              )}

              {question.type === "dropdown" && (
                <select
                  value={(answers[question.id] as string) ?? ""}
                  onChange={(event) => setAnswer(question.id, event.target.value)}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                >
                  <option value="">Select an option</option>
                  {question.options.map((option) => (
                    <option value={option} key={option}>{option}</option>
                  ))}
                </select>
              )}

              {question.type === "multiple_choice" && (
                <div className="space-y-2">
                  {question.options.map((option) => (
                    <label key={option} className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="radio"
                        name={question.id}
                        checked={answers[question.id] === option}
                        onChange={() => setAnswer(question.id, option)}
                        className="w-4 h-4 text-indigo-600 border-slate-300 focus:ring-indigo-500"
                      />
                      <span className="text-slate-700">{option}</span>
                    </label>
                  ))}
                </div>
              )}

              {question.type === "checkbox" && (
                <div className="space-y-2">
                  {question.options.map((option) => (
                    <label key={option} className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={
                          Array.isArray(answers[question.id]) &&
                          (answers[question.id] as string[]).includes(option)
                        }
                        onChange={() => toggleCheckbox(question.id, option)}
                        className="w-4 h-4 text-indigo-600 border-slate-300 focus:ring-indigo-500"
                      />
                      <span className="text-slate-700">{option}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </section>
        ))}

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-800 text-sm">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={submitting}
          onClick={submit}
          className="w-full px-6 py-3 bg-indigo-600 text-white font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-60 transition-colors"
        >
          {submitting ? "Submitting…" : "Submit response"}
        </button>
      </div>
    </main>
  );
}
