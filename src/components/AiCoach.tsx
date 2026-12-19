import { useEffect, useState, type FormEvent } from "react";
import { ListTodo, Loader2, Mic, Send, Sparkles, Volume2, VolumeX } from "lucide-react";
import { diffDaysISO, formatMinutesLong, todayISO, uid, type Exam, type SubjectStat } from "../lib/study";
import { stopSpeaking } from "../lib/speech";
import { useHoldToTalk } from "../lib/useHoldToTalk";
import { RichMessage } from "./RichMessage";
import type { SyllabusChapter, SyllabusPlan, SyllabusSubject } from "./SyllabusPlanner";

interface NeglectedItem {
  subject: string;
  daysSince: number;
  lastTopic: string;
}

interface AiCoachProps {
  studentName: string;
  weekMinutes: number;
  goalMinutes: number;
  streak: number;
  weakest: SubjectStat | null;
  neglected: NeglectedItem[];
  exams: Exam[];
  onPrefill: (subject: string, minutes?: number, topic?: string) => void;
  onSyllabusCreated?: (plan: SyllabusPlan) => void;
  embedded?: boolean;
}

const QUICK_PROMPTS = [
  "What should I revise today?",
  "How do I hit my weekly goal?",
  "How do I fix my weakest subject?",
];

function buildLocalFallback(props: AiCoachProps, question: string): string {
  const { studentName, weekMinutes, goalMinutes, streak, weakest, neglected, exams } = props;
  const remaining = Math.max(0, goalMinutes - weekMinutes);
  const name = studentName || "there";
  const q = question.toLowerCase();

  const lines: string[] = [];

  if (q.includes("goal") || q.includes("target") || q.includes("hour")) {
    if (remaining === 0) {
      lines.push(`You've already reached your ${formatMinutesLong(goalMinutes)} weekly goal, ${name}.`);
    } else {
      const perDay = Math.max(10, Math.ceil(remaining / 7 / 5) * 5);
      lines.push(
        `You are ${formatMinutesLong(remaining)} short of your ${formatMinutesLong(goalMinutes)} target — about ${perDay} minutes per day keeps you on pace.`,
      );
    }
  }

  if (neglected.length > 0) {
    const first = neglected[0];
    lines.push(
      `Priority revisit: ${first.subject} hasn't been studied for ${first.daysSince} days${first.lastTopic ? ` (last topic: "${first.lastTopic}")` : ""}. Do a 25-minute recall sprint today.`,
    );
  }

  if (weakest) {
    lines.push(
      `Weakest area: ${weakest.subject} (strength ${weakest.lowestConfidence}/5). Work through 3–5 practice problems before moving on.`,
    );
  }

  if (exams.length > 0) {
    lines.push(`Upcoming exam on your radar: ${exams[0].title} (${exams[0].subject}) on ${exams[0].date}.`);
  }

  if (lines.length === 0) {
    lines.push(
      streak > 0
        ? `Your ${streak}-day streak is active. Log a 25-minute session on any subject to keep momentum going.`
        : "Log your first 25-minute study session so I can tailor advice to your subjects.",
    );
  }

  return lines.join("\n\n");
}

