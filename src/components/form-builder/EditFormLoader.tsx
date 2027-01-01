"use client";

import { useEffect, useState } from "react";
import FormBuilder from "@/components/form-builder/FormBuilder";
import { requestJson } from "@/lib/client-api";
import { FormRecord } from "@/types/form";

interface EditFormLoaderProps {
  formId: string;
  initialUsername: string;
  initialPrompt?: string;
}

export default function EditFormLoader({
  formId,
  initialUsername,
  initialPrompt = "",
}: EditFormLoaderProps) {
  const [username, setUsername] = useState(() => initialUsername || (localStorage.getItem("form-studio-username") ?? ""));
  const [form, setForm] = useState<FormRecord | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!username) return;

    requestJson<FormRecord>(
      `/api/forms/${formId}?createdBy=${encodeURIComponent(username)}`
    )
      .then(setForm)
      .catch((loadError) =>
        setError(loadError instanceof Error ? loadError.message : "Unable to load form.")
      );
  }, [formId, username]);

  const backToFormsUrl = `/forms?username=${encodeURIComponent(initialUsername)}`;

  if (!username) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full">
          <div className="bg-white border border-slate-200 rounded-xl p-8 shadow-sm">
            <div className="mb-4">
              <a
                href={backToFormsUrl}
                className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 text-sm font-semibold rounded-lg hover:bg-slate-50 transition-colors"
              >
                <span>←</span> Back to forms
              </a>
            </div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">Enter your username</h2>
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none mt-4"
              placeholder="Your username"
            />
          </div>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full">
          <div className="bg-white border border-red-200 rounded-xl p-8 shadow-sm">
            <div className="mb-4">
              <a
                href={backToFormsUrl}
                className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 text-sm font-semibold rounded-lg hover:bg-slate-50 transition-colors"
              >
                <span>←</span> Back to forms
              </a>
            </div>
            <h2 className="text-xl font-bold text-red-800 mb-2">Error</h2>
            <p className="text-red-600 text-sm mb-4">{error}</p>
          </div>
        </div>
      </main>
    );
  }
  if (!form) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center">
          <div className="mb-4">
            <a
              href={backToFormsUrl}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 text-sm font-semibold rounded-lg hover:bg-slate-50 transition-colors"
            >
              <span>←</span> Back to forms
            </a>
          </div>
          <p className="text-slate-500 animate-pulse">Loading form…</p>
        </div>
      </main>
    );
  }

  return (
    <FormBuilder
      mode="edit"
      initialUsername={username}
      initialPrompt={initialPrompt}
      initialForm={form}
      sourceApp={form.sourceApp}
      externalUserId={form.externalUserId}
    />
  );
}
