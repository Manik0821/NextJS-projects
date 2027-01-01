"use client";

import { FormSettings } from "@shared/types/form";

interface ResponseSettingsProps {
  settings: FormSettings;
  onChange: (settings: FormSettings) => void;
}

export default function ResponseSettings({
  settings,
  onChange,
}: ResponseSettingsProps) {
  const onePerEmail = settings.responseRestriction === "one_per_email";

  return (
    <section className="mb-8">
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
        <div className="mb-6">
          <h2 className="text-lg font-bold text-slate-900">Response settings</h2>
          <p className="text-slate-500 text-sm">Control email collection and duplicate submissions.</p>
        </div>

        <div className="space-y-4">
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.collectEmail}
              disabled={onePerEmail}
              onChange={(event) =>
                onChange({ ...settings, collectEmail: event.target.checked })
              }
              className="w-4 h-4 text-indigo-600 border-slate-300 focus:ring-indigo-500 rounded disabled:opacity-50"
            />
            <span className="text-sm font-medium text-slate-700 disabled:opacity-50">
              Collect respondent email
            </span>
          </label>

          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.responseRestriction === "allow_multiple"}
              onChange={(event) =>
                onChange({
                  collectEmail: event.target.checked ? settings.collectEmail : true,
                  responseRestriction: event.target.checked
                    ? "allow_multiple"
                    : "one_per_email",
                })
              }
              className="w-4 h-4 text-indigo-600 border-slate-300 focus:ring-indigo-500 rounded"
            />
            <span className="text-sm font-medium text-slate-700">
              Allow repeated responses from the same email
            </span>
          </label>

          {onePerEmail && (
            <p className="text-xs text-slate-500 mt-2">
              Email collection is required because each address can submit only once.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
