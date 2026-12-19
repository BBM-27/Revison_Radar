import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowRight,
  BarChart3,
  BellRing,
  BookOpen,
  Check,
  Clock3,
  Download,
  Flame,
  Headphones,
  History as HistoryIcon,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  Pencil,
  Plus,
  RefreshCcw,
  Search,
  Sparkles,
  Target,
  Timer,
  Trash2,
  TriangleAlert,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { FocusTimer } from "./components/Bonus";
import { CelestialBackground } from "./components/CelestialBackground";
import { CelestialClock } from "./components/CelestialClock";
import { ChatSidebar } from "./components/ChatSidebar";
import { CursorTrail } from "./components/CursorTrail";
import { ExamAiHub } from "./components/ExamAiHub";
import { LandingScreen } from "./components/LandingScreen";
import { LiveAssistantModal } from "./components/LiveAssistantModal";
import { LogForm, type LogFormState as FormState } from "./components/LogForm";
import { SubjectDumpling } from "./components/SubjectDumpling";
import {
  StudyTaskList,
  TASKS_STORAGE_KEY,
  buildTasksFromSyllabus,
  getExamTaskAlerts,
  loadStudyTasks,
  type StudyTask,
} from "./components/StudyTaskList";
import { StudyZoneView } from "./components/StudyZoneModal";
import { VoiceLogger } from "./components/VoiceLogger";
import {
  CONFIDENCE_LABELS,
  PRESET_SUBJECTS,
  SAMPLE_GOAL_HOURS,
  addDaysISO,
  colourForSubject,
  currentStreak,
  diffDaysISO,
  entriesInLastSevenDays,
  formatDate,
  formatDateFull,
  formatMinutes,
  formatMinutesLong,
  groupBySubject,
  lastSevenDaysStart,
  neglectedSubjects,
  parseISODate,
  relativeDayLabel,
  sampleEntries,
  sampleExams,
  sortNewestFirst,
  sumMinutes,
  todayISO,
  uid,
  weakestSubject,
  weekdayLabel,
  type Exam,
  type StudyEntry,
} from "./lib/study";
import { unlockAudio } from "./lib/speech";

/* ------------------------------------------------------------------ */
/* Browser storage — no account, no server, refresh-proof              */
/* ------------------------------------------------------------------ */

const ENTRIES_KEY = "studysprint.entries.v1";
const GOAL_KEY = "studysprint.goal-hours.v1";
const EXAMS_KEY = "studysprint.exams.v1";
const NAME_KEY = "studysprint.student-name.v1";
const GOAL_SET_AT_KEY = "studysprint.goal-set-at.v1";

function loadName(): string {
  try {
    return window.localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

function loadGoalSetAt(): string | null {
  try {
    const raw = window.localStorage.getItem(GOAL_SET_AT_KEY);
    return raw && parseISODate(raw) ? raw : null;
  } catch {
    return null;
  }
}

function loadEntries(): StudyEntry[] {
  try {
    const raw = window.localStorage.getItem(ENTRIES_KEY);
    if (raw === null) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e) =>
        e &&
        typeof e.id === "string" &&
        typeof e.date === "string" &&
        typeof e.subject === "string" &&
        typeof e.minutes === "number" &&
        typeof e.confidence === "number",
    );
  } catch {
    return [];
  }
}

function loadGoal(): number {
  try {
    const raw = window.localStorage.getItem(GOAL_KEY);
    const value = raw === null ? 10 : Number(raw);
    return Number.isFinite(value) && value > 0 ? value : 10;
  } catch {
    return 10;
  }
}

