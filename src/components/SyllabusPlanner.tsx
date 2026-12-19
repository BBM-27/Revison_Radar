import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock3,
  FileUp,
  Loader2,
  Plus,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import {
  colourForSubject,
  diffDaysISO,
  formatDateFull,
  formatMinutes,
  parseISODate,
  todayISO,
  uid,
  type Exam,
  type StudyEntry,
  type SubjectStat,
} from "../lib/study";
import { SubjectDumpling } from "./SubjectDumpling";

export type DifficultyLevel = "Hard" | "Medium" | "Easy";

export interface SyllabusChapter {
  id: string;
  name: string;
  difficulty: DifficultyLevel;
  recommendedMinutes: number;
  notes: string;
  completed: boolean;
}

export interface SyllabusSubject {
  name: string;
  difficulty: DifficultyLevel;
  estimatedHours: number;
  chapters: SyllabusChapter[];
}

export interface RoutineSuggestion {
  title: string;
  schedule: string;
  focus: string;
}

export interface SyllabusPlan {
  id: string;
  examId?: string;
  examTitle: string;
  examDate: string;
  fileName?: string;
  createdAt: number;
  summary: string;
  subjects: SyllabusSubject[];
  routineSuggestions: RoutineSuggestion[];
}

const STORAGE_KEY = "revision-radar-syllabus-plans-v1";
const MAX_FILE_BYTES = 4 * 1024 * 1024; // 4 MB

function normalizeDifficulty(value: unknown): DifficultyLevel {
  const s = String(value || "").toLowerCase();
  if (s.includes("hard")) return "Hard";
  if (s.includes("easy")) return "Easy";
  return "Medium";
}

