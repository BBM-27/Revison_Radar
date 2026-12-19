import { useState } from "react";
import { CalendarClock, Sparkles } from "lucide-react";
import { diffDaysISO, todayISO, type Exam, type StudyEntry, type SubjectStat } from "../lib/study";
import { AiCoach } from "./AiCoach";
import { SyllabusPlanner, type SyllabusPlan } from "./SyllabusPlanner";

type HubSection = "exams" | "ai";

export function ExamAiHub({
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
}: {
  studentName: string;
  exams: Exam[];
  subjects: string[];
  entries: StudyEntry[];
  weekMinutes: number;
  goalMinutes: number;
  streak: number;
  weakest: SubjectStat | null;
  neglected: { subject: string; daysSince: number; lastTopic: string }[];
  onAddExam: (exam: Exam) => void;
  onDeleteExam: (id: string) => void;
  onSyllabusCreated?: (plan: SyllabusPlan) => void;
  onPrefill: (subject: string, minutes?: number, topic?: string) => void;
  onToast: (message: string) => void;
}) {
  const [section, setSection] = useState<HubSection>("exams");
  const today = todayISO();

  const upcomingExams = [...exams]
    .filter((e) => e.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const nextExam = upcomingExams[0] ?? null;
  const nextDays = nextExam ? diffDaysISO(today, nextExam.date) : null;

  const tabs: { id: HubSection; label: string; icon: typeof CalendarClock; badge?: string }[] = [
    {
      id: "exams",
      label: "Exams & Syllabus",
      icon: CalendarClock,
      badge: exams.length > 0 ? String(exams.length) : undefined,
    },
    {
      id: "ai",
      label: "AI Study Coach",
      icon: Sparkles,
    },
  ];

  return (
    <section className="card mt-5 p-5 sm:p-6" aria-label="Exams, syllabus planner, and AI coach">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.16em] text-mustard uppercase">
            <Sparkles className="h-4 w-4" /> Unified Exam &amp; AI Hub
          </p>
          <h3 className="mt-1 font-display text-2xl font-black tracking-tight text-ink">
            Exams, Syllabus &amp; AI Coach
          </h3>
        </div>

        {nextExam && nextDays !== null && (
          <span className="inline-flex items-center gap-2 rounded-full border border-mustard/40 bg-mustard/10 px-3.5 py-1.5 text-xs font-bold text-mustard">
            <CalendarClock className="h-3.5 w-3.5" />
            {nextExam.title} · {nextDays === 0 ? "Today" : `${nextDays}d left`}
          </span>
        )}
      </div>

      {/* Segmented Switcher */}
      <div
        className="mt-4 flex flex-wrap gap-2 rounded-2xl border border-line bg-cream p-1.5"
        role="tablist"
        aria-label="Exam Hub sections"
      >
        {tabs.map(({ id, label, icon: Icon, badge }) => {
          const active = section === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSection(id)}
              className={`inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl px-3.5 text-xs font-bold whitespace-nowrap transition sm:text-sm ${
                active
                  ? "bg-mustard text-[#08090c]"
                  : "text-faded hover:bg-white/5 hover:text-ink"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
              {badge && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                    active ? "bg-[#08090c]/20 text-[#08090c]" : "bg-white/10 text-ink"
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-5">
        {section === "exams" && (
          <SyllabusPlanner
            embedded
            studentName={studentName}
            exams={exams}
            subjects={subjects}
            entries={entries}
            weekMinutes={weekMinutes}
            goalMinutes={goalMinutes}
            streak={streak}
            weakest={weakest}
            neglected={neglected}
            onAddExam={onAddExam}
            onDeleteExam={onDeleteExam}
            onSyllabusCreated={onSyllabusCreated}
            onPrefill={onPrefill}
            onToast={onToast}
          />
        )}

        {section === "ai" && (
          <AiCoach
            embedded
            studentName={studentName}
            weekMinutes={weekMinutes}
            goalMinutes={goalMinutes}
            streak={streak}
            weakest={weakest}
            neglected={neglected}
            exams={exams}
            onPrefill={onPrefill}
            onSyllabusCreated={onSyllabusCreated}
          />
        )}
      </div>
    </section>
  );
}