export function AiCoach(props: AiCoachProps) {
  const [question, setQuestion] = useState("");
  const [reply, setReply] = useState<string | null>(null);
  const [mode, setMode] = useState<"gemini" | "groq" | "local" | null>(null);
  const [loading, setLoading] = useState(false);
  const [muted, setMuted] = useState(false);
  const [taskLoading, setTaskLoading] = useState(false);
  const [taskNotice, setTaskNotice] = useState("");

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  function deliverReply(text: string, sourceMode: "gemini" | "groq" | "local") {
    setReply(text);
    setMode(sourceMode);
    setLoading(false);
  }

  async function askCoach(promptText: string) {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    stopSpeaking();
    setLoading(true);
    setQuestion(trimmed);

    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentName: props.studentName,
          weekMinutes: props.weekMinutes,
          goalMinutes: props.goalMinutes,
          streak: props.streak,
          weakest: props.weakest,
          neglected: props.neglected,
          exams: props.exams,
          question: trimmed,
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as { reply?: string; provider?: "gemini" | "groq" };
        if (data.reply) {
          deliverReply(data.reply, data.provider === "groq" ? "groq" : "gemini");
          return;
        }
      }
    } catch {
      /* Falls back to local data-driven coach when proxy is not running */
    }

    deliverReply(buildLocalFallback(props, trimmed), "local");
  }

  const { listening, processing, micError, setMicError, startHold, stopHold } =
    useHoldToTalk({
      onAudioCaptured: async (audioBase64, mimeType) => {
        const res = await fetch("/api/coach", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "voice_chat",
            audioBase64,
            mimeType,
            studentName: props.studentName,
            weekMinutes: props.weekMinutes,
            goalMinutes: props.goalMinutes,
            streak: props.streak,
            weakest: props.weakest,
            neglected: props.neglected,
            exams: props.exams,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            transcript?: string;
            reply?: string;
            provider?: "gemini" | "groq";
          };
          if (data.transcript) setQuestion(data.transcript);
          if (data.reply) {
            deliverReply(data.reply, data.provider === "groq" ? "groq" : "gemini");
            return;
          }
        }
        setMicError("Could not process voice question. Try again or type below.");
      },
    });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void askCoach(question);
  }

  async function generateTasksFromCoach(textInput: string) {
    const clean = textInput.trim();
    if (!clean || taskLoading) return;
    setTaskLoading(true);
    setTaskNotice("");
    const today = todayISO();
    const upcoming = props.exams.find((e) => e.date >= today);
    const examDate = upcoming?.date || today;
    const examTitle = upcoming?.title || "AI Study Plan";
    const daysRemaining = Math.max(1, upcoming ? diffDaysISO(today, examDate) : 7);

    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "analyze_syllabus",
          examTitle,
          examDate,
          today,
          daysRemaining,
          syllabusText: clean,
          studentName: props.studentName,
          weekMinutes: props.weekMinutes,
          goalMinutes: props.goalMinutes,
          streak: props.streak,
          weakest: props.weakest,
          neglected: props.neglected,
          exams: props.exams,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.plan?.subjects) {
        setTaskNotice(data?.error || "Could not generate tasks from that text.");
        return;
      }
      const parsedSubjects: SyllabusSubject[] = data.plan.subjects.map(
        (sub: Record<string, unknown>) => {
          const chapters: SyllabusChapter[] = Array.isArray(sub.chapters)
            ? sub.chapters.map((ch: Record<string, unknown>) => ({
                id: uid(),
                name: String(ch.name || "Study task").trim(),
                difficulty: String(ch.difficulty || "Medium").toLowerCase().includes("hard")
                  ? "Hard"
                  : String(ch.difficulty || "Medium").toLowerCase().includes("easy")
                    ? "Easy"
                    : "Medium",
                recommendedMinutes: Math.max(15, Number(ch.recommendedMinutes) || 45),
                notes: String(ch.notes || "").trim(),
                completed: false,
              }))
            : [];
          return {
            name: String(sub.name || "General").trim(),
            difficulty: String(sub.difficulty || "Medium").toLowerCase().includes("hard")
              ? "Hard"
              : String(sub.difficulty || "Medium").toLowerCase().includes("easy")
                ? "Easy"
                : "Medium",
            estimatedHours:
              Number(sub.estimatedHours) ||
              Math.round((chapters.reduce((s, c) => s + c.recommendedMinutes, 0) / 60) * 10) / 10,
            chapters,
          };
        },
      );

      const newPlan: SyllabusPlan = {
        id: uid(),
        examId: upcoming?.id,
        examTitle,
        examDate,
        createdAt: Date.now(),
        summary: String(data.plan.summary || `Tasks created from AI Coach.`).trim(),
        subjects: parsedSubjects,
        routineSuggestions: Array.isArray(data.plan.routineSuggestions)
          ? data.plan.routineSuggestions
          : [],
      };
      props.onSyllabusCreated?.(newPlan);
      setTaskNotice(`Added ${parsedSubjects.reduce((s, x) => s + x.chapters.length, 0)} tasks to your Task List.`);
    } catch {
      setTaskNotice("Network error while creating tasks.");
    } finally {
      setTaskLoading(false);
    }
  }

  const targetSubject = props.neglected[0]?.subject ?? props.weakest?.subject;

  return (
    <section
      className={props.embedded ? "" : "card mt-5 p-5 sm:p-6"}
      aria-label="AI study coach"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-mustard text-[#08090c]">
            <Sparkles className="h-5 w-5" />
          </span>
          <div>
            <h3 className="font-display text-xl font-bold">Ask AI Study Coach</h3>
            <p className="text-xs text-faded">
              One-to-one voice & text coach powered by your live stats
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!muted) stopSpeaking();
              setMuted((m) => !m);
            }}
            aria-label={muted ? "Unmute AI voice" : "Mute AI voice"}
            title={muted ? "Unmute AI voice" : "Mute AI voice"}
            className="grid h-9 w-9 place-items-center rounded-lg border border-line bg-transparent text-ink transition hover:border-mustard/50"
          >
            {muted ? <VolumeX className="h-4 w-4 text-faded" /> : <Volume2 className="h-4 w-4 text-mustard" />}
          </button>
          {mode && (
            <span className="rounded-full border border-line bg-transparent px-2.5 py-1 font-mono text-[11px] text-faded">
              {mode === "gemini"
                ? "Gemini 3.5 Flash"
                : mode === "groq"
                  ? "Groq Llama 3.3 70B"
                  : "Local Coach Fallback"}
            </span>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => void askCoach(q)}
            className="min-h-9 rounded-full border border-line bg-transparent px-3.5 text-xs font-semibold text-ink/85 transition hover:border-mustard/50 hover:text-ink disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onPointerDown={() => {
            stopSpeaking();
            void startHold();
          }}
          onPointerUp={stopHold}
          onPointerCancel={stopHold}
          onPointerLeave={stopHold}
          disabled={processing || loading}
          className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold select-none transition ${
            listening
              ? "border-coral bg-coral text-white"
              : "border-line bg-transparent text-ink hover:border-mustard/50"
          }`}
        >
          <Mic className="h-4 w-4 text-mustard" />
          {listening ? "Release" : processing ? "…" : "Hold to talk"}
        </button>
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about your schedule, weak subjects, or exam prep"
          aria-label="Ask AI study coach"
          maxLength={400}
          className="input min-w-0 flex-1"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-mustard px-4 text-sm font-bold text-[#08090c] transition hover:bg-[#f7c55f] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Send className="h-4 w-4" />
          {loading ? "Thinking..." : "Ask"}
        </button>
        {props.onSyllabusCreated && (
          <button
            type="button"
            disabled={taskLoading || !question.trim()}
            onClick={() => void generateTasksFromCoach(question)}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-mustard/50 bg-mustard/15 px-3.5 text-xs font-bold text-mustard transition hover:bg-mustard hover:text-[#08090c] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {taskLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ListTodo className="h-4 w-4" />
            )}
            Create tasks
          </button>
        )}
      </form>

      {taskNotice && (
        <p className="mt-2.5 text-xs font-semibold text-[#6ee7b7]">{taskNotice}</p>
      )}

      {micError && <p className="mt-2.5 text-xs font-semibold text-coral">{micError}</p>}

      {reply && (
        <div className="mt-4 rounded-2xl border border-line bg-transparent p-4 text-sm leading-relaxed text-ink/90">
          <RichMessage text={reply} />
          {targetSubject && (
            <div className="mt-3">
              <button
                type="button"
                onClick={() => props.onPrefill(targetSubject, 25)}
                className="inline-flex min-h-9 items-center rounded-lg border border-mustard/40 px-3 text-xs font-bold text-mustard transition hover:bg-mustard hover:text-[#08090c]"
              >
                Log 25m of {targetSubject}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