function difficultyBadgeClass(level: DifficultyLevel): string {
  if (level === "Hard") return "border-[#e85d3f]/40 bg-[#e85d3f]/15 text-[#fca5a5]";
  if (level === "Easy") return "border-[#0e8a6d]/40 bg-[#0e8a6d]/15 text-[#6ee7b7]";
  return "border-[#f2b63f]/40 bg-[#f2b63f]/15 text-[#fde68a]";
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

function loadPlans(): SyllabusPlan[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function SyllabusPlanner({
  studentName,
  exams,
  subjects,
  entries,
  weekMinutes,
  goalMinutes,
  streak,
  weakest,
  neglected,
  onAddExam,
  onDeleteExam,
  onSyllabusCreated,
  onPrefill,
  onToast,
  embedded = false,
}: {
  studentName: string;
  exams: Exam[];
  subjects: string[];
  entries: StudyEntry[];
  weekMinutes: number;
  goalMinutes: number;
  streak: number;
  weakest: SubjectStat | null;
  neglected: { subject: string; daysSince: number }[];
  onAddExam: (exam: Exam) => void;
  onDeleteExam: (id: string) => void;
  onSyllabusCreated?: (plan: SyllabusPlan) => void;
  onPrefill: (subject: string, minutes?: number, topic?: string) => void;
  onToast: (message: string) => void;
  embedded?: boolean;
}) {
  const today = todayISO();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [plans, setPlans] = useState<SyllabusPlan[]>(loadPlans);
  const [selectedPlanId, setSelectedPlanId] = useState<string>(() => loadPlans()[0]?.id ?? "");

  // Shared Exam + Syllabus form state
  const [examTitle, setExamTitle] = useState("");
  const [examSubject, setExamSubject] = useState(subjects[0] ?? "Maths");
  const [examDate, setExamDate] = useState("");
  const [attachingToExamId, setAttachingToExamId] = useState<string | null>(null);
  const [syllabusText, setSyllabusText] = useState("");
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    mimeType: string;
    base64?: string;
    text?: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(plans));
    } catch {
      /* ignore quota errors */
    }
  }, [plans]);

  const sortedExams = useMemo(() => {
    return [...exams].sort((a, b) => {
      const da = diffDaysISO(today, a.date);
      const db = diffDaysISO(today, b.date);
      if (da >= 0 && db < 0) return -1;
      if (da < 0 && db >= 0) return 1;
      return a.date.localeCompare(b.date);
    });
  }, [exams, today]);

  const activePlan = useMemo(
    () => plans.find((p) => p.id === selectedPlanId) ?? plans[0] ?? null,
    [plans, selectedPlanId],
  );

  function findPlanForExam(exam: Exam): SyllabusPlan | undefined {
    return plans.find(
      (p) =>
        p.examId === exam.id ||
        (p.examTitle.toLowerCase() === exam.title.toLowerCase() && p.examDate === exam.date),
    );
  }

  function startAttachSyllabus(exam: Exam) {
    setAttachingToExamId(exam.id);
    setExamTitle(exam.title);
    setExamSubject(exam.subject);
    setExamDate(exam.date);
    setError("");
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");

    if (file.size > MAX_FILE_BYTES) {
      setError("File is larger than 4 MB. Please upload a smaller PDF/image or paste the text.");
      return;
    }

    const isTextFile =
      file.type.startsWith("text/") ||
      /\.(txt|md|csv|json)$/i.test(file.name);

    try {
      if (isTextFile) {
        const text = await file.text();
        setSelectedFile({ name: file.name, mimeType: file.type || "text/plain", text });
        if (!syllabusText.trim()) {
          setSyllabusText(text.slice(0, 12000));
        }
      } else {
        const base64 = await fileToBase64(file);
        setSelectedFile({
          name: file.name,
          mimeType: file.type || "application/pdf",
          base64,
        });
      }
    } catch {
      setError("Could not read that file. Try another file or paste the syllabus text.");
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");

    const cleanTitle = examTitle.trim();
    if (!cleanTitle) {
      setError("Give the exam a name, like “Science unit test”.");
      return;
    }
    if (!parseISODate(examDate)) {
      setError("Pick a real calendar date for the exam.");
      return;
    }
    if (examDate < today) {
      setError("That date has already passed — pick today or a future exam date.");
      return;
    }

    const textPayload = syllabusText.trim() || selectedFile?.text?.trim() || "";
    const hasSyllabus = Boolean(textPayload || selectedFile?.base64);

    // 1. Add to Exam Countdown if not attaching to an already-saved exam
    let targetExamId = attachingToExamId;
    if (!targetExamId) {
      const existing = exams.find(
        (ex) => ex.title.toLowerCase() === cleanTitle.toLowerCase() && ex.date === examDate,
      );
      if (existing) {
        targetExamId = existing.id;
      } else {
        const newExam: Exam = {
          id: uid(),
          title: cleanTitle,
          subject: examSubject || subjects[0] || "Maths",
          date: examDate,
        };
        targetExamId = newExam.id;
        onAddExam(newExam);
      }
    }

    // If no syllabus was provided, we're done after adding the exam countdown!
    if (!hasSyllabus) {
      setExamTitle("");
      setExamDate("");
      setAttachingToExamId(null);
      return;
    }

    // 2. Analyze syllabus with AI and link it to the exam
    const daysRemaining = Math.max(1, diffDaysISO(today, examDate));
    setLoading(true);
    try {
      const response = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "analyze_syllabus",
          examTitle: cleanTitle,
          examDate,
          today,
          daysRemaining,
          syllabusText: textPayload,
          fileBase64: selectedFile?.base64 || "",
          fileMimeType: selectedFile?.mimeType || "",
          studentName,
          weekMinutes,
          goalMinutes,
          streak,
          weakest,
          neglected,
          exams,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data?.plan) {
        setError(data?.error || "Could not analyze syllabus right now.");
        return;
      }

      const rawPlan = data.plan;
      const parsedSubjects: SyllabusSubject[] = Array.isArray(rawPlan.subjects)
        ? rawPlan.subjects.map((sub: Record<string, unknown>) => {
            const chapters: SyllabusChapter[] = Array.isArray(sub.chapters)
              ? sub.chapters.map((ch: Record<string, unknown>) => ({
                  id: uid(),
                  name: String(ch.name || "Untitled chapter").trim(),
                  difficulty: normalizeDifficulty(ch.difficulty),
                  recommendedMinutes: Math.max(15, Number(ch.recommendedMinutes) || 45),
                  notes: String(ch.notes || "").trim(),
                  completed: false,
                }))
              : [];
            const totalHours =
              Number(sub.estimatedHours) ||
              Math.round((chapters.reduce((s, c) => s + c.recommendedMinutes, 0) / 60) * 10) / 10;
            return {
              name: String(sub.name || "General").trim(),
              difficulty: normalizeDifficulty(sub.difficulty),
              estimatedHours: totalHours,
              chapters,
            };
          })
        : [];

      if (parsedSubjects.length === 0) {
        setError("AI could not find any subjects or chapters in that syllabus. Try pasting clearer text.");
        return;
      }

      const routineSuggestions: RoutineSuggestion[] = Array.isArray(rawPlan.routineSuggestions)
        ? rawPlan.routineSuggestions.map((r: Record<string, unknown>) => ({
            title: String(r.title || "Study block").trim(),
            schedule: String(r.schedule || "").trim(),
            focus: String(r.focus || "").trim(),
          }))
        : [];

      const newPlan: SyllabusPlan = {
        id: uid(),
        examId: targetExamId,
        examTitle: cleanTitle,
        examDate,
        fileName: selectedFile?.name,
        createdAt: Date.now(),
        summary: String(rawPlan.summary || `Syllabus mapped for ${cleanTitle}.`).trim(),
        subjects: parsedSubjects,
        routineSuggestions,
      };

      setPlans((prev) => [newPlan, ...prev]);
      setSelectedPlanId(newPlan.id);
      onSyllabusCreated?.(newPlan);
      setExamTitle("");
      setExamDate("");
      setAttachingToExamId(null);
      setSyllabusText("");
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      onToast(`Syllabus mapped for ${cleanTitle} (${parsedSubjects.length} subjects).`);
    } catch {
      setError("Network error while analyzing syllabus.");
    } finally {
      setLoading(false);
    }
  }

  function toggleChapter(planId: string, subjectIndex: number, chapterId: string) {
    setPlans((prev) =>
      prev.map((plan) => {
        if (plan.id !== planId) return plan;
        return {
          ...plan,
          subjects: plan.subjects.map((sub, idx) => {
            if (idx !== subjectIndex) return sub;
            return {
              ...sub,
              chapters: sub.chapters.map((ch) =>
                ch.id === chapterId ? { ...ch, completed: !ch.completed } : ch,
              ),
            };
          }),
        };
      }),
    );
  }

  function deletePlan(planId: string) {
    setPlans((prev) => {
      const next = prev.filter((p) => p.id !== planId);
      if (selectedPlanId === planId) {
        setSelectedPlanId(next[0]?.id ?? "");
      }
      return next;
    });
  }

  const planMetrics = useMemo(() => {
    if (!activePlan) return null;
    const allChapters = activePlan.subjects.flatMap((s) => s.chapters);
    const totalChapters = allChapters.length;
    const completedChapters = allChapters.filter((c) => c.completed).length;
    const totalRecommendedMinutes = allChapters.reduce((sum, c) => sum + c.recommendedMinutes, 0);
    const completedRecommendedMinutes = allChapters
      .filter((c) => c.completed)
      .reduce((sum, c) => sum + c.recommendedMinutes, 0);
    const remainingMinutes = Math.max(0, totalRecommendedMinutes - completedRecommendedMinutes);
    const daysRemaining = Math.max(1, diffDaysISO(today, activePlan.examDate));
    const dailyPaceMinutes = Math.ceil(remainingMinutes / daysRemaining);

    const subjectNamesLower = new Set(activePlan.subjects.map((s) => s.name.toLowerCase()));
    const loggedMatchingMinutes = entries
      .filter(
        (e) =>
          e.createdAt >= activePlan.createdAt - 86400000 &&
          subjectNamesLower.has(e.subject.toLowerCase()),
      )
      .reduce((sum, e) => sum + e.minutes, 0);

    const progressPct = totalChapters
      ? Math.round((completedChapters / totalChapters) * 100)
      : 0;

    return {
      totalChapters,
      completedChapters,
      totalRecommendedMinutes,
      completedRecommendedMinutes,
      remainingMinutes,
      daysRemaining,
      dailyPaceMinutes,
      loggedMatchingMinutes,
      progressPct,
    };
  }, [activePlan, entries, today]);

  const hasSyllabusInput = Boolean(
    syllabusText.trim() || selectedFile?.text?.trim() || selectedFile?.base64,
  );

  return (
    <section
      className={embedded ? "" : "card mt-6 p-5 sm:p-6"}
      aria-label="Exam countdown and syllabus planner"
    >
      {/* Exam Countdown List */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.16em] text-coral uppercase">
              <CalendarClock className="h-4 w-4" /> Exam Countdown &amp; Syllabus
            </p>
            <p className="mt-1 text-sm text-faded">
              Add an exam once — track its countdown and optionally attach a syllabus for AI chapter
              notes, difficulty estimates, and routine planning.
            </p>
          </div>
        </div>

        <ul className="mt-4 space-y-2.5">
          {sortedExams.length === 0 && (
            <li className="rounded-xl border-[1.5px] border-dashed border-line px-4 py-5 text-center text-sm text-faded">
              No exams yet. Add one below to start its countdown and optional syllabus plan.
            </li>
          )}
          {sortedExams.map((exam) => {
            const days = diffDaysISO(today, exam.date);
            const colour = colourForSubject(exam.subject);
            const linkedPlan = findPlanForExam(exam);
            const urgency =
              days < 0
                ? "bg-cream text-faded"
                : days <= 3
                  ? "bg-coral text-white"
                  : days <= 7
                    ? "bg-mustard text-[#08090c]"
                    : "bg-pine text-ink";
            return (
              <li
                key={exam.id}
                className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-transparent p-3"
              >
                <div className={`grid h-13 w-13 shrink-0 place-items-center rounded-xl text-center ${urgency}`}>
                  <div>
                    <div className="font-display text-lg leading-none font-black">
                      {days < 0 ? "✓" : days === 0 ? "!" : days}
                    </div>
                    <div className="mt-1 text-[10px] leading-none font-bold tracking-wide uppercase">
                      {days < 0 ? "done" : days === 0 ? "today" : days === 1 ? "day" : "days"}
                    </div>
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-ink">{exam.title}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-faded">
                    <span
                      className="rounded-full px-2 py-0.5 font-bold"
                      style={{ background: colour.soft, color: colour.ink }}
                    >
                      {exam.subject}
                    </span>
                    <span>{formatDateFull(exam.date)}</span>
                    <span>
                      ·{" "}
                      {days < 0
                        ? "Completed"
                        : days === 0
                          ? "Today — light revision only"
                          : days <= 7
                            ? "Final week: past papers & weak topics"
                            : "Steady daily sessions"}
                    </span>
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {linkedPlan ? (
                    <button
                      type="button"
                      onClick={() => setSelectedPlanId(linkedPlan.id)}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                        activePlan?.id === linkedPlan.id
                          ? "border-mustard bg-mustard/15 text-mustard"
                          : "border-line text-ink hover:border-mustard"
                      }`}
                    >
                      <BookOpen className="h-3.5 w-3.5" /> View Plan
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => startAttachSyllabus(exam)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-line px-3 text-xs font-bold text-faded transition hover:border-mustard hover:text-mustard"
                    >
                      <FileUp className="h-3.5 w-3.5" /> Attach Syllabus
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onDeleteExam(exam.id)}
                    aria-label={`Remove ${exam.title}`}
                    className="grid h-9 w-9 place-items-center rounded-xl text-faded transition hover:bg-[#e85d3f]/15 hover:text-coral"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Unified Add Exam & Upload Syllabus Form */}
      <form
        onSubmit={handleSubmit}
        className="mt-5 rounded-2xl border border-line bg-transparent p-4 sm:p-5"
        noValidate
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-display text-base font-bold text-ink">
            {attachingToExamId
              ? `Attach syllabus to "${examTitle}"`
              : "Add exam & optional syllabus"}
          </h4>
          {attachingToExamId && (
            <button
              type="button"
              onClick={() => {
                setAttachingToExamId(null);
                setExamTitle("");
                setExamDate("");
              }}
              className="text-xs font-bold text-faded hover:text-ink"
            >
              Cancel attach
            </button>
          )}
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="text-xs font-bold tracking-wider text-faded uppercase">
              Exam name *
            </span>
            <input
              type="text"
              value={examTitle}
              onChange={(e) => setExamTitle(e.target.value)}
              disabled={Boolean(attachingToExamId)}
              placeholder="e.g. Mid-Term Finals"
              className="mt-1.5 min-h-11 w-full rounded-xl border border-line bg-transparent px-3 text-sm font-semibold text-ink placeholder:text-faded/60 focus:border-mustard focus:outline-none disabled:opacity-60"
            />
          </label>

          <label className="block">
            <span className="text-xs font-bold tracking-wider text-faded uppercase">
              Primary subject
            </span>
            <select
              value={examSubject}
              onChange={(e) => setExamSubject(e.target.value)}
              disabled={Boolean(attachingToExamId)}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-line bg-[#0c0e14] px-3 text-sm font-semibold text-ink focus:border-mustard focus:outline-none disabled:opacity-60"
            >
              {subjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-bold tracking-wider text-faded uppercase">
              Exam date *
            </span>
            <input
              type="date"
              min={today}
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              disabled={Boolean(attachingToExamId)}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-line bg-transparent px-3 text-sm font-semibold text-ink focus:border-mustard focus:outline-none disabled:opacity-60"
            />
          </label>
        </div>

        <div className="mt-4 grid gap-3 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <span className="text-xs font-bold tracking-wider text-faded uppercase">
              Syllabus file (optional)
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.csv,.pdf,image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-1.5 flex min-h-24 w-full flex-col items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-line px-4 py-3 text-center transition hover:border-mustard hover:bg-mustard/5"
            >
              <FileUp className="h-5 w-5 text-mustard" />
              <span className="text-sm font-bold text-ink">
                {selectedFile ? selectedFile.name : "Upload PDF, image, or .txt"}
              </span>
              <span className="text-xs text-faded">Max 4 MB · or paste chapters on the right</span>
            </button>
          </div>

          <label className="block lg:col-span-7">
            <span className="text-xs font-bold tracking-wider text-faded uppercase">
              Or paste syllabus chapters (optional)
            </span>
            <textarea
              rows={4}
              value={syllabusText}
              onChange={(e) => setSyllabusText(e.target.value)}
              placeholder="Leave blank to just add the exam countdown, or paste chapters:&#10;Physics: Electrostatics, Thermodynamics&#10;Maths: Calculus, Vectors"
              className="mt-1.5 w-full rounded-xl border border-line bg-transparent p-3 text-sm text-ink placeholder:text-faded/60 focus:border-mustard focus:outline-none"
            />
          </label>
        </div>

        {error && (
          <p className="mt-3 rounded-xl border border-[#e85d3f]/40 bg-[#e85d3f]/10 px-3.5 py-2 text-xs font-semibold text-[#fca5a5]">
            {error}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-faded">
            {hasSyllabusInput
              ? "AI will extract subjects, chapters, difficulty & practice times."
              : "Add exam now — you can always attach a syllabus later."}
          </p>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-mustard px-5 text-sm font-bold text-[#08090c] transition hover:brightness-105 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Analyzing syllabus…
              </>
            ) : hasSyllabusInput ? (
              <>
                <Sparkles className="h-4 w-4" /> Save Exam &amp; Analyze Syllabus
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" /> Add Exam Countdown
              </>
            )}
          </button>
        </div>
      </form>

      {/* Saved Syllabus Plans Switcher */}
      {plans.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {plans.map((plan) => {
            const active = activePlan?.id === plan.id;
            return (
              <div
                key={plan.id}
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? "border-mustard bg-mustard/15 text-mustard"
                    : "border-line text-faded hover:text-ink"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedPlanId(plan.id)}
                  className="text-left"
                >
                  {plan.examTitle} · {plan.examDate}
                </button>
                <button
                  type="button"
                  onClick={() => deletePlan(plan.id)}
                  aria-label={`Delete ${plan.examTitle} plan`}
                  className="ml-1 rounded-full p-0.5 text-faded hover:text-coral"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Active Plan Dashboard */}
      {activePlan && planMetrics && (
        <div className="mt-5 space-y-5">
          {/* Exam Goal Progress Banner */}
          <div className="rounded-2xl border border-line bg-transparent p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Target className="h-4.5 w-4.5 text-mustard" />
                  <h4 className="font-display text-lg font-bold">{activePlan.examTitle}</h4>
                  <span className="rounded-full border border-line px-2.5 py-0.5 text-[11px] font-bold text-faded">
                    <CalendarClock className="mr-1 inline h-3 w-3" />
                    {formatDateFull(activePlan.examDate)} ({planMetrics.daysRemaining}d left)
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-faded">{activePlan.summary}</p>
              </div>

              <div className="text-right">
                <p className="font-display text-2xl font-black text-mustard">
                  {planMetrics.progressPct}%
                </p>
                <p className="text-[11px] font-bold tracking-wide text-faded uppercase">
                  Exam Goal
                </p>
              </div>
            </div>

            <div className="mt-3 h-3 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-mustard transition-all duration-500"
                style={{ width: `${Math.max(planMetrics.progressPct, 2)}%` }}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs font-semibold text-faded">
              <span>
                <strong className="text-ink">
                  {planMetrics.completedChapters}/{planMetrics.totalChapters}
                </strong>{" "}
                chapters completed
              </span>
              <span>
                <strong className="text-ink">
                  {formatMinutes(planMetrics.remainingMinutes)}
                </strong>{" "}
                practice remaining (of {formatMinutes(planMetrics.totalRecommendedMinutes)})
              </span>
              <span>
                Recommended pace:{" "}
                <strong className="text-mustard">
                  {formatMinutes(planMetrics.dailyPaceMinutes)}/day
                </strong>
              </span>
              <span>
                Logged since upload:{" "}
                <strong className="text-ink">
                  {formatMinutes(planMetrics.loggedMatchingMinutes)}
                </strong>
              </span>
            </div>
          </div>

          {/* Subjects & Dedicated Chapters */}
          <div className="grid gap-4 md:grid-cols-2">
            {activePlan.subjects.map((sub, subIdx) => {
              const colour = colourForSubject(sub.name);
              const doneCount = sub.chapters.filter((c) => c.completed).length;
              const subMinutes = sub.chapters.reduce((s, c) => s + c.recommendedMinutes, 0);
              return (
                <div
                  key={`${sub.name}-${subIdx}`}
                  className="rounded-2xl border border-line bg-transparent p-4"
                  style={{ borderTop: `3px solid ${colour.solid}` }}
                >
                  <div className="flex items-center gap-3">
                    <SubjectDumpling subject={sub.name} size={34} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h5 className="truncate font-display text-base font-bold text-ink">
                          {sub.name}
                        </h5>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${difficultyBadgeClass(
                            sub.difficulty,
                          )}`}
                        >
                          {sub.difficulty}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-faded">
                        {doneCount}/{sub.chapters.length} chapters · {formatMinutes(subMinutes)} total
                      </p>
                    </div>
                  </div>

                  <ul className="mt-3.5 space-y-2">
                    {sub.chapters.map((ch) => (
                      <li
                        key={ch.id}
                        className={`rounded-xl border border-line p-2.5 transition ${
                          ch.completed ? "opacity-65" : ""
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <button
                            type="button"
                            onClick={() => toggleChapter(activePlan.id, subIdx, ch.id)}
                            aria-label={`Mark ${ch.name} as ${ch.completed ? "incomplete" : "complete"}`}
                            className="mt-0.5 shrink-0 text-mustard transition hover:scale-110"
                          >
                            {ch.completed ? (
                              <CheckCircle2 className="h-4.5 w-4.5 text-[#34d399]" />
                            ) : (
                              <Circle className="h-4.5 w-4.5 text-faded" />
                            )}
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`text-sm font-bold ${
                                  ch.completed ? "line-through text-faded" : "text-ink"
                                }`}
                              >
                                {ch.name}
                              </span>
                              <span
                                className={`rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${difficultyBadgeClass(
                                  ch.difficulty,
                                )}`}
                              >
                                {ch.difficulty}
                              </span>
                            </div>
                            {ch.notes && (
                              <p className="mt-0.5 text-xs leading-relaxed text-faded">{ch.notes}</p>
                            )}
                          </div>

                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-ink whitespace-nowrap">
                              <Clock3 className="h-3 w-3 text-faded" />
                              {formatMinutes(ch.recommendedMinutes)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onPrefill(sub.name, Math.min(90, ch.recommendedMinutes), ch.name)
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-0.5 text-[11px] font-bold text-ink transition hover:border-mustard hover:bg-mustard hover:text-[#08090c]"
                            >
                              <Plus className="h-3 w-3" /> Log
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>

          {/* Suggested New Routine */}
          {activePlan.routineSuggestions.length > 0 && (
            <div className="rounded-2xl border border-line bg-transparent p-4 sm:p-5">
              <h4 className="flex items-center gap-2 font-display text-lg font-bold text-ink">
                <Sparkles className="h-4.5 w-4.5 text-mustard" />
                Suggested new routine
              </h4>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {activePlan.routineSuggestions.map((item, idx) => (
                  <div key={idx} className="rounded-xl border border-line bg-transparent p-3.5">
                    <p className="font-bold text-ink">{item.title}</p>
                    {item.schedule && (
                      <p className="mt-1 text-xs font-bold text-mustard">{item.schedule}</p>
                    )}
                    <p className="mt-1.5 text-xs leading-relaxed text-faded">{item.focus}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
