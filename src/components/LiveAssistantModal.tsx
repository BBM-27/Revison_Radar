import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, MessageSquare, Mic, MicOff, PanelRightOpen, Send, Volume2, VolumeX, X } from "lucide-react";
import { formatMinutes, parseISODate, type Exam, type SubjectStat } from "../lib/study";
import { playWavBase64, speakText, stopSpeaking } from "../lib/speech";
import { useHandsFreeVoice } from "../lib/useHandsFreeVoice";
import { CurvedCloudVisualizer } from "./CurvedCloudVisualizer";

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

interface LiveAssistantModalProps {
  open: boolean;
  onClose: () => void;
  showChatSidebar?: boolean;
  onShowChatSidebarChange?: (open: boolean) => void;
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
}

export function LiveAssistantModal({
  open,
  onClose,
  showChatSidebar,
  onShowChatSidebarChange,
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
}: LiveAssistantModalProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [internalShowTranscript, setInternalShowTranscript] = useState(false);
  const showTranscript = showChatSidebar ?? internalShowTranscript;
  const setShowTranscript = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === "function" ? next(showTranscript) : next;
    setInternalShowTranscript(resolved);
    onShowChatSidebarChange?.(resolved);
  };
  const [textInput, setTextInput] = useState("");
  const [sending, setSending] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [micPaused, setMicPaused] = useState(false);

  useEffect(() => {
    if (!open) {
      stopSpeaking();
      setShowTranscript(false);
      return;
    }
    speakText("I'm listening. Ask any study doubt or tell me what you studied.", {
      muted,
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (showTranscript) {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
    }
  }, [messages, showTranscript]);

  async function sendToLiveAssistant(payload: { audioBase64?: string; mimeType?: string; text?: string }) {
    setSending(true);
    stopSpeaking();

    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "live_assistant",
          ...payload,
          includeAudio: !muted,
          today,
          subjects,
          studentName,
          weekMinutes,
          goalMinutes,
          streak,
          weakest,
          neglected,
          exams,
          history: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      if (!res.ok) {
        setSending(false);
        return;
      }

      const data = (await res.json()) as {
        transcript?: string;
        intent?: "log_session" | "answer" | "ignore";
        reply?: string;
        audioBase64?: string | null;
        log?: { subject?: string; topic?: string; minutes?: number; date?: string } | null;
      };

      // Ignore background noise / silence cleanly without polluting UI
      if (data.intent === "ignore" || (!data.transcript?.trim() && !payload.text)) {
        setSending(false);
        return;
      }

      const userText = (data.transcript || payload.text || "").trim();
      const assistantText = (data.reply || "").trim();
      if (!assistantText) {
        setSending(false);
        return;
      }

      let loggedSummary: string | undefined;
      if (data.intent === "log_session" && data.log?.subject) {
        const validDate =
          data.log.date && parseISODate(data.log.date) && data.log.date <= today
            ? data.log.date
            : today;
        const minutes = Math.max(1, Math.min(720, Math.round(Number(data.log.minutes) || 25)));
        const subject = String(data.log.subject).trim();
        const topic = String(data.log.topic || "").trim();

        onSaveLog({ subject, topic, minutes, confidence: 3, date: validDate });
        loggedSummary = `Logged ${subject}${topic ? ` · ${topic}` : ""} (${formatMinutes(minutes)})`;
      }

      setMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: "user", text: userText },
        { id: `a-${Date.now() + 1}`, role: "assistant", text: assistantText, loggedSummary },
      ]);

      if (data.audioBase64) {
        const played = await playWavBase64(data.audioBase64, {
          muted,
          onStart: () => setSpeaking(true),
          onEnd: () => setSpeaking(false),
        });
        if (!played) {
          speakText(assistantText, {
            muted,
            onStart: () => setSpeaking(true),
            onEnd: () => setSpeaking(false),
          });
        }
      } else {
        speakText(assistantText, {
          muted,
          onStart: () => setSpeaking(true),
          onEnd: () => setSpeaking(false),
        });
      }
    } finally {
      setSending(false);
    }
  }

  const {
    status: vadStatus,
    level: micLevel,
    error: micError,
    permissionState,
    requestMicPermission,
  } = useHandsFreeVoice({
    active: open && !micPaused,
    paused: sending || speaking,
    onUtterance: async (audioBase64, mimeType) => {
      await sendToLiveAssistant({ audioBase64, mimeType });
    },
  });

  if (!open) return null;

  const vizMode = speaking
    ? "speaking"
    : sending
      ? "thinking"
      : vadStatus === "hearing"
        ? "hearing"
        : vadStatus === "listening" || vadStatus === "calibrating"
          ? "listening"
          : "idle";

  const statusLabel = micPaused
    ? "Paused"
    : permissionState === "denied"
      ? "Mic blocked"
      : permissionState === "insecure"
        ? "Type mode"
        : speaking
          ? "Speaking"
          : sending
            ? "Thinking"
            : vadStatus === "calibrating"
              ? "Calibrating…"
              : vadStatus === "hearing"
                ? "Hearing you"
                : vadStatus === "listening"
                  ? "Live · Listening"
                  : "Live";

  function handleTextSubmit(e: FormEvent) {
    e.preventDefault();
    const clean = textInput.trim();
    if (!clean || sending) return;
    setTextInput("");
    void sendToLiveAssistant({ text: clean });
  }

  return (
    <>
      {/* Curved Cloud Visualizer in the dotted background behind all panels */}
      {createPortal(
        <div className="pointer-events-none fixed inset-x-0 bottom-14 z-[1] md:bottom-0">
          <CurvedCloudVisualizer mode={vizMode} level={micLevel} />
        </div>,
        document.body,
      )}

      {/* Right-Side AI Chatbot Assistant Sidebar */}
      {showTranscript && (
        <aside
          role="dialog"
          aria-label="AI Chatbot Assistant"
          className="slide-in-right fixed inset-y-0 right-0 z-[70] flex w-full max-w-sm flex-col border-l border-line bg-[#0c0f14]/95 p-4 text-ink shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-center justify-between border-b border-line pb-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-mustard" />
              <span className="text-sm font-bold text-ink">AI Chatbot Assistant</span>
            </div>
            <button
              type="button"
              onClick={() => setShowTranscript(false)}
              aria-label="Close chat sidebar"
              className="grid h-8 w-8 place-items-center rounded-lg text-faded hover:bg-white/10 hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div ref={scrollRef} className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1">
            {messages.length === 0 ? (
              <p className="py-6 text-center text-xs leading-relaxed text-faded">
                Ask any study doubt, plan a topic, or log a session by typing below or speaking live.
              </p>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                      msg.role === "user"
                        ? "bg-mustard font-semibold text-[#08090c]"
                        : "border border-line bg-white/[0.05] text-ink"
                    }`}
                  >
                    {msg.text}
                  </div>
                  {msg.loggedSummary && (
                    <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#6ee7b7]">
                      <CheckCircle2 className="h-3 w-3" /> {msg.loggedSummary}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleTextSubmit} className="mt-3 flex gap-2 border-t border-line pt-3">
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Type a doubt or study log…"
              aria-label="Type to AI chatbot assistant"
              className="input min-w-0 flex-1 text-xs"
            />
            <button
              type="submit"
              disabled={sending || !textInput.trim()}
              aria-label="Send message"
              className="grid min-h-11 w-11 shrink-0 place-items-center rounded-xl bg-mustard text-[#08090c] disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </aside>
      )}

      {/* Compact Floating Live Control Dock with Always-Visible Prompt Box */}
      <div
        role="region"
        aria-label="Live voice controls"
        className="pop fixed inset-x-3 bottom-20 z-[60] mx-auto flex max-w-xl flex-col gap-2 rounded-2xl border border-white/20 bg-[#0c0f14]/75 p-2.5 text-ink shadow-2xl backdrop-blur-md md:bottom-6"
      >
        {/* Visible Mic Permission / Error Banner */}
        {(micError || permissionState === "prompt" || permissionState === "denied" || permissionState === "insecure") && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e85d3f]/40 bg-[#e85d3f]/15 px-3 py-1.5 text-xs text-ink"
          >
            <span className="min-w-0 flex-1 text-[#ffd4cb]">
              {micError ||
                (permissionState === "prompt"
                  ? "Microphone permission is needed for voice input."
                  : "Microphone is not enabled.")}
            </span>
            {permissionState !== "insecure" && permissionState !== "unsupported" && (
              <button
                type="button"
                onClick={() => void requestMicPermission()}
                className="shrink-0 rounded-lg bg-mustard px-2.5 py-1 text-[11px] font-bold text-[#08090c] hover:brightness-105"
              >
                {permissionState === "denied" ? "Retry mic" : "Allow mic"}
              </button>
            )}
          </div>
        )}

        {/* Status + Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                vadStatus === "hearing"
                  ? "bg-coral"
                  : speaking
                    ? "bg-mustard"
                    : micPaused || permissionState === "denied" || permissionState === "insecure"
                      ? "bg-faded"
                      : "bg-teal-deep"
              }`}
            />
            <span className="font-mono text-xs font-semibold whitespace-nowrap">{statusLabel}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowTranscript((s) => !s)}
              aria-pressed={showTranscript}
              className={`inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-xs font-bold transition ${
                showTranscript
                  ? "border-mustard bg-mustard text-[#08090c]"
                  : "border-line text-ink hover:border-mustard/50"
              }`}
            >
              <PanelRightOpen className="h-3.5 w-3.5" />
              Chat sidebar
            </button>

            <button
              type="button"
              onClick={() => {
                if (permissionState === "prompt" || permissionState === "denied") {
                  void requestMicPermission();
                } else {
                  setMicPaused((p) => !p);
                }
              }}
              aria-label={micPaused ? "Resume mic" : "Pause mic"}
              className={`grid h-8 w-8 place-items-center rounded-full border transition ${
                micPaused || permissionState === "denied" || permissionState === "insecure"
                  ? "border-coral/50 text-coral"
                  : "border-line text-mustard"
              }`}
            >
              {micPaused ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => {
                if (!muted) stopSpeaking();
                setMuted((m) => !m);
              }}
              aria-label={muted ? "Unmute voice" : "Mute voice"}
              className="grid h-8 w-8 place-items-center rounded-full border border-line text-ink"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5 text-faded" /> : <Volume2 className="h-3.5 w-3.5 text-mustard" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="End live session"
              className="grid h-8 w-8 place-items-center rounded-full border border-line text-faded hover:border-coral/50 hover:text-coral"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Always-Visible Prompt Box */}
        <form onSubmit={handleTextSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Ask a doubt or log a session (e.g. Maths 30m matrices)…"
            aria-label="Prompt box for AI assistant"
            className="min-h-9 min-w-0 flex-1 rounded-xl border border-line bg-white/[0.05] px-3 text-xs text-ink placeholder:text-faded/70 focus:border-mustard focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !textInput.trim()}
            aria-label="Send prompt"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-mustard text-[#08090c] transition hover:brightness-105 disabled:opacity-45"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>
    </>
  );
}
