"use client";

import { useFormsList } from "./hooks/useFormsList";

interface FormsListProps {
  initialUsername: string;
}

export default function FormsList({ initialUsername }: FormsListProps) {
  const {
    username,
    setUsername,
    forms,
    loading,
    error,
    loadForms,
    deleteForm,
    copyLink,
  } = useFormsList(initialUsername);

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        <header className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <a
                href="/"
                className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 text-sm font-semibold rounded-lg hover:bg-slate-50 transition-colors"
              >
                <span>←</span> Home
              </a>
              <div>
                <h1 className="text-2xl font-bold text-slate-900">
                  Existing forms
                </h1>
                <p className="text-slate-500">Manage drafts, published links, and responses.</p>
              </div>
            </div>
            <a
              href={`/forms/new?username=${encodeURIComponent(username)}`}
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 transition-colors"
            >
              <span>+</span> New form
            </a>
          </div>
        </header>

        <section className="mb-8">
          <div className="flex flex-col md:flex-row gap-4 items-end">
            <div className="flex-1">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Username
              </label>
              <input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
              />
            </div>
            <button
              type="button"
              onClick={loadForms}
              className="px-6 py-2 bg-slate-800 text-white text-sm font-semibold rounded-lg hover:bg-slate-900 transition-colors"
            >
              Refresh
            </button>
          </div>
        </section>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-800 text-sm">
            {error}
          </div>
        )}

        {loading && <p className="mb-6 text-slate-500">Loading forms…</p>}

        <section>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {forms.map((form) => (
              <article
                key={form._id}
                className="bg-white border border-slate-200 rounded-xl p-6 hover:shadow-md transition-shadow"
              >
                <div className="flex items-center justify-between mb-4">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                      form.status === "published"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {form.status}
                  </span>
                </div>
                <h2 className="text-lg font-semibold text-slate-900 mb-2">
                  {form.title}
                </h2>
                <p className="text-slate-500 text-sm mb-4 line-clamp-2">
                  {form.description || "No description"}
                </p>
                <div className="flex items-center justify-between mb-4">
                  <span className="text-sm text-slate-500">
                    {form.questions.length} questions
                  </span>
                  <span className="text-sm font-medium text-slate-700">
                    {form.responseCount ?? 0} responses
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <a
                    href={`/forms/${form._id}/edit?username=${encodeURIComponent(username)}`}
                    className="flex items-center justify-center gap-2 px-3 py-2 border border-slate-200 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Edit
                  </a>
                  <a
                    href={`/forms/${form._id}/responses?username=${encodeURIComponent(username)}`}
                    className="flex items-center justify-center gap-2 px-3 py-2 border border-slate-200 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Responses
                  </a>
                  {form.status === "published" && (
                    <>
                      <a
                        href={`/form/${form._id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-center gap-2 px-3 py-2 border border-slate-200 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                      >
                        Open
                      </a>
                      <button
                        type="button"
                        onClick={() => copyLink(form._id)}
                        className="flex items-center justify-center gap-2 px-3 py-2 border border-slate-200 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                      >
                        Copy link
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteForm(form._id)}
                    className="flex items-center justify-center gap-2 px-3 py-2 border border-red-200 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
          {forms.length === 0 && !loading && (
            <div className="text-center py-12">
              <p className="text-slate-500">No forms found for this username.</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
