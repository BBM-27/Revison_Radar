import type { FormEvent } from "react";
import { Check, Pencil, X } from "lucide-react";
import { CONFIDENCE_LABELS } from "../lib/study";

export interface LogFormState {
  date: string;
  subject: string;
  customSubject: string;
  topic: string;
  minutes: string;
  confidence: number;
}

interface LogFormProps {
  idPrefix: string;
  today: string;
  knownSubjects: string[];
  otherKey: string;
  form: LogFormState;
  errors: Partial<Record<keyof LogFormState, string>>;
  editingId: string | null;
  previewSubject: string;
  onUpdate: (patch: Partial<LogFormState>) => void;
  onSubmit: (e: FormEvent) => void;
  onCancelEdit: () => void;
  embedded?: boolean;
}

export function LogForm({
  idPrefix,
  today,
  knownSubjects,
  otherKey,
  form,
  errors,
  editingId,
  previewSubject,
  onUpdate,
  onSubmit,
  onCancelEdit,
  embedded = false,
}: LogFormProps) {
  return (
    <form onSubmit={onSubmit} noValidate className={embedded ? "mt-4" : "card mt-5 p-5 sm:p-6"}>
      {editingId && (
        <div className="mb-5 flex items-center gap-3 rounded-2xl bg-highlight px-4 py-3 text-sm font-bold">
          <Pencil className="h-4.5 w-4.5 shrink-0" />
          <span className="flex-1">You're editing a saved session.</span>
          <button
            type="button"
            onClick={onCancelEdit}
            className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-ink px-3 text-xs font-bold text-[#08090c]"
          >
            <X className="h-4 w-4" /> Cancel
          </button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${idPrefix}-date`} className="text-sm font-bold">
            Date <span className="text-coral">*</span>
          </label>
          <input
            id={`${idPrefix}-date`}
            type="date"
            className={`input mt-1.5 ${errors.date ? "input-error" : ""}`}
            value={form.date}
            max={today}
            onChange={(e) => onUpdate({ date: e.target.value })}
            aria-invalid={Boolean(errors.date)}
          />
          {errors.date && (
            <p className="mt-1.5 text-[13px] font-semibold text-[#fca5a5]" role="alert">
              {errors.date}
            </p>
          )}
        </div>

        <div>
          <label htmlFor={`${idPrefix}-subject`} className="text-sm font-bold">
            Subject <span className="text-coral">*</span>
          </label>
          <select
            id={`${idPrefix}-subject`}
            className={`input mt-1.5 ${errors.subject ? "input-error" : ""}`}
            value={form.subject}
            onChange={(e) => onUpdate({ subject: e.target.value })}
            aria-invalid={Boolean(errors.subject)}
          >
            <option value="">Choose a subject…</option>
            {knownSubjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
            <option value={otherKey}>Another subject…</option>
          </select>
          {errors.subject && (
            <p className="mt-1.5 text-[13px] font-semibold text-[#fca5a5]" role="alert">
              {errors.subject}
            </p>
          )}
        </div>
      </div>

      {form.subject === otherKey && (
        <div className="pop mt-4">
          <label htmlFor={`${idPrefix}-custom-subject`} className="text-sm font-bold">
            Subject name <span className="text-coral">*</span>
          </label>
          <input
            id={`${idPrefix}-custom-subject`}
            className={`input mt-1.5 ${errors.customSubject ? "input-error" : ""}`}
            value={form.customSubject}
            maxLength={32}
            placeholder="e.g. Geography, Art, French"
            onChange={(e) => onUpdate({ customSubject: e.target.value })}
            aria-invalid={Boolean(errors.customSubject)}
          />
          {errors.customSubject && (
            <p className="mt-1.5 text-[13px] font-semibold text-[#fca5a5]" role="alert">
              {errors.customSubject}
            </p>
          )}
        </div>
      )}

      <div className="mt-4">
        <label htmlFor={`${idPrefix}-topic`} className="text-sm font-bold">
          Topic <span className="font-semibold text-faded">(optional, but helpful)</span>
        </label>
        <input
          id={`${idPrefix}-topic`}
          className="input mt-1.5"
          value={form.topic}
          maxLength={80}
          placeholder="e.g. Algebra — linear equations"
          onChange={(e) => onUpdate({ topic: e.target.value })}
        />
      </div>

      <div className="mt-4">
        <label htmlFor={`${idPrefix}-minutes`} className="text-sm font-bold">
          Minutes studied <span className="text-coral">*</span>
        </label>
        <div className="mt-1.5 flex gap-2">
          <input
            id={`${idPrefix}-minutes`}
            type="number"
            inputMode="numeric"
            min={1}
            max={1440}
            step={1}
            className={`input ${errors.minutes ? "input-error" : ""}`}
            value={form.minutes}
            placeholder="45"
            onChange={(e) => onUpdate({ minutes: e.target.value })}
            aria-invalid={Boolean(errors.minutes)}
          />
          <span className="grid shrink-0 place-items-center rounded-xl border border-line px-3.5 text-sm font-bold text-faded">
            min
          </span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Quick minute choices">
          {[15, 25, 30, 45, 60, 90].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onUpdate({ minutes: String(m) })}
              className={`min-h-9 rounded-full px-3 text-xs font-bold transition ${
                form.minutes === String(m)
                  ? "bg-mustard text-[#08090c]"
                  : "border border-line bg-transparent text-faded hover:border-mustard/50 hover:text-ink"
              }`}
            >
              {m}m
            </button>
          ))}
        </div>
        {errors.minutes && (
          <p className="mt-1.5 text-[13px] font-semibold text-[#fca5a5]" role="alert">
            {errors.minutes}
          </p>
        )}
      </div>

      <div className="mt-4">
        <span className="text-sm font-bold">
          How confident do you feel now? <span className="text-coral">*</span>
        </span>
        <div
          className="mt-1.5 grid grid-cols-5 gap-1.5 sm:gap-2"
          role="radiogroup"
          aria-label="Confidence rating from 1 to 5"
        >
          {[1, 2, 3, 4, 5].map((value) => {
            const active = form.confidence === value;
            const activeStyle =
              value <= 2
                ? "border-coral bg-coral text-white"
                : value === 3
                  ? "border-mustard bg-mustard text-[#08090c]"
                  : "border-teal-deep bg-teal-deep text-white";
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onUpdate({ confidence: value })}
                className={`flex min-h-14 flex-col items-center justify-center rounded-xl border px-1 py-2 text-center transition ${
                  active
                    ? activeStyle
                    : "border-line bg-transparent text-ink hover:border-mustard/50"
                }`}
              >
                <span className="font-display text-lg leading-none font-black">{value}</span>
                <span
                  className={`mt-1 text-[10px] leading-none font-bold uppercase ${
                    active ? "opacity-95" : "text-faded"
                  }`}
                >
                  {CONFIDENCE_LABELS[value]}
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-xs text-faded">
          1 means lost, 5 means you could teach it to a friend.
        </p>
        {errors.confidence && (
          <p className="mt-1.5 text-[13px] font-semibold text-[#fca5a5]" role="alert">
            {errors.confidence}
          </p>
        )}
      </div>

      {previewSubject && form.minutes && Number(form.minutes) > 0 && (
        <p className="mt-4 rounded-xl border border-line px-4 py-3 text-sm font-semibold text-faded">
          Saving:{" "}
          <strong className="text-ink">
            {previewSubject}
            {form.topic.trim() ? ` · ${form.topic.trim()}` : ""} · {form.minutes} minutes ·{" "}
            {form.confidence}/5 ({CONFIDENCE_LABELS[form.confidence]})
          </strong>
        </p>
      )}

      <button
        type="submit"
        className="mt-5 flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-coral text-[1.05rem] font-bold text-white transition hover:brightness-110"
      >
        <Check className="h-5.5 w-5.5" />
        {editingId ? "Save changes" : "Save study session"}
      </button>
      <p className="mt-3 text-center text-xs text-faded">
        Future dates, blanks, and impossible numbers are caught before anything is saved.
      </p>
    </form>
  );
}
