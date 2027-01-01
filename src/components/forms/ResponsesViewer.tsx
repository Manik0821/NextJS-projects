"use client";

import { useResponsesViewer } from "./hooks/useResponsesViewer";

interface ResponsesViewerProps {
  formId: string;
  initialUsername: string;
}

export default function ResponsesViewer({
  formId,
  initialUsername,
}: ResponsesViewerProps) {
  const {
    data,
    error,
    answerFor,
  } = useResponsesViewer(formId, initialUsername);

  const backToEditorUrl = `/forms/${formId}/edit?username=${encodeURIComponent(initialUsername)}`;
  const backToFormsUrl = `/forms?username=${encodeURIComponent(initialUsername)}`;

  if (error) {
    return (
      <main className="min-h-screen bg-slate-50 p-4 md:p-8 flex items-center justify-center">
        <div className="text-center">
          <div className="mb-4 flex justify-center gap-3">
            <a
              href={backToEditorUrl}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 text-sm font-semibold rounded-lg hover:bg-slate-50 transition-colors"
            >
              <span>←</span> Back to editor
            </a>
            <a
              href={backToFormsUrl}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 text-white text-sm font-semibold rounded-lg hover:bg-slate-900 transition-colors"
            >
              <span>←</span> All forms
            </a>
          </div>
          <p className="text-red-600">{error}</p>
        </div>
      </main>
    );
  }
  if (!data) {
    return (
      <main className="min-h-screen bg-slate-50 p-4 md:p-8 flex items-center justify-center">
        <div className="text-center">
          <div className="mb-4 flex justify-center gap-3">
            <a
              href={backToEditorUrl}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 text-sm font-semibold rounded-lg hover:bg-slate-50 transition-colors"
            >
              <span>←</span> Back to editor
            </a>
            <a
              href={backToFormsUrl}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 text-white text-sm font-semibold rounded-lg hover:bg-slate-900 transition-colors"
            >
              <span>←</span> All forms
            </a>
          </div>
          <p className="text-slate-500 animate-pulse">Loading responses…</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        <header className="mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                {data.form.title}
              </h1>
              <p className="text-slate-500">
                {data.responses.length} submitted responses
              </p>
            </div>
            <div className="flex items-center gap-3">
              <a
                href={`/forms/${formId}/edit?username=${encodeURIComponent(initialUsername)}`}
                className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 text-sm font-semibold rounded-lg hover:bg-slate-50 transition-colors"
              >
                <span>←</span> Back to editor
              </a>
              <a
                href={`/forms?username=${encodeURIComponent(initialUsername)}`}
                className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 text-white text-sm font-semibold rounded-lg hover:bg-slate-900 transition-colors"
              >
                <span>←</span> All forms
              </a>
            </div>
          </div>
        </header>

        {data.responses.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-slate-500">No responses yet.</p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3 text-xs font-semibold text-slate-500 uppercase">
                    Submitted
                  </th>
                  {data.form.settings.collectEmail && (
                    <th className="px-6 py-3 text-xs font-semibold text-slate-500 uppercase">
                      Email
                    </th>
                  )}
                  {data.form.questions.map((question) => (
                    <th
                      key={question.id}
                      className="px-6 py-3 text-xs font-semibold text-slate-500 uppercase"
                    >
                      {question.title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.responses.map((response) => (
                  <tr key={response._id}>
                    <td className="px-6 py-4 text-sm text-slate-600">
                      {new Date(response.submittedAt).toLocaleString()}
                    </td>
                    {data.form.settings.collectEmail && (
                      <td className="px-6 py-4 text-sm text-slate-600">
                        {response.respondentEmail || "—"}
                      </td>
                    )}
                    {data.form.questions.map((question) => (
                      <td
                        key={question.id}
                        className="px-6 py-4 text-sm text-slate-600"
                      >
                        {answerFor(response, question.id)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
