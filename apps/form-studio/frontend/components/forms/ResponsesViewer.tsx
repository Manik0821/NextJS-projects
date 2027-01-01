"use client";

import { useEffect, useState } from "react";
import { requestJson } from "@shared/lib/client-api";
import { FormRecord, FormResponseRecord } from "@shared/types/form";

interface ResponsesViewerProps {
  formId: string;
  initialUsername: string;
}

export default function ResponsesViewer({
  formId,
  initialUsername,
}: ResponsesViewerProps) {
  const [username] = useState(() => initialUsername || (localStorage.getItem("form-studio-username") ?? ""));
  const [data, setData] = useState<{
    form: FormRecord;
    responses: FormResponseRecord[];
  } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!username) return;
    requestJson<{ form: FormRecord; responses: FormResponseRecord[] }>(
      `/api/forms/${formId}/responses?createdBy=${encodeURIComponent(username)}`
    )
      .then(setData)
      .catch((loadError) =>
        setError(loadError instanceof Error ? loadError.message : "Unable to load responses.")
      );
  }, [formId, username]);

  if (error) {
    return (
      <main className="min-h-screen bg-slate-50 p-4 md:p-8 flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600">{error}</p>
        </div>
      </main>
    );
  }
  if (!data) {
    return (
      <main className="min-h-screen bg-slate-50 p-4 md:p-8 flex items-center justify-center">
        <div className="text-center">
          <p className="text-slate-500 animate-pulse">Loading responses…</p>
        </div>
      </main>
    );
  }

  const answerFor = (response: FormResponseRecord, questionId: string) => {
    const answer = response.answers.find((item) => item.questionId === questionId)?.value;
    return Array.isArray(answer) ? answer.join(", ") : answer ?? "—";
  };

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        <header className="mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">{data.form.title}</h1>
              <p className="text-slate-500">{data.responses.length} submitted responses</p>
            </div>
            <a
              href={`/forms/${formId}/edit?username=${encodeURIComponent(username)}`}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 text-white text-sm font-semibold rounded-lg hover:bg-slate-900 transition-colors"
            >
              <span>←</span> Back to editor
            </a>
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
                  <th className="px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Submitted</th>
                  {data.form.settings.collectEmail && (
                    <th className="px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Email</th>
                  )}
                  {data.form.questions.map((question) => (
                    <th key={question.id} className="px-6 py-3 text-xs font-semibold text-slate-500 uppercase">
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
                      <td key={question.id} className="px-6 py-4 text-sm text-slate-600">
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
