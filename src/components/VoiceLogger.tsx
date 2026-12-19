import { useState } from "react";
import { MessageSquare, Radio } from "lucide-react";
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
  onOpenChat?: () => void;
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
  onOpenChat,
}: VoiceLoggerProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const liveOpen = controlledOpen ?? internalOpen;
  const setLiveOpen = (next: boolean) => {
    setInternalOpen(next);
    onLiveOpenChange?.(next);
  };

  return (
    <>
      <section
        className="card flex flex-col items-stretch gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-5"
        aria-label="AI voice assistant"
      >
        <div className="flex w-full items-center gap-2 sm:w-auto sm:shrink-0">
          {onOpenChat && (
            <button
              type="button"
              onClick={onOpenChat}
              className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl border border-mustard/40 bg-mustard/15 px-3 text-sm font-bold text-mustard transition hover:bg-mustard hover:text-[#08090c] sm:flex-none sm:px-4"
            >
              <MessageSquare className="h-4 w-4" /> Chat
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              unlockAudio();
              setLiveOpen(true);
            }}
            className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-mustard px-3 text-sm font-bold text-[#08090c] transition hover:bg-[#f7c55f] sm:flex-none sm:px-5"
          >
            <Radio className="h-4.5 w-4.5" /> {liveOpen ? "Live Active" : "Open Live"}
          </button>
        </div>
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
