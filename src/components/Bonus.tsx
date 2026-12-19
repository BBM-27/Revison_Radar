import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  CalendarClock,
  Check,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
} from "lucide-react";
import {
  colourForSubject,
  diffDaysISO,
  formatDateFull,
  parseISODate,
  todayISO,
  uid,
  type Exam,
} from "../lib/study";

/* ------------------------------------------------------------------ */
/* Focus timer — finish a sprint and it pre-fills the study log        */
/* ------------------------------------------------------------------ */

const PRESETS = [15, 25, 45];

export function FocusTimer({
  subjects,
  onFinish,
  onToast,
}: {
  subjects: string[];
  onFinish: (subject: string, minutes: number) => void;
  onToast: (message: string) => void;
}) {
  const [subject, setSubject] = useState("Science");
  const [preset, setPreset] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const endAtRef = useRef<number | null>(null);

  const totalSeconds = preset * 60;
  const elapsedSeconds = totalSeconds - secondsLeft;
  const elapsedMinutes = Math.max(0, Math.ceil(elapsedSeconds / 60));

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      if (endAtRef.current == null) return;
      const remaining = Math.ceil((endAtRef.current - Date.now()) / 1000);
      if (remaining <= 0) {
        setSecondsLeft(0);
        setRunning(false);
        setFinished(true);
        endAtRef.current = null;
        onToast("Sprint complete — nice work! Log it below.");
        try {
          const ctx = new AudioContext();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.value = 880;
          gain.gain.setValueAtTime(0.12, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
          osc.connect(gain).connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.7);
        } catch {
          /* sound is a nicety, never a blocker */
        }
      } else {
        setSecondsLeft(remaining);
      }
    };
    const id = window.setInterval(tick, 200);
    tick();
    return () => window.clearInterval(id);
  }, [running, onToast]);

  function choosePreset(minutes: number) {
    setPreset(minutes);
    setSecondsLeft(minutes * 60);
    setRunning(false);
    setFinished(false);
    endAtRef.current = null;
  }

  function toggle() {
    if (running) {
      setRunning(false);
      endAtRef.current = null;
      return;
    }
    const from = secondsLeft === 0 ? totalSeconds : secondsLeft;
    if (secondsLeft === 0) setSecondsLeft(totalSeconds);
    setFinished(false);
    endAtRef.current = Date.now() + from * 1000;
    setRunning(true);
  }

  function reset() {
    setRunning(false);
    setFinished(false);
    setSecondsLeft(totalSeconds);
    endAtRef.current = null;
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");
  const circumference = 2 * Math.PI * 62;
  const progress = totalSeconds === 0 ? 0 : elapsedSeconds / totalSeconds;

  return (
    <section className="card flex flex-col p-5 sm:p-6" aria-label="Focus timer">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 font-display text-xl font-bold">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-pine text-mustard">
            <Timer className="h-5 w-5" />
          </span>
          Focus timer
        </h3>
        <span className="rounded-full bg-highlight px-2.5 py-1 text-[11px] font-bold tracking-wide text-ink/70 uppercase">
          Bonus
        </span>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-faded">
        Sprint on one subject, then send the minutes straight to your log — no
        guessing how long you studied.
      </p>

      <div className="relative mx-auto mt-5 h-40 w-40">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
          <circle cx="70" cy="70" r="62" fill="none" stroke="rgba(246, 241, 229, 0.14)" strokeWidth="10" />
          <circle
            cx="70"
            cy="70"
            r="62"
            fill="none"
            stroke={finished ? "#0E7C6B" : "#F2B63F"}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - progress)}
            className="transition-[stroke-dashoffset] duration-300 ease-linear"
          />
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="font-mono text-4xl font-medium tabular-nums">
              {mm}:{ss}
            </div>
            <div className="mt-0.5 text-xs font-semibold tracking-wide text-faded uppercase">
              {finished ? "Sprint done" : running ? "Stay with it" : elapsedSeconds ? "Paused" : "Ready"}
            </div>
          </div>
        </div>
      </div>

      <label className="mt-5 block text-xs font-bold tracking-wide text-faded uppercase" htmlFor="timer-subject">
        Subject
      </label>
      <select
        id="timer-subject"
        className="input mt-1.5"
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
      >
        {subjects.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>

      <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Timer length">
        {PRESETS.map((minutes) => (
          <button
            key={minutes}
            type="button"
            onClick={() => choosePreset(minutes)}
            className={`min-h-11 rounded-xl border-[1.5px] text-sm font-bold transition ${
              preset === minutes
                ? "border-mustard bg-mustard text-[#08090c]"
                : "border-line bg-transparent text-ink hover:border-mustard/50"
            }`}
          >
            {minutes} min
          </button>
        ))}
      </div>

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={toggle}
          className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-coral px-4 font-bold text-white shadow-[3px_3px_0_rgba(0,0,0,0.6)] transition active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
        >
          {running ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
          {running ? "Pause" : secondsLeft === 0 ? "Sprint again" : elapsedSeconds ? "Keep going" : "Start sprint"}
        </button>
        <button
          type="button"
          onClick={reset}
          aria-label="Reset timer"
          className="grid min-h-12 w-12 place-items-center rounded-xl border-[1.5px] border-line bg-transparent text-ink transition hover:border-mustard/50"
        >
          <RotateCcw className="h-5 w-5" />
        </button>
      </div>

      <button
        type="button"
        disabled={elapsedSeconds === 0}
        onClick={() => {
          onFinish(subject, Math.max(1, elapsedMinutes));
          reset();
        }}
        className="mt-2.5 flex min-h-12 items-center justify-center gap-2 rounded-xl border-[1.5px] border-mustard/40 bg-transparent font-bold text-mustard transition enabled:hover:bg-mustard enabled:hover:text-[#08090c] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Check className="h-5 w-5" />
        {elapsedSeconds === 0 ? "Finish & add to log" : `Finish & log ${Math.max(1, elapsedMinutes)} min of ${subject}`}
      </button>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Exam countdown                                                      */
/* ------------------------------------------------------------------ */

export function ExamCountdown({
  exams,
  subjects,
  onAdd,
  onDelete,
  embedded = false,
}: {
  exams: Exam[];
  subjects: string[];
  onAdd: (exam: Exam) => void;
  onDelete: (id: string) => void;
  embedded?: boolean;
}) {
  const today = todayISO();
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState(subjects[0] ?? "Maths");
  const [date, setDate] = useState("");
  const [error, setError] = useState("");

  const sorted = [...exams].sort((a, b) => {
    const da = diffDaysISO(today, a.date);
    const db = diffDaysISO(today, b.date);
    if (da >= 0 && db < 0) return -1;
    if (da < 0 && db >= 0) return 1;
    return a.date.localeCompare(b.date);
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Give the exam a name, like “Science unit test”.");
      return;
    }
    if (!parseISODate(date)) {
      setError("Pick a real calendar date for the exam.");
      return;
    }
    if (date < today) {
      setError("That date has already passed — pick the upcoming exam date.");
      return;
    }
    onAdd({ id: uid(), title: title.trim(), subject, date });
    setTitle("");
    setDate("");
    setError("");
  }

  return (
    <section
      className={embedded ? "flex flex-col" : "card flex flex-col p-5 sm:p-6"}
      aria-label="Exam countdown"
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 font-display text-xl font-bold">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-coral text-white">
            <CalendarClock className="h-5 w-5" />
          </span>
          Exam countdown
        </h3>
        <span className="rounded-full bg-highlight px-2.5 py-1 text-[11px] font-bold tracking-wide text-ink/70 uppercase">
          Bonus
        </span>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-faded">
        Deadlines you can see are deadlines you can plan for.
      </p>

      <ul className="mt-4 flex-1 space-y-2.5">
        {sorted.length === 0 && (
          <li className="rounded-xl border-[1.5px] border-dashed border-line px-4 py-6 text-center text-sm text-faded">
            No exams yet. Add the next one below and the countdown starts here.
          </li>
        )}
        {sorted.map((exam) => {
          const days = diffDaysISO(today, exam.date);
          const colour = colourForSubject(exam.subject);
          const urgency =
            days < 0
              ? "bg-cream text-faded"
              : days <= 3
                ? "bg-coral text-white"
                : days <= 7
                  ? "bg-mustard text-ink"
                  : "bg-pine text-ink";
          return (
            <li
              key={exam.id}
              className="flex items-center gap-3 rounded-2xl border border-line bg-transparent p-3"
            >
              <div className={`grid h-14 w-14 shrink-0 place-items-center rounded-xl text-center ${urgency}`}>
                <div>
                  <div className="font-display text-xl leading-none font-black">
                    {days < 0 ? "✓" : days === 0 ? "!" : days}
                  </div>
                  <div className="mt-1 text-[10px] leading-none font-bold tracking-wide uppercase">
                    {days < 0 ? "done" : days === 0 ? "today" : days === 1 ? "day" : "days"}
                  </div>
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{exam.title}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-faded">
                  <span
                    className="rounded-full px-2 py-0.5 font-bold"
                    style={{ background: colour.soft, color: colour.ink }}
                  >
                    {exam.subject}
                  </span>
                  {formatDateFull(exam.date)}
                </p>
                <p className="mt-1 text-xs font-semibold text-faded">
                  {days < 0
                    ? "This one's behind you."
                    : days === 0
                      ? "It's today — light revision only. You've got this."
                      : days <= 7
                        ? "Final week: past papers and weak topics only."
                        : "Plenty of time for steady, small sessions."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onDelete(exam.id)}
                aria-label={`Remove ${exam.title}`}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-faded transition hover:bg-[#e85d3f]/15 hover:text-coral"
              >
                <Trash2 className="h-4.5 w-4.5" />
              </button>
            </li>
          );
        })}
      </ul>

      <form onSubmit={submit} className="tear-line mt-5 pt-4" noValidate>
        <p className="text-xs font-bold tracking-wide text-faded uppercase">Add an exam</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <input
            className="input sm:col-span-2"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Science unit test"
            aria-label="Exam name"
            maxLength={60}
          />
          <select
            className="input"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            aria-label="Exam subject"
          >
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <input
            type="date"
            className="input"
            value={date}
            min={today}
            onChange={(e) => setDate(e.target.value)}
            aria-label="Exam date"
          />
        </div>
        {error && (
          <p className="mt-2 text-sm font-semibold text-[#fca5a5]" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-mustard font-bold text-[#08090c] transition hover:bg-[#f7c55f]"
        >
          <Plus className="h-5 w-5" /> Add countdown
        </button>
      </form>
    </section>
  );
}
