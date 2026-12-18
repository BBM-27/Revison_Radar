import { useState } from "react";
import { Radio, Sparkles } from "lucide-react";
import type { Exam, SubjectStat } from "../lib/study";
import { unlockAudio } from "../lib/speech";
import { LiveAssistantModal } from "./LiveAssistantModal";

interface ParsedVoiceLog {
  subject: string;
  topic: string;
  minutes: number;
  confidence: number;
  date: string;
}

interface VoiceLoggerProps {
  today: string;
  subjects: string[];
  studentName: string;
  weekMinutes: number;
  goalMinutes: number;
  streak: number;
  weakest: SubjectStat | null;
  neglected: Array<{ subject: string; daysSince: number; lastTopic: string }>;
  exams: Exam[];
  onSaveLog: (log: ParsedVoiceLog) => void;
  liveOpen?: boolean;
  onLiveOpenChange?: (open: boolean) => void;
}

export function VoiceLogger({
  today,
  subjects,
  studentName,
  weekMinutes,
  goalMinutes,
  streak,
  weakest,
  neglected,
  exams,
  onSaveLog,
  liveOpen: controlledOpen,
  onLiveOpenChange,
}: VoiceLoggerProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const liveOpen = controlledOpen ?? internalOpen;
  const setLiveOpen = (next: boolean) => {
    setInternalOpen(next);
    onLiveOpenChange?.(next);
  };

  return (
    <>
      <section className="card flex items-center justify-between gap-4 p-4 sm:p-5" aria-label="AI voice assistant">
        <p className="flex items-center gap-2 text-sm font-bold text-ink">
          <Sparkles className="h-4 w-4 text-mustard" /> AI Voice Assistant
        </p>

        <button
          type="button"
          onClick={() => {
            unlockAudio();
            setLiveOpen(true);
          }}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-mustard px-5 text-sm font-bold text-[#08090c] transition hover:bg-[#f7c55f]"
        >
          <Radio className="h-4.5 w-4.5" /> {liveOpen ? "Live Active" : "Open Live"}
        </button>
      </section>

      {controlledOpen === undefined && (
        <LiveAssistantModal
          open={liveOpen}
          onClose={() => setLiveOpen(false)}
          today={today}
          subjects={subjects}
          studentName={studentName}
          weekMinutes={weekMinutes}
          goalMinutes={goalMinutes}
          streak={streak}
          weakest={weakest}
          neglected={neglected}
          exams={exams}
          onSaveLog={onSaveLog}
        />
      )}
    </>
  );
}
