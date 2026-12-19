import { useMemo, useState, type FormEvent } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock3,
  ListTodo,
  Plus,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import {
  addDaysISO,
  colourForSubject,
  diffDaysISO,
  formatDate,
  formatMinutes,
  todayISO,
  uid,
  type Exam,
} from "../lib/study";
import { SubjectDumpling } from "./SubjectDumpling";
import type { SyllabusPlan } from "./SyllabusPlanner";

export type TaskPriority = "high" | "medium" | "low";

export interface StudyTask {
  id: string;
  title: string;
  subject: string;
  minutes: number;
  dueDate: string; // YYYY-MM-DD
  priority: TaskPriority;
  completed: boolean;
  source: "manual" | "syllabus";
  examId?: string;
  examTitle?: string;
}

export const TASKS_STORAGE_KEY = "revision-radar-tasks-v1";

export function loadStudyTasks(): StudyTask[] {
  try {
    const raw = window.localStorage.getItem(TASKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Generates evenly distributed daily tasks from an AI-parsed syllabus plan
 * leading up to the exam date, placing Hard chapters earlier.
 */
export function buildTasksFromSyllabus(plan: SyllabusPlan, today = todayISO()): StudyTask[] {
  const daysLeft = Math.max(1, diffDaysISO(today, plan.examDate));
  // Reserve final day before exam for light recap when there are 4+ days
  const spreadDays = daysLeft >= 4 ? daysLeft - 1 : daysLeft;

  const flatChapters = plan.subjects.flatMap((sub) =>
    sub.chapters.map((ch) => ({
      subject: sub.name,
      chapter: ch,
      weight: ch.difficulty === "Hard" ? 0 : ch.difficulty === "Medium" ? 1 : 2,
    })),
  );

  // Schedule Hard chapters first so the student tackles them with fresh time
  flatChapters.sort((a, b) => a.weight - b.weight);

  return flatChapters.map((item, idx) => {
    const dayOffset = Math.floor((idx / Math.max(1, flatChapters.length)) * spreadDays);
    const dueDate = addDaysISO(today, Math.min(daysLeft, dayOffset));
    const priority: TaskPriority =
      item.chapter.difficulty === "Hard"
        ? "high"
        : item.chapter.difficulty === "Medium"
          ? "medium"
          : "low";

    return {
      id: uid(),
      title: item.chapter.name,
      subject: item.subject,
      minutes: Math.max(15, item.chapter.recommendedMinutes || 45),
      dueDate,
      priority,
      completed: Boolean(item.chapter.completed),
      source: "syllabus",
      examId: plan.examId,
      examTitle: plan.examTitle,
    };
  });
}

export function getExamTaskAlerts(exams: Exam[], tasks: StudyTask[], today = todayISO()) {
  const alerts: Array<{
    exam: Exam;
    daysLeft: number;
    incompleteCount: number;
    incompleteMinutes: number;
  }> = [];

  for (const exam of exams) {
    const daysLeft = diffDaysISO(today, exam.date);
    if (daysLeft < 0 || daysLeft > 7) continue;

    const matching = tasks.filter(
      (t) =>
        !t.completed &&
        (t.examId === exam.id ||
          (t.examTitle && t.examTitle.toLowerCase() === exam.title.toLowerCase()) ||
          t.subject.toLowerCase() === exam.subject.toLowerCase()),
    );

    if (matching.length > 0) {
      alerts.push({
        exam,
        daysLeft,
        incompleteCount: matching.length,
        incompleteMinutes: matching.reduce((s, t) => s + t.minutes, 0),
      });
    }
  }

  return alerts.sort((a, b) => a.daysLeft - b.daysLeft);
}

function priorityBadgeClass(priority: TaskPriority) {
  if (priority === "high") return "border-coral/40 bg-coral/15 text-[#fca5a5]";
  if (priority === "low") return "border-teal-deep/40 bg-teal-deep/15 text-[#6ee7b7]";
  return "border-mustard/40 bg-mustard/15 text-[#fde68a]";
}

export function StudyTaskList({
  tasks,
  subjects,
  exams,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onClearCompleted,
  onPrefill,
}: {
  tasks: StudyTask[];
  subjects: string[];
  exams: Exam[];
  onAddTask: (task: StudyTask) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onClearCompleted: () => void;
  onPrefill: (subject: string, minutes?: number, topic?: string) => void;
}) {
  const today = todayISO();
  const [view, setView] = useState<"list" | "roadmap">("list");
  const [filter, setFilter] = useState<"all" | "pending" | "done">("all");

  // Manual add task state
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState(subjects[0] ?? "Maths");
  const [minutes, setMinutes] = useState("30");
  const [dueDate, setDueDate] = useState(today);
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [error, setError] = useState("");

  const examAlerts = useMemo(() => getExamTaskAlerts(exams, tasks, today), [exams, tasks, today]);

  const completedCount = tasks.filter((t) => t.completed).length;
  const pendingCount = tasks.length - completedCount;
  const pendingMinutes = tasks.filter((t) => !t.completed).reduce((s, t) => s + t.minutes, 0);

  const filteredTasks = useMemo(() => {
    const base = tasks.filter((t) => {
      if (filter === "pending") return !t.completed;
      if (filter === "done") return t.completed;
      return true;
    });
    return [...base].sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      return a.dueDate.localeCompare(b.dueDate);
    });
  }, [tasks, filter]);

  const roadmapDays = useMemo(() => {
    const map = new Map<string, StudyTask[]>();
    for (const task of tasks) {
      const key = task.dueDate || today;
      const list = map.get(key) ?? [];
      list.push(task);
      map.set(key, list);
    }
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, dayTasks]) => ({
        date,
        dayTasks,
        totalMinutes: dayTasks.reduce((s, t) => s + t.minutes, 0),
        doneCount: dayTasks.filter((t) => t.completed).length,
      }));
  }, [tasks, today]);

  function handleAdd(e: FormEvent) {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) {
      setError("Enter a task name to add it to your list.");
      return;
    }
    const mins = Number(minutes);
    if (!Number.isFinite(mins) || mins < 5 || mins > 600) {
      setError("Time must be between 5 and 600 minutes.");
      return;
    }
    onAddTask({
      id: uid(),
      title: clean,
      subject: subject || subjects[0] || "Maths",
      minutes: Math.round(mins),
      dueDate: dueDate || today,
      priority,
      completed: false,
      source: "manual",
    });
    setTitle("");
    setError("");
  }

  return (
    <section className="card mt-5 p-5 sm:p-6" aria-label="Task list and timetable roadmap">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.16em] text-mustard uppercase">
            <ListTodo className="h-4 w-4" /> Task list &amp; timetable
          </p>
          <h3 className="mt-1 font-display text-2xl font-black tracking-tight text-ink">
            Study tasks &amp; roadmap
          </h3>
          <p className="mt-0.5 text-xs text-faded">
            {pendingCount} pending ({formatMinutes(pendingMinutes)}) · {completedCount} completed
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-line bg-cream p-1">
          <button
            type="button"
            onClick={() => setView("list")}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition ${
              view === "list" ? "bg-mustard text-[#08090c]" : "text-faded hover:text-ink"
            }`}
          >
            <ListTodo className="h-3.5 w-3.5" /> List
          </button>
          <button
            type="button"
            onClick={() => setView("roadmap")}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition ${
              view === "roadmap" ? "bg-mustard text-[#08090c]" : "text-faded hover:text-ink"
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" /> Roadmap
          </button>
        </div>
      </div>

      {/* Near-Exam Incomplete Syllabus Warning Banner */}
      {examAlerts.length > 0 && (
        <div className="mt-4 space-y-2" role="alert">
          {examAlerts.map((alert) => (
            <div
              key={alert.exam.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-coral/40 bg-coral/10 px-4 py-2.5 text-xs"
            >
              <span className="flex items-center gap-2 font-bold text-[#ffd4cb]">
                <TriangleAlert className="h-4 w-4 shrink-0 text-coral" />
                {alert.exam.title} is{" "}
                {alert.daysLeft === 0
                  ? "today"
                  : `in ${alert.daysLeft} ${alert.daysLeft === 1 ? "day" : "days"}`}{" "}
                — {alert.incompleteCount} task{alert.incompleteCount === 1 ? "" : "s"} (
                {formatMinutes(alert.incompleteMinutes)}) still incomplete.
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Manual Task Form */}
      <form
        onSubmit={handleAdd}
        className="mt-4 grid gap-2.5 rounded-2xl border border-line bg-transparent p-3.5 sm:grid-cols-12"
      >
        <input
          type="text"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setError("");
          }}
          placeholder="Add a custom study task…"
          aria-label="Task title"
          className="input min-h-10 text-sm sm:col-span-4"
        />

        <select
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          aria-label="Task subject"
          className="input min-h-10 text-xs sm:col-span-2"
        >
          {subjects.map((sub) => (
            <option key={sub} value={sub}>
              {sub}
            </option>
          ))}
        </select>

        <input
          type="number"
          min={5}
          max={600}
          step={5}
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
          aria-label="Estimated minutes"
          placeholder="Min"
          className="input min-h-10 text-xs sm:col-span-2"
        />

        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          aria-label="Task target date"
          className="input min-h-10 text-xs sm:col-span-2"
        />

        <div className="flex gap-1.5 sm:col-span-2">
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            aria-label="Task priority"
            className="input min-h-10 min-w-0 flex-1 px-2 text-xs"
          >
            <option value="high">High</option>
            <option value="medium">Med</option>
            <option value="low">Low</option>
          </select>
          <button
            type="submit"
            aria-label="Add task"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mustard text-[#08090c] hover:brightness-105"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        {error && <p className="text-xs font-semibold text-coral sm:col-span-12">{error}</p>}
      </form>

      {/* Filter Bar (List View) */}
      {view === "list" && (
        <>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {(["all", "pending", "done"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`rounded-full border px-3 py-1 text-xs font-bold capitalize transition ${
                    filter === f
                      ? "border-mustard bg-mustard/15 text-mustard"
                      : "border-line text-faded hover:text-ink"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            {completedCount > 0 && (
              <button
                type="button"
                onClick={onClearCompleted}
                className="text-xs font-bold text-faded hover:text-coral"
              >
                Clear completed
              </button>
            )}
          </div>

          {filteredTasks.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-faded">
              {tasks.length === 0
                ? "No tasks yet. Add one above, or upload a syllabus in Exams & Syllabus below to generate a full task roadmap."
                : "No tasks match this filter."}
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {filteredTasks.map((task) => {
                const colour = colourForSubject(task.subject);
                const overdue = !task.completed && task.dueDate < today;
                return (
                  <li
                    key={task.id}
                    className={`flex items-center gap-3 rounded-xl border border-line px-3.5 py-2.5 transition ${
                      task.completed ? "opacity-60" : ""
                    }`}
                    style={{ borderLeft: `3px solid ${colour.solid}` }}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      aria-label={`Mark ${task.title} as ${task.completed ? "incomplete" : "complete"}`}
                      className="shrink-0 text-mustard"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="h-5 w-5 text-[#34d399]" />
                      ) : (
                        <Circle className="h-5 w-5 text-faded" />
                      )}
                    </button>

                    <SubjectDumpling subject={task.subject} size={28} />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`truncate text-sm font-bold ${
                            task.completed ? "line-through text-faded" : "text-ink"
                          }`}
                        >
                          {task.title}
                        </span>
                        <span
                          className={`rounded-full border px-1.5 py-0.5 text-[10px] font-bold uppercase ${priorityBadgeClass(
                            task.priority,
                          )}`}
                        >
                          {task.priority}
                        </span>
                        {task.source === "syllabus" && (
                          <span className="rounded-full border border-line px-1.5 py-0.5 text-[10px] font-bold text-faded">
                            Syllabus
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-faded">
                        <span style={{ color: colour.ink }} className="font-bold">
                          {task.subject}
                        </span>
                        <span className={overdue ? "font-bold text-coral" : ""}>
                          · {task.dueDate === today ? "Today" : formatDate(task.dueDate)}
                          {overdue ? " (overdue)" : ""}
                        </span>
                        {task.examTitle && <span>· {task.examTitle}</span>}
                      </p>
                    </div>

                    <span className="shrink-0 font-mono text-xs font-bold text-ink tabular-nums">
                      <Clock3 className="mr-1 inline h-3 w-3 text-faded" />
                      {formatMinutes(task.minutes)}
                    </span>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onPrefill(task.subject, task.minutes, task.title)}
                        className="rounded-lg border border-line px-2 py-1 text-[11px] font-bold text-ink hover:border-mustard hover:bg-mustard hover:text-[#08090c]"
                      >
                        Log
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        aria-label={`Delete ${task.title}`}
                        className="grid h-8 w-8 place-items-center rounded-lg text-faded hover:bg-coral/15 hover:text-coral"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {/* Timetable Roadmap View */}
      {view === "roadmap" && (
        <div className="mt-4">
          {roadmapDays.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-faded">
              Upload a syllabus or add dated tasks to view your day-by-day timetable roadmap.
            </p>
          ) : (
            <ol className="relative space-y-4 border-l border-line pl-4">
              {roadmapDays.map(({ date, dayTasks, totalMinutes, doneCount }) => {
                const daysFromNow = diffDaysISO(today, date);
                const dayLabel =
                  daysFromNow === 0
                    ? "Today"
                    : daysFromNow === 1
                      ? "Tomorrow"
                      : daysFromNow < 0
                        ? "Overdue"
                        : `In ${daysFromNow} days`;
                return (
                  <li key={date} className="relative">
                    <span
                      className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ${
                        doneCount === dayTasks.length
                          ? "bg-[#34d399]"
                          : daysFromNow === 0
                            ? "bg-mustard"
                            : daysFromNow < 0
                              ? "bg-coral"
                              : "bg-line"
                      }`}
                    />
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h4 className="font-display text-sm font-bold text-ink">
                        {dayLabel} · <span className="text-faded">{formatDate(date)}</span>
                      </h4>
                      <span className="font-mono text-xs text-faded tabular-nums">
                        {doneCount}/{dayTasks.length} done · {formatMinutes(totalMinutes)}
                      </span>
                    </div>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {dayTasks.map((task) => {
                        const colour = colourForSubject(task.subject);
                        return (
                          <button
                            key={task.id}
                            type="button"
                            onClick={() => onToggleTask(task.id)}
                            className={`flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-left transition hover:border-mustard/50 ${
                              task.completed ? "opacity-55" : ""
                            }`}
                            style={{ borderLeft: `3px solid ${colour.solid}` }}
                          >
                            {task.completed ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34d399]" />
                            ) : (
                              <Circle className="h-4 w-4 shrink-0 text-faded" />
                            )}
                            <span className="min-w-0 flex-1 truncate text-xs font-bold text-ink">
                              {task.subject}: {task.title}
                            </span>
                            <span className="shrink-0 font-mono text-[11px] text-faded tabular-nums">
                              {formatMinutes(task.minutes)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
