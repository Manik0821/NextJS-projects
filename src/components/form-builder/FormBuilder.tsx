"use client";

import { useRouter } from "next/navigation";
import { useFormState, createQuestion } from "./hooks/useFormState";
import AiFormPanel from "@/components/form-builder/AiFormPanel";
import QuestionEditor from "@/components/form-builder/QuestionEditor";
import ResponseSettings from "@/components/form-builder/ResponseSettings";

interface FormBuilderProps {
  mode: "create" | "edit";
  initialUsername: string;
  initialPrompt?: string;
  sourceApp?: string;
  externalUserId?: string;
  initialForm?: any;
}

export default function FormBuilder({
  mode,
  initialUsername,
  initialPrompt = "",
  sourceApp = "form-studio",
  externalUserId = "",
  initialForm,
}: FormBuilderProps) {
  const router = useRouter();
  const {
    username,
    setUsername,
    title,
    setTitle,
    description,
    setDescription,
    status,
    settings,
    setSettings,
    questions,
    setQuestions,
    prompt,
    setPrompt,
    saving,
    aiLoading,
    error,
    aiError,
    savedMessage,
    publicUrl,
    save,
    generateWithAI,
    updateQuestion,
    moveQuestion,
  } = useFormState({
    mode,
    initialUsername,
    initialPrompt,
    sourceApp,
    externalUserId,
    initialForm,
  });

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="max-w-4xl mx-auto">
        <header className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                  {mode === "create" ? "New form" : "Edit form"}
                </span>
              </div>
              <h1 className="text-2xl font-bold text-slate-900">
                {mode === "create" ? "Build a form" : title}
              </h1>
              <p className="text-slate-500">
                Manual editing and AI commands use the same validated service layer.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  router.push(`/forms?username=${encodeURIComponent(username)}`)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 text-sm font-semibold rounded-lg hover:bg-slate-50 transition-colors"
              >
                <span>←</span> Back to forms
              </button>
              {publicUrl && status === "published" && (
                <a
                  href={publicUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 transition-colors"
                >
                  Open public form
                </a>
              )}
            </div>
          </div>
        </header>

        <AiFormPanel
          prompt={prompt}
          loading={aiLoading}
          error={aiError}
          onPromptChange={setPrompt}
          onGenerate={generateWithAI}
        />

        <section className="mb-8">
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Creator username
                </label>
                <input
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                />
              </div>
              <div className="flex items-end">
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Status
                </label>
                <input
                  value={status}
                  disabled
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg bg-slate-50 text-slate-500 outline-none"
                />
              </div>
            </div>

            <div className="mb-6">
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Form title
              </label>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
              />
            </div>

            <div className="mb-6">
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Description
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Tell respondents what this form is about"
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
              />
            </div>
          </div>
        </section>

        <ResponseSettings settings={settings} onChange={setSettings} />

        <section className="mb-8">
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Questions</h2>
                <p className="text-slate-500 text-sm">
                  Add, edit, remove, or reorder fields.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setQuestions((current) => [
                    ...current,
                    createQuestion(current.length),
                  ])
                }
                className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 transition-colors"
              >
                <span>+</span> Add question
              </button>
            </div>

            {questions.map((question, index) => (
              <QuestionEditor
                key={question.id}
                question={question}
                index={index}
                total={questions.length}
                onChange={(updated) => updateQuestion(index, updated)}
                onRemove={() =>
                  setQuestions((current) =>
                    current.filter((_, currentIndex) => currentIndex !== index)
                  )
                }
                onMove={(direction) => moveQuestion(index, direction)}
              />
            ))}

            {questions.length === 0 && (
              <div className="text-center py-8 text-slate-500">
                This form has no questions yet.
              </div>
            )}
          </div>
        </section>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-800 text-sm">
            {error}
          </div>
        )}
        {savedMessage && (
          <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-sm">
            {savedMessage}
          </div>
        )}

        <footer className="sticky bottom-0 bg-white/80 backdrop-blur border-t border-slate-200 p-4">
          <div className="max-w-4xl mx-auto flex justify-end gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={() => save("draft")}
              className="px-6 py-2.5 bg-white border border-slate-200 text-slate-700 font-semibold rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors"
            >
              {saving ? "Saving…" : "Save draft"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => save("published")}
              className="px-6 py-2.5 bg-indigo-600 text-white font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-60 transition-colors"
            >
              {saving ? "Saving…" : "Publish form"}
            </button>
          </div>
        </footer>
      </div>
    </main>
  );
}