function loadExams(): Exam[] {
  try {
    const raw = window.localStorage.getItem(EXAMS_KEY);
    if (raw === null) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/* ------------------------------------------------------------------ */
/* Small shared pieces                                                 */
/* ------------------------------------------------------------------ */

function ConfidenceDots({ value, showLabel = true }: { value: number; showLabel?: boolean }) {
  const colour = value <= 2 ? "#E85D3F" : value === 3 ? "#D98E04" : "#0E8A6D";
  return (
    <span
      className="inline-flex items-center gap-1.5"
      aria-label={`Confidence ${value} of 5 — ${CONFIDENCE_LABELS[value]}`}
    >
      <span className="flex gap-1" aria-hidden>
        {[1, 2, 3, 4, 5].map((n) => (
          <span
            key={n}
            className="h-2 w-2 rounded-full"
            style={{ background: n <= value ? colour : "rgba(246, 241, 229, 0.16)" }}
          />
        ))}
      </span>
      {showLabel && (
        <span className="text-xs font-bold whitespace-nowrap" style={{ color: colour }}>
          {value}/5 · {CONFIDENCE_LABELS[value]}
        </span>
      )}
    </span>
  );
}



function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  iconClass,
  delay = 0,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  sub: ReactNode;
  iconClass: string;
  delay?: number;
}) {
  return (
    <div className="card rise p-4 sm:p-5" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-bold tracking-[0.12em] text-faded uppercase">{label}</p>
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${iconClass}`}>
          <Icon className="h-4.5 w-4.5" />
        </span>
      </div>
      <p className="mt-1.5 font-display text-[1.7rem] leading-none font-black break-words sm:text-3xl">
        {value}
      </p>
      <div className="mt-2 text-[13px] leading-snug text-faded">{sub}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* App                                                                 */
/* ------------------------------------------------------------------ */

type ConfirmAction =
  | { kind: "entry"; entry: StudyEntry }
  | { kind: "clear" }
  | { kind: "reset" }
  | { kind: "name" }
  | null;

type TabId = "dashboard" | "history" | "analytics" | "tools" | "study";

const OTHER = "__other";

export default function App() {
  const [entered, setEntered] = useState(false);
  const [studentName, setStudentName] = useState<string>(loadName);
  const [goalSetAt, setGoalSetAt] = useState<string | null>(loadGoalSetAt);
  const [activeTab, setActiveTab] = useState<TabId>("dashboard");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [liveOpen, setLiveOpen] = useState(false);
  const [chatSidebarOpen, setChatSidebarOpen] = useState(false);
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [today] = useState(todayISO);
  const [entries, setEntries] = useState<StudyEntry[]>(loadEntries);
  const [goalHours, setGoalHours] = useState<number>(loadGoal);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState<string>(() => String(loadGoal()));
  const [exams, setExams] = useState<Exam[]>(loadExams);
  const [tasks, setTasks] = useState<StudyTask[]>(loadStudyTasks);

  const emptyForm: FormState = {
    date: today,
    subject: "",
    customSubject: "",
    topic: "",
    minutes: "",
    confidence: 3,
  };
  const [form, setForm] = useState<FormState>(emptyForm);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [editingId, setEditingId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [filterSubject, setFilterSubject] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [rangePreset, setRangePreset] = useState<"all" | "7" | "30" | "custom">("all");

  const [chartScope, setChartScope] = useState<"week" | "all">("week");
  const [confirm, setConfirm] = useState<ConfirmAction>(null);
  const [toast, setToast] = useState<{ message: string; key: number } | null>(null);

  /* Persistence — every add, edit and delete lands in localStorage */
  useEffect(() => {
    window.localStorage.setItem(ENTRIES_KEY, JSON.stringify(entries));
  }, [entries]);
  useEffect(() => {
    window.localStorage.setItem(GOAL_KEY, String(goalHours));
  }, [goalHours]);
  useEffect(() => {
    if (goalSetAt) {
      window.localStorage.setItem(GOAL_SET_AT_KEY, goalSetAt);
    }
  }, [goalSetAt]);
  useEffect(() => {
    window.localStorage.setItem(EXAMS_KEY, JSON.stringify(exams));
  }, [exams]);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (!notificationsOpen && !logModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNotificationsOpen(false);
        setLogModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [notificationsOpen, logModalOpen]);

  function showToast(message: string) {
    setToast({ message, key: Date.now() });
  }

  /* ---------------------------- Calculations ---------------------------- */

  const weekStart = lastSevenDaysStart(today);
  const weekEntries = entriesInLastSevenDays(entries, today);
  const weekMinutes = sumMinutes(weekEntries);
  const todayMinutes = sumMinutes(entries.filter((e) => e.date === today));
  const recentEntries = sortNewestFirst(entries).slice(0, 4);
  const goalMinutes = Math.round(goalHours * 60);
  const remainingMinutes = goalMinutes - weekMinutes;
  const progressPercent = goalMinutes > 0 ? Math.min(100, (weekMinutes / goalMinutes) * 100) : 0;
  const progressRounded = Math.round((weekMinutes / goalMinutes) * 100) || 0;

  const allStats = groupBySubject(entries, today);
  const weekStats = groupBySubject(weekEntries, today);
  const weakest = weakestSubject(entries, today);
  const neglected = neglectedSubjects(entries, today);
  const streak = currentStreak(entries, today);
  const activeDays = new Set(weekEntries.map((e) => e.date)).size;

  const knownSubjects = [
    ...PRESET_SUBJECTS,
    ...[...new Set(entries.map((e) => e.subject))]
      .filter((s) => !PRESET_SUBJECTS.includes(s))
      .sort((a, b) => a.localeCompare(b)),
  ];

  const dailySeries = Array.from({ length: 7 }, (_, i) => {
    const date = addDaysISO(today, i - 6);
    return {
      date,
      minutes: sumMinutes(entries.filter((e) => e.date === date)),
      isToday: date === today,
    };
  });
  const maxDaily = Math.max(...dailySeries.map((d) => d.minutes), 1);

  const chartStats = chartScope === "week" ? weekStats : allStats;
  const chartTotal = chartStats.reduce((s, x) => s + x.minutes, 0);
  const maxSubjectMinutes = Math.max(...chartStats.map((s) => s.minutes), 1);

  const scopedChartEntries =
    chartScope === "week"
      ? entries.filter((e) => e.date >= weekStart && e.date <= today)
      : entries;

  const subjectTopicCards = chartStats.map((stat) => {
    const topicMap = new Map<string, { topic: string; count: number; minutes: number }>();
    for (const entry of scopedChartEntries) {
      if (entry.subject !== stat.subject) continue;
      const rawTopic = (entry.topic || "").trim() || "General study";
      const key = rawTopic.toLowerCase();
      const existing = topicMap.get(key);
      if (existing) {
        existing.count += 1;
        existing.minutes += entry.minutes;
      } else {
        topicMap.set(key, { topic: rawTopic, count: 1, minutes: entry.minutes });
      }
    }
    const topics = [...topicMap.values()].sort(
      (a, b) => b.count - a.count || b.minutes - a.minutes,
    );
    const maxCount = Math.max(...topics.map((t) => t.count), 1);
    return { stat, topics, maxCount };
  });

  const analyticsInsights = (() => {
    const totalSessions = scopedChartEntries.length;
    const avgMinutes = totalSessions ? Math.round(chartTotal / totalSessions) : 0;
    const avgConfidence = totalSessions
      ? scopedChartEntries.reduce((s, e) => s + e.confidence, 0) / totalSessions
      : 0;
    const strongest =
      chartStats.length > 0
        ? [...chartStats].sort(
            (a, b) => b.averageConfidence - a.averageConfidence || b.minutes - a.minutes,
          )[0]
        : null;
    const peakDay =
      dailySeries.some((d) => d.minutes > 0)
        ? [...dailySeries].sort((a, b) => b.minutes - a.minutes)[0]
        : null;
    const confidenceCounts = [1, 2, 3, 4, 5].map((level) => ({
      level,
      label: CONFIDENCE_LABELS[level],
      count: scopedChartEntries.filter((e) => e.confidence === level).length,
    }));
    return { totalSessions, avgMinutes, avgConfidence, strongest, peakDay, confidenceCounts };
  })();

  const dailyNeeded =
    remainingMinutes > 0 ? Math.max(5, Math.ceil(remainingMinutes / 7 / 5) * 5) : 0;

  /* ------------------------------ Filtering ------------------------------ */

  const presentSubjects = [...new Set(entries.map((e) => e.subject))].sort((a, b) =>
    a.localeCompare(b),
  );
  const rangeBackwards = Boolean(fromDate && toDate && fromDate > toDate);
  const filtersActive =
    search.trim() !== "" || filterSubject !== "all" || fromDate !== "" || toDate !== "";

  const filteredEntries = sortNewestFirst(entries).filter((entry) => {
    if (filterSubject !== "all" && entry.subject !== filterSubject) return false;
    if (fromDate && entry.date < fromDate) return false;
    if (toDate && entry.date > toDate) return false;
    const query = search.trim().toLowerCase();
    if (query) {
      const haystack =
        `${entry.subject} ${entry.topic} ${formatDateFull(entry.date)} ${entry.date} ${CONFIDENCE_LABELS[entry.confidence]}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  function applyRange(preset: "all" | "7" | "30") {
    setRangePreset(preset);
    if (preset === "all") {
      setFromDate("");
      setToDate("");
    } else {
      setFromDate(addDaysISO(today, preset === "7" ? -6 : -29));
      setToDate(today);
    }
  }

  function clearFilters() {
    setSearch("");
    setFilterSubject("all");
    setFromDate("");
    setToDate("");
    setRangePreset("all");
  }

  /* -------------------------------- Form -------------------------------- */

  function switchTab(tab: TabId) {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function scrollToForm() {
    setLogModalOpen(true);
  }

  function updateForm(patch: Partial<FormState>) {
    setForm((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch) as Array<keyof FormState>) delete next[key];
      return next;
    });
  }

  function prefillForm(subject: string, minutes?: number, topic = "") {
    setEditingId(null);
    setErrors({});
    setForm({
      date: today,
      subject: knownSubjects.includes(subject) ? subject : OTHER,
      customSubject: knownSubjects.includes(subject) ? "" : subject,
      topic,
      minutes: minutes ? String(minutes) : "",
      confidence: 3,
    });
    scrollToForm();
  }

  function startEditing(entry: StudyEntry) {
    setEditingId(entry.id);
    setErrors({});
    setForm({
      date: entry.date,
      subject: knownSubjects.includes(entry.subject) ? entry.subject : OTHER,
      customSubject: knownSubjects.includes(entry.subject) ? "" : entry.subject,
      topic: entry.topic,
      minutes: String(entry.minutes),
      confidence: entry.confidence,
    });
    scrollToForm();
  }

  function cancelEditing() {
    setEditingId(null);
    setErrors({});
    setForm(emptyForm);
    setLogModalOpen(false);
  }

  function addVoiceEntry(log: {
    subject: string;
    topic: string;
    minutes: number;
    confidence: number;
    date: string;
  }) {
    const score =
      Number.isInteger(log.confidence) && log.confidence >= 1 && log.confidence <= 5
        ? log.confidence
        : 3;
    setEntries((current) => [
      {
        id: uid(),
        date: log.date,
        subject: log.subject,
        topic: log.topic,
        minutes: log.minutes,
        confidence: score,
        createdAt: Date.now(),
      },
      ...current,
    ]);
    showToast(`${log.subject} · ${formatMinutes(log.minutes)} logged via voice assistant.`);
  }

  function validate(): { errors: Partial<Record<keyof FormState, string>>; subject: string } {
    const next: Partial<Record<keyof FormState, string>> = {};

    if (!form.date) next.date = "Choose the date of this study session.";
    else if (!parseISODate(form.date)) next.date = "That isn't a real calendar date — check the day and month.";
    else if (form.date > today) next.date = "A study session can't be in the future. Pick today or an earlier date.";
    else if (form.date < "2000-01-01") next.date = "That date looks too far in the past — check the year.";

    let subject = "";
    if (!form.subject) {
      next.subject = "Choose which subject you studied.";
    } else if (form.subject === OTHER) {
      const custom = form.customSubject.trim().replace(/\s+/g, " ");
      if (custom.length < 2) next.customSubject = "Type the subject name (at least 2 letters).";
      else {
        const canonical = knownSubjects.find(
          (s) => s.toLowerCase() === custom.toLowerCase(),
        );
        subject = canonical ?? custom.charAt(0).toUpperCase() + custom.slice(1);
      }
    } else {
      subject = form.subject;
    }

    if (form.minutes.trim() === "") next.minutes = "Enter how many minutes you studied.";
    else {
      const minutes = Number(form.minutes);
      if (!Number.isFinite(minutes) || !Number.isInteger(minutes))
        next.minutes = "Minutes must be a whole number, like 45.";
      else if (minutes <= 0) next.minutes = "Minutes must be more than 0 — even 5 minutes counts.";
      else if (minutes > 1440) next.minutes = "A day only has 1,440 minutes. Check that number.";
    }

    if (!Number.isInteger(form.confidence) || form.confidence < 1 || form.confidence > 5) {
      next.confidence = "Pick a confidence rating from 1 to 5.";
    }

    return { errors: next, subject };
  }

  function submitEntry(e: FormEvent) {
    e.preventDefault();
    const { errors: found, subject } = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) {
      showToast("Almost there — fix the highlighted fields and save again.");
      return;
    }

    const minutes = Number(form.minutes);
    const topic = form.topic.trim().replace(/\s+/g, " ");
    const confidence = form.confidence;

    if (editingId) {
      setEntries((current) =>
        current.map((entry) =>
          entry.id === editingId
            ? { ...entry, date: form.date, subject, topic, minutes, confidence }
            : entry,
        ),
      );
      setEditingId(null);
      setForm(emptyForm);
      setLogModalOpen(false);
      showToast("Session updated — your chart, goal and alerts have already refreshed.");
    } else {
      setEntries((current) => [
        {
          id: uid(),
          date: form.date,
          subject,
          topic,
          minutes,
          confidence,
          createdAt: Date.now(),
        },
        ...current,
      ]);
      setForm(emptyForm);
      setLogModalOpen(false);
      showToast(`${subject} · ${formatMinutes(minutes)} saved. Dashboard updated instantly.`);
    }
  }

  useEffect(() => {
    try {
      window.localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      /* ignore quota errors */
    }
  }, [tasks]);

  const examTaskAlerts = getExamTaskAlerts(exams, tasks, today);
  const totalAlertsCount = neglected.length + examTaskAlerts.length;

  const daysSinceGoalSet = goalSetAt ? Math.max(0, diffDaysISO(goalSetAt, today)) : null;
  const goalLocked = daysSinceGoalSet !== null && daysSinceGoalSet < 7;

  /* ------------------------------ Data tools ------------------------------ */

  function runConfirmed() {
    if (!confirm) return;
    if (confirm.kind === "entry") {
      const { entry } = confirm;
      setEntries((current) => current.filter((e) => e.id !== entry.id));
      if (editingId === entry.id) cancelEditing();
      showToast(`${entry.subject} session deleted — totals and alerts updated.`);
    } else if (confirm.kind === "clear") {
      setEntries([]);
      cancelEditing();
      clearFilters();
      showToast("All sessions cleared. A clean notebook, ready when you are.");
    } else if (confirm.kind === "name") {
      window.localStorage.removeItem(NAME_KEY);
      setStudentName("");
      setEntered(false);
      window.scrollTo({ top: 0 });
    } else {
      setEntries(sampleEntries(today));
      setExams(sampleExams(today));
      setGoalHours(SAMPLE_GOAL_HOURS);
      cancelEditing();
      clearFilters();
      showToast("Fictional sample week restored — 3 hours logged against a 10-hour goal.");
    }
    setConfirm(null);
  }

  function exportCSV() {
    const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const rows = [
      "Date,Subject,Topic,Minutes,Confidence (1-5)",
      ...sortNewestFirst(entries).map((e) =>
        [e.date, escape(e.subject), escape(e.topic), e.minutes, e.confidence].join(","),
      ),
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "revision-radar-sessions.csv";
    link.click();
    URL.revokeObjectURL(url);
    showToast("CSV downloaded — handy for a teacher or a spreadsheet.");
  }

  const previewSubject =
    form.subject === OTHER ? form.customSubject.trim() : form.subject;

  /* --------------------------------- Render --------------------------------- */

  if (!entered) {
    return (
      <LandingScreen
        savedName={studentName}
        initialGoalHours={goalHours}
        goalLocked={goalLocked}
        onStart={(name, hours, goalUpdated) => {
          setStudentName(name);
          window.localStorage.setItem(NAME_KEY, name);
          if (goalUpdated) {
            setGoalHours(hours);
            setGoalSetAt(today);
          }
          unlockAudio();
          setEntered(true);
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }

  return (
    <div className="relative min-h-screen pb-24 md:pb-0">
      <CelestialBackground />
      <CursorTrail />
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-line/80 bg-cream/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
          <a
            href="#dashboard"
            onClick={(e) => {
              e.preventDefault();
              switchTab("dashboard");
            }}
            className="flex min-w-0 items-center gap-2.5"
          >
            <span className="grid h-10 w-10 shrink-0 -rotate-6 place-items-center rounded-xl bg-pine text-mustard shadow-[3px_3px_0_#f2b63f]">
              <Zap className="h-5.5 w-5.5" fill="currentColor" />
            </span>
            <span className="leading-none">
              <span className="block font-display text-xl font-black tracking-tight">
                Revision Radar
              </span>
            </span>
          </a>

          <nav className="mx-auto hidden items-center gap-1 text-sm font-bold text-faded md:flex" aria-label="Sections">
            {(
              [
                { id: "dashboard", label: "Dashboard" },
                { id: "history", label: "History" },
                { id: "analytics", label: "Analytics" },
                { id: "tools", label: "Tools" },
              ] as const
            ).map(({ id, label }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => switchTab(id)}
                  aria-current={active ? "page" : undefined}
                  className={`relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 transition ${
                    active ? "bg-pine text-ink border border-line" : "hover:bg-white/10 hover:text-ink"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2 lg:ml-0">
            <span
              className="hidden items-center gap-1.5 rounded-full border border-line bg-[#171b22] px-3 py-1.5 text-sm font-bold sm:inline-flex"
              title={streak > 0 ? "Consecutive days with at least one session" : "Log a session today to start a streak"}
            >
              <Flame className={streak > 0 ? "h-4.5 w-4.5 text-coral" : "h-4.5 w-4.5 text-faded"} fill={streak > 0 ? "#F2B63F" : "none"} />
              {streak} {streak === 1 ? "day" : "days"}
            </span>
            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label="Open notifications"
              title="Notifications"
              className="relative grid h-11 w-11 place-items-center rounded-xl border border-line bg-[#171b22] text-ink transition hover:border-mustard/50"
            >
              <BellRing className="h-4.5 w-4.5 text-coral" />
              {totalAlertsCount > 0 && (
                <span className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-coral px-1 text-[10px] font-black text-white">
                  {totalAlertsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={scrollToForm}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-coral px-3.5 text-sm font-bold text-white shadow-[3px_3px_0_#1b2620] transition active:translate-x-0.5 active:translate-y-0.5 active:shadow-none sm:px-4"
            >
              <Plus className="h-5 w-5" />
              <span className="hidden min-[420px]:inline">Log session</span>
              <span className="min-[420px]:hidden">Log</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6">
        <div key={activeTab} className="tab-enter">
        {/* ------------------------------------------------ Dashboard hero */}
        {activeTab === "dashboard" && (
          <>
            <section id="dashboard" className="scroll-mt-24 pt-7 sm:pt-10">
          <div className="grid items-stretch gap-5 lg:grid-cols-12">
            <div className="rise flex flex-col justify-between gap-4 lg:col-span-7">
              <CelestialClock />

              <VoiceLogger
                today={today}
                subjects={knownSubjects}
                studentName={studentName}
                weekMinutes={weekMinutes}
                goalMinutes={goalMinutes}
                streak={streak}
                weakest={weakest}
                neglected={neglected}
                exams={exams}
                onSaveLog={addVoiceEntry}
                liveOpen={liveOpen}
                onLiveOpenChange={setLiveOpen}
                onOpenChat={() => setChatSidebarOpen(true)}
              />

              <section
                className="card flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5"
                aria-label="Study Zone launcher"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-bold text-ink">
                    <Headphones className="h-4 w-4 text-mustard" /> Study Zone
                  </p>
                  <p className="mt-0.5 text-xs text-faded">
                    Animated study room, calm lo-fi music, live &amp; focus clocks, and AI
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => switchTab("study")}
                  className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-mustard/50 bg-mustard/15 px-4 text-sm font-bold text-mustard transition hover:bg-mustard hover:text-[#08090c]"
                >
                  <Headphones className="h-4.5 w-4.5" /> Enter Study Zone
                </button>
              </section>
            </div>

            {/* Circular Weekly Goal + Today's study + Study streak */}
            <div className="rise flex flex-col gap-4 lg:col-span-5" style={{ animationDelay: "90ms" }}>
              {/* Circular Weekly Goal card */}
              <div className="card flex items-center gap-5 p-5 sm:p-6">
                <div
                  className="relative h-28 w-28 shrink-0"
                  role="progressbar"
                  aria-valuenow={Math.round(progressPercent)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`Weekly Goal: ${formatMinutes(weekMinutes)} of ${formatMinutes(goalMinutes)}`}
                >
                  <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                    <circle
                      cx="60"
                      cy="60"
                      r="50"
                      fill="none"
                      stroke="rgba(246, 241, 229, 0.12)"
                      strokeWidth="10"
                    />
                    <circle
                      cx="60"
                      cy="60"
                      r="50"
                      fill="none"
                      stroke="#f2b63f"
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 50}
                      strokeDashoffset={2 * Math.PI * 50 * (1 - progressPercent / 100)}
                      className="transition-[stroke-dashoffset] duration-700 ease-out"
                    />
                  </svg>
                  <div className="absolute inset-0 grid place-items-center text-center">
                    <span className="font-display text-2xl font-black text-ink tabular-nums">
                      {progressRounded}%
                    </span>
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-mustard">
                      <Target className="h-4 w-4" /> Weekly Goal
                    </p>
                    {!editingGoal && (
                      <button
                        type="button"
                        onClick={() => {
                          setGoalDraft(String(goalHours));
                          setEditingGoal(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-0.5 text-[11px] font-bold text-faded transition hover:border-mustard/50 hover:text-ink"
                      >
                        <Pencil className="h-3 w-3" /> Edit goal
                      </button>
                    )}
                  </div>
                  <p className="mt-1 font-display text-2xl font-black text-ink tabular-nums sm:text-3xl">
                    {formatMinutes(weekMinutes)}
                    <span className="ml-1.5 text-base font-bold text-faded">
                      / {formatMinutes(goalMinutes)}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-faded">
                    {remainingMinutes > 0
                      ? `${formatMinutes(remainingMinutes)} remaining · ${formatDate(weekStart)} – ${formatDate(today)}`
                      : `Weekly goal reached · ${formatDate(weekStart)} – ${formatDate(today)}`}
                  </p>

                  {editingGoal && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const parsed = Number(goalDraft);
                        if (!Number.isFinite(parsed) || parsed < 1 || parsed > 70) {
                          showToast("Weekly goal must be between 1 and 70 hours.");
                          return;
                        }
                        const next = Math.round(parsed);
                        setGoalHours(next);
                        setGoalSetAt(today);
                        setEditingGoal(false);
                        showToast(`Weekly goal updated to ${next}h per week.`);
                      }}
                      className="mt-2.5 flex flex-wrap items-center gap-1.5"
                    >
                      <input
                        type="number"
                        min={1}
                        max={70}
                        step={1}
                        value={goalDraft}
                        onChange={(e) => setGoalDraft(e.target.value)}
                        aria-label="Weekly goal in hours"
                        className="h-8 w-20 rounded-lg border border-line bg-cream px-2 text-xs font-bold text-ink focus:border-mustard focus:outline-none"
                      />
                      <span className="text-xs text-faded">hrs/wk</span>
                      <button
                        type="submit"
                        className="h-8 rounded-lg bg-mustard px-2.5 text-xs font-bold text-[#08090c] hover:brightness-105"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingGoal(false)}
                        className="h-8 rounded-lg border border-line px-2 text-xs font-bold text-faded hover:text-ink"
                      >
                        Cancel
                      </button>
                    </form>
                  )}

                  {!editingGoal && (
                    <div className="mt-2.5 flex flex-wrap gap-1" aria-label="Quick weekly goal presets">
                      {[5, 10, 15, 20].map((h) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => {
                            setGoalHours(h);
                            setGoalSetAt(today);
                            showToast(`Weekly goal set to ${h}h per week.`);
                          }}
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold transition ${
                            goalHours === h
                              ? "border-mustard bg-mustard/15 text-mustard"
                              : "border-line text-faded hover:text-ink"
                          }`}
                        >
                          {h}h
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Today's study time & Study streak beside/below */}
              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                <StatCard
                  icon={Clock3}
                  label="Today's study"
                  value={todayMinutes > 0 ? formatMinutesLong(todayMinutes) : "0m"}
                  iconClass="bg-mustard text-[#08090c]"
                  sub={
                    todayMinutes > 0
                      ? `${entries.filter((e) => e.date === today).length} session(s) today`
                      : "No sessions today"
                  }
                />
                <StatCard
                  icon={Flame}
                  label="Study streak"
                  value={streak === 0 ? "0 days" : `${streak} ${streak === 1 ? "day" : "days"}`}
                  iconClass="bg-[#e85d3f]/15 text-coral"
                  delay={60}
                  sub={streak > 0 ? "Consecutive days" : "Log today to start"}
                />
              </div>
            </div>
          </div>

          {/* Smart Alerts Strip (always visible on Dashboard per IAIB 2026 F6) */}
          <div className="mt-5 grid gap-3 md:grid-cols-2" aria-label="Smart alerts summary">
            <div className="card flex items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-coral">
                  <TriangleAlert className="h-3.5 w-3.5" /> Revision alert
                </p>
                <p className="mt-1 text-sm font-bold text-ink">
                  {neglected.length > 0
                    ? `You haven't studied ${neglected[0].subject} for ${neglected[0].daysSince} ${neglected[0].daysSince === 1 ? "day" : "days"}. Time to revise it!`
                    : "All subjects studied within the last 3 days."}
                </p>
                {neglected.length > 1 && (
                  <p className="mt-0.5 text-xs text-faded">
                    Also due: {neglected.slice(1).map((n) => `${n.subject} (${n.daysSince}d)`).join(", ")}
                  </p>
                )}
              </div>
              {neglected.length > 0 && (
                <button
                  type="button"
                  onClick={() => prefillForm(neglected[0].subject, 25, neglected[0].lastTopic)}
                  className="shrink-0 rounded-lg border border-coral/40 bg-coral/15 px-3 py-1.5 text-xs font-bold text-coral transition hover:bg-coral hover:text-white"
                >
                  Revise
                </button>
              )}
            </div>

            <div className="card flex items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-mustard">
                  <Target className="h-3.5 w-3.5" /> Target alert
                </p>
                <p className="mt-1 text-sm font-bold text-ink">
                  {remainingMinutes > 0
                    ? `You're ${formatMinutesLong(remainingMinutes)} short of this week's target.`
                    : "Weekly target hit — every extra minute builds momentum."}
                </p>
                {remainingMinutes > 0 && (
                  <p className="mt-0.5 text-xs text-faded">
                    About {formatMinutes(dailyNeeded)}/day over 7 days closes the gap.
                  </p>
                )}
              </div>
              {remainingMinutes > 0 && (
                <button
                  type="button"
                  onClick={scrollToForm}
                  className="shrink-0 rounded-lg border border-mustard/40 bg-mustard/15 px-3 py-1.5 text-xs font-bold text-mustard transition hover:bg-mustard hover:text-[#08090c]"
                >
                  Log
                </button>
              )}
            </div>
          </div>

          {/* Weakest Subject card on Dashboard (Study time per subject chart lives in Analytics) */}
          <div className="mt-4">
            <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-coral">
                  <LifeBuoy className="h-3.5 w-3.5" /> Weakest subject
                </p>
                {weakest ? (
                  <div className="mt-2 flex items-center gap-3">
                    <SubjectDumpling subject={weakest.subject} size={40} />
                    <div>
                      <p className="font-display text-xl font-black text-ink">
                        {weakest.subject}
                        <span className="ml-2 text-xs font-semibold text-coral">
                          lowest confidence {weakest.lowestConfidence}/5
                        </span>
                      </p>
                      <p className="text-xs text-faded">
                        Average {weakest.averageConfidence.toFixed(1)}/5 across{" "}
                        {weakest.sessions} {weakest.sessions === 1 ? "session" : "sessions"}
                        {weakest.lastTopic ? ` · Last topic: ${weakest.lastTopic}` : ""}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-faded">
                    Log a session with a confidence rating to identify your weakest subject.
                  </p>
                )}
              </div>

              {weakest && (
                <button
                  type="button"
                  onClick={() => prefillForm(weakest.subject, 25, weakest.lastTopic)}
                  className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-coral/40 bg-coral/15 px-4 text-xs font-bold text-coral transition hover:bg-coral hover:text-white"
                >
                  Revise {weakest.subject} <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </section>
        </>
        )}

        {activeTab === "dashboard" && (
        <>

        {/* Recent logs on Dashboard */}
        <section className="pt-10" aria-label="Recent sessions">
          <div>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.16em] text-coral uppercase">
                  <HistoryIcon className="h-4 w-4" /> Recent logs
                </p>
                <h2 className="mt-1.5 font-display text-2xl font-black tracking-tight sm:text-3xl">
                  Latest sessions
                </h2>
              </div>
              <button
                type="button"
                onClick={() => switchTab("history")}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-[#171b22] px-3.5 text-xs font-bold text-ink transition hover:border-mustard/50"
              >
                View all ({entries.length}) <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {recentEntries.length === 0 ? (
              <div className="card mt-5 p-8 text-center">
                <BookOpen className="mx-auto h-8 w-8 text-faded" />
                <p className="mt-3 font-bold">No sessions logged yet</p>
                <p className="mt-1 text-sm text-faded">
                  Use the AI voice logger or manual form to save your first session.
                </p>
              </div>
            ) : (
              <ul className="mt-4 space-y-2">
                {recentEntries.map((entry) => {
                  const colour = colourForSubject(entry.subject);
                  return (
                    <li
                      key={entry.id}
                      className="card flex items-center gap-3 px-3.5 py-2"
                      style={{ borderLeft: `4px solid ${colour.solid}` }}
                    >
                      <SubjectDumpling subject={entry.subject} size={42} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 truncate text-sm font-bold">
                          <span className="shrink-0" style={{ color: colour.ink }}>
                            {entry.subject}
                          </span>
                          {entry.topic && (
                            <span className="truncate font-semibold text-ink/85">
                              · {entry.topic}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2.5 text-xs text-faded">
                          <span>
                            {relativeDayLabel(entry.date, today)} · {formatDate(entry.date)}
                          </span>
                          <ConfidenceDots value={entry.confidence} showLabel={false} />
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-black text-ink tabular-nums">
                        {formatMinutes(entry.minutes)}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEditing(entry)}
                          aria-label={`Edit ${entry.subject} session`}
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-transparent text-faded transition hover:border-mustard/50 hover:text-ink"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirm({ kind: "entry", entry })}
                          aria-label={`Delete ${entry.subject} session`}
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-transparent text-faded transition hover:border-[#e85d3f]/50 hover:bg-[#e85d3f]/15 hover:text-coral"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
        </>
        )}

        {/* ---------------------------------------------------- Analytics */}
        {activeTab === "analytics" && (
        <section id="analytics" className="scroll-mt-24 pt-7 sm:pt-10" aria-label="Study analytics">
          <div className="mb-5">
            <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.16em] text-coral uppercase">
              <BarChart3 className="h-4 w-4" /> Analytics
            </p>
            <h2 className="mt-1.5 font-display text-3xl font-black tracking-tight sm:text-4xl">
              Study breakdown & pace
            </h2>
          </div>

          {/* Analytics Summary KPIs */}
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="card p-4">
              <p className="text-[11px] font-bold tracking-wider text-faded uppercase">
                Avg session
              </p>
              <p className="mt-1 font-display text-2xl font-black text-ink">
                {analyticsInsights.avgMinutes > 0 ? formatMinutes(analyticsInsights.avgMinutes) : "—"}
              </p>
              <p className="mt-0.5 text-xs text-faded">
                {analyticsInsights.totalSessions}{" "}
                {analyticsInsights.totalSessions === 1 ? "session" : "sessions"}
              </p>
            </div>
            <div className="card p-4">
              <p className="text-[11px] font-bold tracking-wider text-faded uppercase">
                Avg confidence
              </p>
              <p className="mt-1 font-display text-2xl font-black text-mustard">
                {analyticsInsights.totalSessions > 0
                  ? `${analyticsInsights.avgConfidence.toFixed(1)}/5`
                  : "—"}
              </p>
              <p className="mt-0.5 text-xs text-faded">
                {chartScope === "week" ? "Last 7 days" : "All time"}
              </p>
            </div>
            <div className="card p-4">
              <p className="text-[11px] font-bold tracking-wider text-faded uppercase">
                Strongest subject
              </p>
              <p className="mt-1 truncate font-display text-xl font-black text-ink">
                {analyticsInsights.strongest ? analyticsInsights.strongest.subject : "—"}
              </p>
              <p className="mt-0.5 text-xs text-faded">
                {analyticsInsights.strongest
                  ? `${analyticsInsights.strongest.averageConfidence.toFixed(1)}/5 avg`
                  : "Log sessions to see"}
              </p>
            </div>
            <div className="card p-4">
              <p className="text-[11px] font-bold tracking-wider text-faded uppercase">
                Peak day (7d)
              </p>
              <p className="mt-1 font-display text-xl font-black text-ink">
                {analyticsInsights.peakDay
                  ? `${analyticsInsights.peakDay.isToday ? "Today" : weekdayLabel(analyticsInsights.peakDay.date)} · ${formatMinutes(analyticsInsights.peakDay.minutes)}`
                  : "—"}
              </p>
              <p className="mt-0.5 text-xs text-faded">{activeDays}/7 active days</p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            {/* Subject chart */}
            <div className="card p-5 sm:p-6 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-2 font-display text-xl font-bold">
                    <BarChart3 className="h-5.5 w-5.5 text-teal-deep" />
                    Study time per subject
                  </h3>
                  <p className="mt-1 text-sm text-faded">
                    {chartScope === "week"
                      ? `${formatDate(weekStart)} – ${formatDate(today)} · ${formatMinutes(chartTotal)} in total`
                      : `Every saved session · ${formatMinutes(chartTotal)} in total`}
                  </p>
                </div>
                <div className="flex rounded-full border border-line bg-cream p-1" role="group" aria-label="Chart range">
                  {(
                    [
                      ["week", "Last 7 days"],
                      ["all", "All time"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setChartScope(value)}
                      aria-pressed={chartScope === value}
                      className={`min-h-9 rounded-full px-3.5 text-xs font-bold whitespace-nowrap transition ${
                        chartScope === value ? "bg-pine text-ink border border-line" : "text-faded hover:text-ink"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {chartStats.length === 0 ? (
                <div className="mt-6 rounded-2xl border-[1.5px] border-dashed border-line px-5 py-10 text-center">
                  <BookOpen className="mx-auto h-8 w-8 text-faded" />
                  <p className="mt-3 font-bold">
                    {entries.length === 0
                      ? "No sessions yet, so there's nothing to chart."
                      : "Nothing logged in the last 7 days."}
                  </p>
                  <p className="mx-auto mt-1 max-w-sm text-sm text-faded">
                    {entries.length === 0
                      ? "Log your first session below and this chart will draw itself."
                      : "Your older sessions are safe in the history — switch to All time, or log something today."}
                  </p>
                  <button
                    type="button"
                    onClick={scrollToForm}
                    className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-ink px-4 text-sm font-bold text-[#08090c]"
                  >
                    <Plus className="h-4.5 w-4.5" /> Log a session
                  </button>
                </div>
              ) : (
                <ul className="mt-6 space-y-4">
                  {chartStats.map((stat) => {
                    const colour = colourForSubject(stat.subject);
                    const share = chartTotal ? Math.round((stat.minutes / chartTotal) * 100) : 0;
                    return (
                      <li key={stat.subject}>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <SubjectDumpling subject={stat.subject} size={24} />
                          <span className="font-bold">{stat.subject}</span>
                          {weakest?.subject === stat.subject && (
                            <span className="rounded-full bg-[#e85d3f]/15 px-2 py-0.5 text-[11px] font-bold text-[#fca5a5]">
                              weakest · {weakest.lowestConfidence}/5
                            </span>
                          )}
                          <span className="ml-auto text-sm font-bold whitespace-nowrap">
                            {formatMinutes(stat.minutes)}
                            <span className="ml-1.5 font-semibold text-faded">{share}%</span>
                          </span>
                        </div>
                        <div
                          className="mt-1.5 h-4 overflow-hidden rounded-full bg-cream"
                          role="img"
                          aria-label={`${stat.subject}: ${formatMinutesLong(stat.minutes)}, ${share} percent of the total`}
                        >
                          <div
                            className="bar-grow h-full rounded-full"
                            style={{
                              width: `${Math.max(3, (stat.minutes / maxSubjectMinutes) * 100)}%`,
                              background: colour.solid,
                            }}
                          />
                        </div>
                        <p className="mt-1 text-xs font-semibold text-faded">
                          {stat.sessions} {stat.sessions === 1 ? "session" : "sessions"} ·
                          average confidence {stat.averageConfidence.toFixed(1)}/5 · last{" "}
                          {relativeDayLabel(stat.lastDate, today).toLowerCase()}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Daily rhythm */}
            <div className="card flex flex-col p-5 sm:p-6 lg:col-span-5">
              <h3 className="flex items-center gap-2 font-display text-xl font-bold">
                <Clock3 className="h-5.5 w-5.5 text-coral" /> Your last 7 days
              </h3>
              <p className="mt-1 text-sm text-faded">
                Minutes per day, today in coral. Gaps are information, not failure.
              </p>

              <div className="mt-6 flex h-52 min-h-52 shrink-0 gap-1.5 sm:gap-2.5">
                {dailySeries.map((day) => (
                  <div key={day.date} className="flex min-w-0 flex-1 flex-col items-center">
                    <span
                      className={`h-5 text-[11px] font-bold whitespace-nowrap ${
                        day.minutes ? "text-ink" : "text-faded/60"
                      }`}
                    >
                      {day.minutes ? formatMinutes(day.minutes) : "0m"}
                    </span>
                    <div className="flex w-full flex-1 items-end justify-center border-b-2 border-line">
                      {day.minutes > 0 ? (
                        <div
                          className="col-grow w-full max-w-11 rounded-t-xl"
                          style={{
                            height: `${Math.max(9, (day.minutes / maxDaily) * 100)}%`,
                            background: day.isToday ? "#E85D3F" : "#0e8a6d",
                          }}
                          role="img"
                          aria-label={`${formatDateFull(day.date)}: ${formatMinutesLong(day.minutes)}`}
                        />
                      ) : (
                        <div className="mb-0 h-1.5 w-full max-w-11 rounded-full bg-line" aria-hidden />
                      )}
                    </div>
                    <span
                      className={`mt-2 text-[11px] font-bold ${day.isToday ? "text-coral" : "text-faded"}`}
                    >
                      {day.isToday ? "Today" : weekdayLabel(day.date)}
                    </span>
                    <span className="text-[11px] text-faded/80">{formatDate(day.date)}</span>
                  </div>
                ))}
              </div>

              <p className="tear-line mt-5 pt-4 text-sm leading-relaxed text-faded">
                {weekMinutes === 0 ? (
                  <>A completely blank week. Ten minutes today turns this whole chart around.</>
                ) : (
                  <>
                    You studied on <strong className="text-ink">{activeDays} of the last 7 days</strong>,
                    averaging{" "}
                    <strong className="text-ink">
                      {formatMinutes(Math.round(weekMinutes / 7))} a day
                    </strong>
                    . Reaching your goal needs about {formatMinutes(Math.round(goalMinutes / 7))} a day.
                  </>
                )}
              </p>
            </div>
          </div>

          {/* Confidence Distribution */}
          {analyticsInsights.totalSessions > 0 && (
            <div className="card mt-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display text-lg font-bold text-ink">
                  Confidence distribution
                </h3>
                <p className="text-xs font-semibold text-faded">
                  {chartScope === "week" ? "Last 7 days" : "All time"} ·{" "}
                  {analyticsInsights.totalSessions} total
                </p>
              </div>
              <div className="mt-4 grid grid-cols-5 gap-2 sm:gap-3">
                {analyticsInsights.confidenceCounts.map((c) => {
                  const pct = Math.round((c.count / analyticsInsights.totalSessions) * 100);
                  const barColor =
                    c.level <= 2 ? "#e85d3f" : c.level === 3 ? "#f2b63f" : "#0e8a6d";
                  return (
                    <div
                      key={c.level}
                      className="rounded-xl border border-line bg-transparent p-2.5 text-center"
                    >
                      <p className="font-display text-lg font-black text-ink">{c.count}</p>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-cream">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${Math.max(pct, c.count > 0 ? 15 : 0)}%`, background: barColor }}
                        />
                      </div>
                      <p className="mt-1.5 text-[11px] font-bold text-ink">{c.level}/5</p>
                      <p className="truncate text-[10px] text-faded">{c.label}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {subjectTopicCards.length > 0 && (
            <div className="mt-6">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display text-xl font-bold">
                  Subject &amp; topic breakdown
                </h3>
                <p className="text-xs font-semibold text-faded">
                  {chartScope === "week" ? "Last 7 days" : "All time"} · {subjectTopicCards.length}{" "}
                  {subjectTopicCards.length === 1 ? "subject" : "subjects"}
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {subjectTopicCards.map(({ stat, topics, maxCount }) => {
                  const colour = colourForSubject(stat.subject);
                  return (
                    <div
                      key={stat.subject}
                      className="card p-4 sm:p-5"
                      style={{ borderTop: `3px solid ${colour.solid}` }}
                    >
                      <div className="flex items-center gap-3">
                        <SubjectDumpling subject={stat.subject} size={36} />
                        <div className="min-w-0 flex-1">
                          <h4 className="truncate font-display text-base font-bold text-ink">
                            {stat.subject}
                          </h4>
                          <p className="text-xs font-semibold text-faded">
                            {stat.sessions} {stat.sessions === 1 ? "session" : "sessions"} ·{" "}
                            {formatMinutes(stat.minutes)}
                          </p>
                        </div>
                      </div>

                      <ul className="mt-3.5 space-y-2.5">
                        {topics.map((t) => (
                          <li key={t.topic}>
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="truncate font-bold text-ink">{t.topic}</span>
                              <span className="shrink-0 font-semibold text-faded whitespace-nowrap">
                                <strong className="text-ink">{t.count}×</strong> ·{" "}
                                {formatMinutes(t.minutes)}
                              </span>
                            </div>
                            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-cream">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${Math.max(12, (t.count / maxCount) * 100)}%`,
                                  background: colour.solid,
                                }}
                              />
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
        )}

        {/* ---------------------------------------------- Saved history */}
        {activeTab === "history" && (
        <section className="pt-7 sm:pt-10">
          {/* History */}
          <div id="history" className="scroll-mt-24">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.16em] text-coral uppercase">
                  <HistoryIcon className="h-4 w-4" /> Saved history
                </p>
                <h2 className="mt-1.5 font-display text-3xl font-black tracking-tight sm:text-4xl">
                  Every session, newest first
                </h2>
              </div>
              <button
                type="button"
                onClick={exportCSV}
                disabled={entries.length === 0}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border-[1.5px] border-line bg-paper px-4 text-sm font-bold transition enabled:hover:border-pine/40 disabled:opacity-40"
              >
                <Download className="h-4.5 w-4.5" /> Export CSV
              </button>
            </div>

            <div className="card mt-5 p-4 sm:p-5">
              <div className="grid gap-3 md:grid-cols-5">
                <div className="relative md:col-span-3">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-faded" />
                  <input
                    className="input pl-11"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search subject, topic or date…"
                    aria-label="Search sessions"
                    type="search"
                  />
                </div>
                <select
                  className="input md:col-span-2"
                  value={filterSubject}
                  onChange={(e) => setFilterSubject(e.target.value)}
                  aria-label="Filter by subject"
                >
                  <option value="all">All subjects</option>
                  {presentSubjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ["all", "All time"],
                    ["7", "Last 7 days"],
                    ["30", "Last 30 days"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => applyRange(value)}
                    aria-pressed={rangePreset === value}
                    className={`min-h-10 rounded-full px-4 text-xs font-bold transition ${
                      rangePreset === value
                        ? "bg-mustard text-[#08090c]"
                        : "border border-line bg-[#171b22] text-faded hover:border-mustard/50 hover:text-ink"
                    }`}
                  >
                    {label}
                  </button>
                ))}
                {filtersActive && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="ml-auto inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-coral hover:bg-[#FDE7E0]"
                  >
                    <X className="h-4 w-4" /> Clear filters
                  </button>
                )}
              </div>

              <div className="mt-3 grid gap-3 min-[460px]:grid-cols-2">
                <label className="text-xs font-bold tracking-wide text-faded uppercase">
                  From
                  <input
                    type="date"
                    className="input mt-1.5 font-sans tracking-normal normal-case"
                    value={fromDate}
                    max={today}
                    onChange={(e) => {
                      setFromDate(e.target.value);
                      setRangePreset("custom");
                    }}
                  />
                </label>
                <label className="text-xs font-bold tracking-wide text-faded uppercase">
                  To
                  <input
                    type="date"
                    className="input mt-1.5 font-sans tracking-normal normal-case"
                    value={toDate}
                    max={today}
                    onChange={(e) => {
                      setToDate(e.target.value);
                      setRangePreset("custom");
                    }}
                  />
                </label>
              </div>
              {rangeBackwards && (
                <p className="mt-2.5 text-sm font-semibold text-[#fca5a5]" role="alert">
                  The start date is after the end date — swap them around to see results.
                </p>
              )}

              <p className="tear-line mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 pt-4 text-sm font-semibold text-faded" aria-live="polite">
                <ListChecks className="h-4.5 w-4.5 text-teal-deep" />
                {filtersActive ? (
                  <>
                    Showing <strong className="text-ink">{filteredEntries.length} of {entries.length}</strong>{" "}
                    sessions · <strong className="text-ink">{formatMinutes(sumMinutes(filteredEntries))}</strong> in
                    this view
                  </>
                ) : (
                  <>
                    <strong className="text-ink">{entries.length} {entries.length === 1 ? "session" : "sessions"}</strong>{" "}
                    saved in this browser · <strong className="text-ink">{formatMinutes(sumMinutes(entries))}</strong> all time
                  </>
                )}
              </p>
            </div>

            {entries.length === 0 ? (
              <div className="card mt-4 px-5 py-14 text-center">
                <BookOpen className="mx-auto h-10 w-10 text-faded" />
                <h3 className="mt-4 font-display text-2xl font-bold">A blank notebook</h3>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-faded">
                  Log your first session and it'll live here — through refreshes, restarts
                  and closing the tab. Not ready? The fictional sample week is one tap away
                  at the bottom of the page.
                </p>
                <button
                  type="button"
                  onClick={scrollToForm}
                  className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-xl bg-coral px-5 font-bold text-white shadow-[3px_3px_0_#1b2620]"
                >
                  <Plus className="h-5 w-5" /> Log the first session
                </button>
              </div>
            ) : filteredEntries.length === 0 ? (
              <div className="card mt-4 px-5 py-14 text-center">
                <Search className="mx-auto h-10 w-10 text-faded" />
                <h3 className="mt-4 font-display text-2xl font-bold">Nothing matches those filters</h3>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-faded">
                  Your {entries.length} saved sessions haven't gone anywhere — the search,
                  subject or date range is just too narrow.
                </p>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-xl bg-ink px-5 font-bold text-[#08090c]"
                >
                  <X className="h-5 w-5" /> Clear all filters
                </button>
              </div>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {filteredEntries.map((entry) => {
                  const colour = colourForSubject(entry.subject);
                  const inWeek = entry.date >= weekStart && entry.date <= today;
                  return (
                    <li
                      key={entry.id}
                      className={`card flex items-center gap-3 px-3.5 py-2 transition ${
                        editingId === entry.id ? "outline-2 outline-mustard" : ""
                      }`}
                      style={{ borderLeft: `4px solid ${colour.solid}` }}
                    >
                      <SubjectDumpling subject={entry.subject} size={42} />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 truncate text-sm font-bold">
                          <span className="shrink-0" style={{ color: colour.ink }}>
                            {entry.subject}
                          </span>
                          <span className="truncate font-semibold text-ink/85">
                            · {entry.topic || `${entry.subject} study session`}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-faded">
                          <span>
                            {relativeDayLabel(entry.date, today)} · {formatDate(entry.date)}
                          </span>
                          {inWeek && (
                            <span className="rounded-full border border-line px-2 py-0.5 text-[10px] font-bold">
                              this week
                            </span>
                          )}
                          <ConfidenceDots value={entry.confidence} showLabel={false} />
                        </div>
                      </div>

                      <span className="shrink-0 font-mono text-sm font-black text-ink tabular-nums">
                        {formatMinutes(entry.minutes)}
                      </span>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEditing(entry)}
                          aria-label={`Edit ${entry.subject} session on ${formatDateFull(entry.date)}`}
                          title="Edit session"
                          className="grid h-9 w-9 place-items-center rounded-xl border border-line bg-transparent text-faded transition hover:border-mustard/50 hover:text-ink"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirm({ kind: "entry", entry })}
                          aria-label={`Delete ${entry.subject} session on ${formatDateFull(entry.date)}`}
                          title="Delete session"
                          className="grid h-9 w-9 place-items-center rounded-xl border border-line bg-transparent text-faded transition hover:border-[#e85d3f]/50 hover:bg-[#e85d3f]/15 hover:text-coral"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
        )}

        {/* ---------------------------------------------------- Sprint tools */}
        {activeTab === "tools" && (
        <section id="tools" className="scroll-mt-24 pt-7 sm:pt-10">
          <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.16em] text-coral uppercase">
            <Sparkles className="h-4 w-4" /> Sprint tools · optional extras
          </p>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 className="mt-1.5 font-display text-3xl font-black tracking-tight sm:text-4xl">
              Make the next session count
            </h2>
            <p className="max-w-sm text-sm leading-relaxed text-faded">
              A plan built from your own dashboard, a timer that logs itself, and exams
              you can see coming.
            </p>
          </div>

          <div className="mt-5">
            <FocusTimer
              subjects={knownSubjects}
              onToast={showToast}
              onFinish={(subject, minutes) => {
                prefillForm(subject, minutes);
                showToast(`${formatMinutes(minutes)} of ${subject} is in the form — add your confidence and save.`);
              }}
            />
          </div>

          <StudyTaskList
            tasks={tasks}
            subjects={knownSubjects}
            exams={exams}
            onAddTask={(task) => {
              setTasks((prev) => [task, ...prev]);
              showToast(`Task added: ${task.title}`);
            }}
            onToggleTask={(id) =>
              setTasks((prev) =>
                prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)),
              )
            }
            onDeleteTask={(id) => setTasks((prev) => prev.filter((t) => t.id !== id))}
            onClearCompleted={() => setTasks((prev) => prev.filter((t) => !t.completed))}
            onPrefill={prefillForm}
          />

          <ExamAiHub
            studentName={studentName}
            exams={exams}
            subjects={knownSubjects}
            entries={entries}
            weekMinutes={weekMinutes}
            goalMinutes={goalMinutes}
            streak={streak}
            weakest={weakest}
            neglected={neglected}
            onAddExam={(exam) => {
              setExams((current) => [...current, exam]);
              showToast(`${exam.title} added — ${diffDaysISO(today, exam.date)} days to prepare.`);
            }}
            onDeleteExam={(id) => setExams((current) => current.filter((e) => e.id !== id))}
            onSyllabusCreated={(plan) => {
              const generated = buildTasksFromSyllabus(plan, today);
              setTasks((prev) => [
                ...prev.filter(
                  (t) =>
                    !(
                      t.source === "syllabus" &&
                      ((plan.examId && t.examId === plan.examId) ||
                        t.examTitle?.toLowerCase() === plan.examTitle.toLowerCase())
                    ),
                ),
                ...generated,
              ]);
              showToast(
                `${generated.length} syllabus tasks added to your Task List & Roadmap.`,
              );
            }}
            onPrefill={prefillForm}
            onToast={showToast}
          />
        </section>
        )}

        {activeTab === "study" && (
          <StudyZoneView
            subjects={knownSubjects}
            onExit={() => switchTab("dashboard")}
            onOpenLiveAi={() => setLiveOpen(true)}
            onOpenChat={() => setChatSidebarOpen(true)}
            onFinishFocus={(subject, minutes) => {
              prefillForm(subject, minutes);
              switchTab("dashboard");
            }}
            onToast={showToast}
          />
        )}

        {/* --------------------------------------------------------- Footer */}
        </div>
        <footer className="mt-14 border-t-2 border-dashed border-line pt-7 pb-10">
          <div className="grid gap-6 md:grid-cols-12">
            <div className="md:col-span-6">
              <p className="flex items-center gap-2 font-display text-lg font-black">
                <span className="grid h-8 w-8 -rotate-6 place-items-center rounded-lg bg-pine text-mustard">
                  <Zap className="h-4.5 w-4.5" fill="currentColor" />
                </span>
                Revision Radar
              </p>
              <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-faded">
                Built for IAIB 2026. “This week” always means the last 7 days including
                today. The starting sessions belong to a fictional student, and anything
                you log stays in this browser's local storage — there's no login, no
                server and nobody else's data anywhere near it.
              </p>
            </div>
            <div className="md:col-span-6 md:text-right">
              <p className="text-[11px] font-bold tracking-[0.14em] text-faded uppercase">
                Your data
              </p>
              <div className="mt-3 flex flex-wrap gap-2 md:justify-end">
                <button
                  type="button"
                  onClick={() => setConfirm({ kind: "reset" })}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border-[1.5px] border-line bg-paper px-4 text-sm font-bold transition hover:border-pine/40"
                >
                  <RefreshCcw className="h-4.5 w-4.5" /> Restore sample week
                </button>
                <button
                  type="button"
                  onClick={() => setConfirm({ kind: "clear" })}
                  disabled={entries.length === 0}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border-[1.5px] border-line bg-paper px-4 text-sm font-bold text-coral transition enabled:hover:border-[#F0B7A6] disabled:opacity-40"
                >
                  <Trash2 className="h-4.5 w-4.5" /> Clear my sessions
                </button>
                <button
                  type="button"
                  onClick={() => setConfirm({ kind: "name" })}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border-[1.5px] border-line bg-paper px-4 text-sm font-bold transition hover:border-pine/40"
                >
                  <Pencil className="h-4.5 w-4.5" /> Reset saved name
                </button>
              </div>
              <p className="mt-3 text-xs text-faded">
                Names are saved separately in each browser. Reset the name on each device;
                study sessions and goals are kept.
              </p>
            </div>
          </div>
        </footer>
      </main>

      {/* Translucent Log Session Modal */}
      {logModalOpen && (
        <div
          className="fade-in fixed inset-0 z-50 grid place-items-center bg-black/35 p-4 backdrop-blur-[2px]"
          onClick={() => setLogModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingId ? "Edit session" : "Log a session"}
            onClick={(e) => e.stopPropagation()}
            className="pop max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[1.5rem] border border-line bg-[#0c0f14]/90 p-5 text-ink shadow-2xl backdrop-blur-md sm:p-6"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-coral uppercase">
                  <Pencil className="h-3.5 w-3.5" /> Daily log
                </p>
                <h2 className="mt-1 font-display text-2xl font-black">
                  {editingId ? "Edit session" : "Log a session"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setLogModalOpen(false)}
                aria-label="Close log window"
                className="grid h-9 w-9 place-items-center rounded-lg border border-line text-faded transition hover:text-ink"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <LogForm
              embedded
              idPrefix="modal"
              today={today}
              knownSubjects={knownSubjects}
              otherKey={OTHER}
              form={form}
              errors={errors}
              editingId={editingId}
              previewSubject={previewSubject}
              onUpdate={updateForm}
              onSubmit={submitEntry}
              onCancelEdit={cancelEditing}
            />
          </div>
        </div>
      )}

      {/* Notification Sidebar */}
      {notificationsOpen && (
        <div
          className="fade-in fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-[2px]"
          onClick={() => setNotificationsOpen(false)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Notifications"
            onClick={(e) => e.stopPropagation()}
            className="slide-in-right flex h-full w-full max-w-sm flex-col border-l border-line bg-paper p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-line pb-4">
              <div className="flex items-center gap-2">
                <BellRing className="h-4.5 w-4.5 text-coral" />
                <h2 className="font-display text-xl font-bold">Notifications</h2>
              </div>
              <button
                type="button"
                onClick={() => setNotificationsOpen(false)}
                aria-label="Close notifications"
                className="grid h-9 w-9 place-items-center rounded-lg text-faded transition hover:bg-white/10 hover:text-ink"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="mt-4 flex-1 space-y-3 overflow-y-auto">
              {/* Near-exam incomplete syllabus task alerts */}
              {examTaskAlerts.map((alert) => (
                <div
                  key={alert.exam.id}
                  className="rounded-xl border border-coral/40 bg-coral/10 p-4"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-coral">
                    <TriangleAlert className="h-3.5 w-3.5" />
                    Exam alert
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-ink">
                    {alert.exam.title}{" "}
                    {alert.daysLeft === 0
                      ? "is today"
                      : `in ${alert.daysLeft} ${alert.daysLeft === 1 ? "day" : "days"}`}
                  </p>
                  <p className="mt-1 text-xs text-[#ffd4cb]">
                    {alert.incompleteCount} syllabus task
                    {alert.incompleteCount === 1 ? "" : "s"} (
                    {formatMinutes(alert.incompleteMinutes)}) still incomplete.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setNotificationsOpen(false);
                      switchTab("tools");
                    }}
                    className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-coral px-3 text-xs font-bold text-white"
                  >
                    Open Task List <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}

              {/* Date alert (short) */}
              <div className="rounded-xl border border-line bg-[#171b22] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-coral">
                  <TriangleAlert className="h-3.5 w-3.5" />
                  Date alert
                </div>
                {entries.length === 0 ? (
                  <>
                    <p className="mt-1.5 text-sm font-bold">No sessions logged yet</p>
                    <p className="mt-1 text-xs text-faded">Log your first session to start tracking.</p>
                  </>
                ) : neglected.length > 0 ? (
                  <>
                    <p className="mt-1.5 text-sm font-bold">
                      {neglected[0].subject} untouched for {neglected[0].daysSince} days
                    </p>
                    <p className="mt-1 text-xs text-faded">
                      Last studied {formatDate(neglected[0].lastDate)}
                      {neglected.length > 1 ? ` · +${neglected.length - 1} more due` : ""}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setNotificationsOpen(false);
                        prefillForm(neglected[0].subject, 25, neglected[0].lastTopic);
                      }}
                      className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-mustard px-3 text-xs font-bold text-[#08090c]"
                    >
                      Log {neglected[0].subject} <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </>
                ) : (
                  <>
                    <p className="mt-1.5 text-sm font-bold">All subjects studied recently</p>
                    <p className="mt-1 text-xs text-faded">Nothing left alone for 3+ days.</p>
                  </>
                )}
              </div>

              {/* Weekly goal alert (short) */}
              <div className="rounded-xl border border-line bg-[#171b22] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-mustard">
                  <Target className="h-3.5 w-3.5" />
                  Weekly target
                </div>
                {remainingMinutes > 0 ? (
                  <>
                    <p className="mt-1.5 text-sm font-bold">
                      {formatMinutesLong(remainingMinutes)} short of goal
                    </p>
                    <p className="mt-1 text-xs text-faded">
                      ~{dailyNeeded}m/day needed over the next 7 days.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setNotificationsOpen(false);
                        switchTab("tools");
                      }}
                      className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-xs font-bold text-ink hover:border-mustard/50"
                    >
                      Open Tools <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </>
                ) : (
                  <>
                    <p className="mt-1.5 text-sm font-bold">Weekly target reached</p>
                    <p className="mt-1 text-xs text-faded">
                      {formatMinutes(weekMinutes)} logged of {formatMinutes(goalMinutes)}.
                    </p>
                  </>
                )}
              </div>

              {/* Confidence alert (short) */}
              <div className="rounded-xl border border-line bg-[#171b22] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-teal-deep">
                  <LifeBuoy className="h-3.5 w-3.5" />
                  Confidence check
                </div>
                {weakest ? (
                  <>
                    <p className="mt-1.5 text-sm font-bold">
                      {weakest.subject} ({weakest.lowestConfidence}/5 confidence)
                    </p>
                    <p className="mt-1 text-xs text-faded">
                      Lowest rated subject · avg {weakest.averageConfidence.toFixed(1)}/5.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setNotificationsOpen(false);
                        prefillForm(weakest.subject, 25, weakest.lastTopic);
                      }}
                      className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-xs font-bold text-ink hover:border-mustard/50"
                    >
                      Plan {weakest.subject} <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </>
                ) : (
                  <>
                    <p className="mt-1.5 text-sm font-bold">No confidence ratings yet</p>
                    <p className="mt-1 text-xs text-faded">Rate sessions 1–5 to spot weak subjects.</p>
                  </>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      <LiveAssistantModal
        open={liveOpen}
        onClose={() => setLiveOpen(false)}
        today={today}
        subjects={knownSubjects}
        studentName={studentName}
        weekMinutes={weekMinutes}
        goalMinutes={goalMinutes}
        streak={streak}
        weakest={weakest}
        neglected={neglected}
        exams={exams}
        onSaveLog={addVoiceEntry}
      />

      <ChatSidebar
        open={chatSidebarOpen}
        onClose={() => setChatSidebarOpen(false)}
        today={today}
        subjects={knownSubjects}
        studentName={studentName}
        weekMinutes={weekMinutes}
        goalMinutes={goalMinutes}
        streak={streak}
        weakest={weakest}
        neglected={neglected}
        exams={exams}
        onSaveLog={addVoiceEntry}
      />

      {/* Mobile navigation */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-[#08090c]/45 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
        aria-label="Sections"
      >
        <div className="mx-auto grid max-w-md grid-cols-4">
          {(
            [
              { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
              { id: "history", label: "History", icon: HistoryIcon },
              { id: "analytics", label: "Analytics", icon: BarChart3 },
              { id: "tools", label: "Tools", icon: Timer },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => switchTab(id)}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-bold transition ${
                  active ? "text-coral" : "text-faded active:text-coral"
                }`}
              >
                {active && (
                  <span aria-hidden className="absolute top-0 h-0.5 w-8 rounded-full bg-coral" />
                )}
                <Icon className="h-5.5 w-5.5" />
                {label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast */}
      {toast && (
        <div
          key={toast.key}
          role="status"
          className="toast-in fixed bottom-20 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-2.5 rounded-2xl border border-line bg-[#171b22] px-4.5 py-3.5 text-sm font-bold text-ink shadow-xl md:bottom-6"
        >
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-teal-deep">
            <Check className="h-4 w-4" />
          </span>
          {toast.message}
        </div>
      )}

      {/* Confirmation dialog */}
      {confirm && (
        <div
          className="fixed inset-0 z-50 grid place-items-end bg-black/75 p-4 backdrop-blur-[2px] sm:place-items-center"
          role="dialog"
          aria-modal="true"
          aria-label="Please confirm"
          onClick={() => setConfirm(null)}
        >
          <div className="pop card w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-display text-2xl font-black">
              {confirm.kind === "entry"
                ? "Delete this session?"
                : confirm.kind === "clear"
                  ? "Clear every session?"
                  : confirm.kind === "name"
                    ? "Reset the saved name?"
                    : "Restore the sample week?"}
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-faded">
              {confirm.kind === "entry"
                ? `${confirm.entry.subject}${confirm.entry.topic ? ` · ${confirm.entry.topic}` : ""} · ${formatMinutes(confirm.entry.minutes)} on ${formatDateFull(confirm.entry.date)}. Your chart, goal progress and alerts will update straight away. This can't be undone.`
                : confirm.kind === "clear"
                  ? "All saved study sessions will be removed from this browser. Your weekly goal and exam countdowns stay. This can't be undone."
                  : confirm.kind === "name"
                    ? "The saved name will be cleared on this device only. Your study sessions, goals and exams will remain. You can enter a name again in setup."
                    : "Your current sessions will be replaced with the fictional sample week — 3 hours logged, Science untouched for 3 days, and a 10-hour goal."}
            </p>
            <div className="mt-6 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirm(null)}
                className="min-h-12 rounded-xl border-[1.5px] border-line bg-[#171b22] font-bold transition hover:border-mustard/50"
              >
                Keep it
              </button>
              <button
                type="button"
                onClick={runConfirmed}
                className={`min-h-12 rounded-xl font-bold text-white ${
                  confirm.kind === "reset" ? "bg-pine" : "bg-coral"
                }`}
              >
                {confirm.kind === "entry"
                  ? "Delete"
                  : confirm.kind === "clear"
                    ? "Clear all"
                    : confirm.kind === "name"
                      ? "Reset name"
                      : "Restore"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
