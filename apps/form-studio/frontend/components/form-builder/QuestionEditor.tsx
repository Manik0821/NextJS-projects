"use client";

import { FormQuestion, QuestionType } from "@shared/types/form";

const labels: Record<QuestionType, string> = {
  short_text: "Short answer",
  paragraph: "Paragraph",
  multiple_choice: "Multiple choice",
  checkbox: "Checkboxes",
  dropdown: "Dropdown",
};

const optionTypes = new Set<QuestionType>([
  "multiple_choice",
  "checkbox",
  "dropdown",
]);

interface QuestionEditorProps {
  question: FormQuestion;
  index: number;
  total: number;
  onChange: (question: FormQuestion) => void;
  onRemove: () => void;
  onMove: (direction: -1 | 1) => void;
}

export default function QuestionEditor({
  question,
  index,
  total,
  onChange,
  onRemove,
  onMove,
}: QuestionEditorProps) {
  const updateType = (type: QuestionType) => {
    onChange({
      ...question,
      type,
      options: optionTypes.has(type)
        ? question.options.length
          ? question.options
          : ["Option 1"]
        : [],
    });
  };

  const updateOption = (optionIndex: number, value: string) => {
    const options = [...question.options];
    options[optionIndex] = value;
    onChange({ ...question, options });
  };

  return (
    <article className="bg-white border border-slate-200 rounded-xl p-6 mb-6 shadow-sm">
      <div className="flex items-center justify-between mb-6">
        <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
          Question {index + 1}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => onMove(-1)}
            className="px-3 py-1.5 text-xs font-medium text-slate-500 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Move up
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            className="px-3 py-1.5 text-xs font-medium text-slate-500 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Move down
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-md hover:bg-red-100 transition-colors"
          >
            Delete
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">Question</label>
          <input
            value={question.title}
            onChange={(event) => onChange({ ...question, title: event.target.value })}
            placeholder="Enter your question"
            className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
          />
        </div>

        <div className="flex flex-col">
          <label className="block text-sm font-medium text-slate-700 mb-2">Type</label>
          <select
            value={question.type}
            onChange={(event) => updateType(event.target.value as QuestionType)}
            className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none bg-white"
          >
            {Object.entries(labels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mb-6">
        <label className="block text-sm font-medium text-slate-700 mb-2 flex items-center gap-1">
          Description <span className="text-slate-400 text-xs font-normal">(optional)</span>
        </label>
        <input
          value={question.description}
          onChange={(event) =>
            onChange({ ...question, description: event.target.value })
          }
          placeholder="Help text for this question"
          className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
        />
      </div>

      {optionTypes.has(question.type) && (
        <div className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-semibold text-slate-700">Options</span>
          </div>
          <div className="space-y-3">
            {question.options.map((option, optionIndex) => (
              <div key={`${question.id}-${optionIndex}`} className="flex items-center gap-3">
                <input
                  value={option}
                  onChange={(event) => updateOption(optionIndex, event.target.value)}
                  placeholder={`Option ${optionIndex + 1}`}
                  className="flex-1 px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                />
                <button
                  type="button"
                  disabled={question.options.length === 1}
                  onClick={() =>
                    onChange({
                      ...question,
                      options: question.options.filter((_, current) => current !== optionIndex),
                    })
                  }
                  className="px-3 py-2 text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-md hover:bg-red-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Remove
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...question,
                  options: [...question.options, `Option ${question.options.length + 1}`],
                })
              }
              className="px-4 py-2 bg-white border border-slate-200 text-slate-700 text-sm font-semibold rounded-lg hover:bg-slate-50 transition-colors"
            >
              Add option
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center gap-3">
        <input
          type="checkbox"
          checked={question.required}
          onChange={(event) => onChange({ ...question, required: event.target.checked })}
          className="w-4 h-4 text-indigo-600 border-slate-300 focus:ring-indigo-500 rounded"
        />
        <label className="text-sm font-medium text-slate-700 cursor-pointer">Required question</label>
      </div>
    </article>
  );
}
