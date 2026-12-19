import { useEffect, useRef, useState, type FormEvent } from "react";
import { CheckCircle2, MessageSquare, Send, X } from "lucide-react";
import { formatMinutes, parseISODate, type Exam, type SubjectStat } from "../lib/study";
import { RichMessage } from "./RichMessage";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  loggedSummary?: string;
}

interface ParsedLog {
  subject: string;
  topic: string;
  minutes: number;
  confidence: number;
  date: string;
}

export function ChatSidebar({
  open,
  onClose,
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
}: {
  open: boolean;
  onClose: () => void;
  today: string;
  subjects: string[];
  studentName: string;
  weekMinutes: number;
  goalMinutes: number;
  streak: number;
  weakest: SubjectStat | null;
  neglected: Array<{ subject: string; daysSince: number; lastTopic: string }>;
  exams: Exam[];
  onSaveLog: (log: ParsedLog) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const clean = input.trim();
    if (!clean || sending) return;

    setInput("");
    setSending(true);
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: clean,
    };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "live_assistant",
          text: clean,
          today,
          subjects,
          studentName,
          weekMinutes,
          goalMinutes,
          streak,
          weakest,
          neglected,
          exams,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        reply?: string;
        log?: {
          subject?: string;
          topic?: string;
          minutes?: number;
          confidence?: number;
          date?: string;
        } | null;
      };
      if (!res.ok) {
        throw new Error(data.error || `AI request failed (HTTP ${res.status}).`);
      }
      if (!data.reply) {
        throw new Error("The AI returned an empty reply. Please try again.");
      }

      let loggedSummary: string | undefined;
      if (data.log && data.log.subject && typeof data.log.minutes === "number" && data.log.minutes > 0) {
        const logDate =
          data.log.date && parseISODate(data.log.date) && data.log.date <= today
            ? data.log.date
            : today;
        const minutes = Math.max(1, Math.min(1440, Math.round(data.log.minutes)));
        const confidence =
          typeof data.log.confidence === "number" &&
          data.log.confidence >= 1 &&
          data.log.confidence <= 5
            ? Math.round(data.log.confidence)
            : 3;

        onSaveLog({
          subject: data.log.subject.trim(),
          topic: (data.log.topic || "").trim(),
          minutes,
          confidence,
          date: logDate,
        });
        loggedSummary = `Logged ${data.log.subject.trim()} · ${formatMinutes(minutes)}`;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: data.reply || "I couldn't reach the AI coach right now. Try again in a moment.",
          loggedSummary,
        },
      ]);
    } catch (error) {
      const errorText =
        error instanceof TypeError
          ? "Network error — check your connection and try again."
          : error instanceof Error
            ? error.message
            : "Unexpected error while contacting the AI coach.";
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: errorText,
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <aside
      role="dialog"
      aria-label="AI Chat"
      className="slide-in-right fixed inset-y-0 right-0 z-[70] flex w-full max-w-sm flex-col border-l border-line bg-[#0c0f14]/95 p-4 text-ink shadow-2xl backdrop-blur-md"
    >
      <div className="flex items-center justify-between border-b border-line pb-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-mustard" />
          <span className="text-sm font-bold text-ink">AI Chat</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close chat"
          className="grid h-8 w-8 place-items-center rounded-lg text-faded hover:bg-white/10 hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div ref={scrollRef} className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1">
        {messages.length === 0 ? (
          <p className="py-6 text-center text-xs leading-relaxed text-faded">
            Ask study doubts, request a full preparation guide, or type a session to log.
          </p>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                  msg.role === "user"
                    ? "whitespace-pre-wrap bg-mustard font-semibold text-[#08090c]"
                    : "border border-line bg-white/[0.05] text-ink"
                }`}
              >
                {msg.role === "assistant" ? <RichMessage text={msg.text} /> : msg.text}
              </div>
              {msg.loggedSummary && (
                <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#6ee7b7]">
                  <CheckCircle2 className="h-3 w-3" /> {msg.loggedSummary}
                </span>
              )}
            </div>
          ))
        )}
        {sending && (
          <p className="text-xs text-faded">Thinking…</p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="mt-3 flex gap-2 border-t border-line pt-3">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type a doubt or study log…"
          aria-label="Type message to AI chat"
          className="input min-w-0 flex-1 text-xs"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          aria-label="Send message"
          className="grid min-h-11 w-11 shrink-0 place-items-center rounded-xl bg-mustard text-[#08090c] disabled:opacity-45"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </aside>
  );
}
