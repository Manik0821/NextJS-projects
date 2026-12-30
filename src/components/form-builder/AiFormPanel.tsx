"use client";

interface AiFormPanelProps {
  prompt: string;
  loading: boolean;
  error: string;
  onPromptChange: (prompt: string) => void;
  onGenerate: () => void;
}

export default function AiFormPanel({
  prompt,
  loading,
  error,
  onPromptChange,
  onGenerate,
}: AiFormPanelProps) {
  return (
    <section className="mb-8">
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">AI layer</span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">Create or modify with a prompt</h2>
          <p className="text-slate-500 text-sm">
            Redirected portfolio prompts can be prefilled here. Nothing is created until you press Generate.
          </p>
        </div>

        <div className="mb-4">
          <label className="block text-sm font-medium text-slate-700 mb-2">Prompt</label>
          <textarea
            rows={4}
            value={prompt}
            onChange={(event) => onPromptChange(event.target.value)}
            placeholder="Create a customer feedback form with email, rating, and comments"
            className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
          />
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-800 text-sm">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={loading || !prompt.trim()}
          onClick={onGenerate}
          className="w-full px-6 py-3 bg-indigo-600 text-white font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-60 transition-colors"
        >
          {loading ? "Generating…" : "Generate with AI"}
        </button>
      </div>
    </section>
  );
}
