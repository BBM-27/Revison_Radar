import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Minus,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Sparkles,
  Upload,
} from "lucide-react";
import { formatMinutes } from "../lib/study";
import { STUDY_TRACKS, studyMusic } from "../lib/studyMusic";
import { PixelStudyRoom } from "./PixelStudyRoom";

const DISK_IMAGES: Record<string, string> = {
  rain: "/study-zone/disks/rain.png",
  piano: "/study-zone/disks/piano.png",
  drone: "/study-zone/disks/drone.png",
  lofi: "/study-zone/disks/lofi.png",
};

function LiveDigitalClockCard() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const hours24 = now.getHours();
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = String(hours24 % 12 || 12).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  const seconds = String(now.getSeconds()).padStart(2, "0");
  const dateStr = now.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  return (
    <div className="card flex flex-col items-center justify-center px-5 py-6 text-center">
      <p className="font-mono text-xs font-semibold tracking-wider text-faded uppercase">
        {dateStr}
      </p>
      <div className="mt-2 flex items-baseline justify-center gap-1.5 font-clock tabular-nums">
        <span className="text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">
          {hours12}:{minutes}
        </span>
        <span className="text-xl font-bold text-mustard sm:text-2xl">
          :{seconds}
        </span>
        <span className="ml-1 text-xs font-bold text-faded">{period}</span>
      </div>
    </div>
  );
}

function CompactFocusClock({
  subjects,
  onFinish,
  onToast,
}: {
  subjects: string[];
  onFinish: (subject: string, minutes: number) => void;
  onToast: (message: string) => void;
}) {
  const [subject, setSubject] = useState(subjects[0] ?? "Maths");
  const [targetMinutes, setTargetMinutes] = useState(25);
  const [remainingSeconds, setRemainingSeconds] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  const totalSeconds = targetMinutes * 60;
  const elapsedMinutes = Math.max(1, Math.round((totalSeconds - remainingSeconds) / 60));
  const mm = String(Math.floor(remainingSeconds / 60)).padStart(2, "0");
  const ss = String(remainingSeconds % 60).padStart(2, "0");
  const pct = totalSeconds > 0 ? Math.min(100, ((totalSeconds - remainingSeconds) / totalSeconds) * 100) : 0;

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          setRunning(false);
          onToast(`Focus sprint finished: ${targetMinutes}m ${subject}`);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, onToast, subject, targetMinutes]);

  function applyPreset(mins: number) {
    const clamped = Math.max(5, Math.min(180, mins));
    setRunning(false);
    setTargetMinutes(clamped);
    setRemainingSeconds(clamped * 60);
  }

  function adjustMinutes(delta: number) {
    const nextMins = Math.max(5, Math.min(180, targetMinutes + delta));
    setTargetMinutes(nextMins);
    setRemainingSeconds((prev) => {
      if (!running && prev === targetMinutes * 60) return nextMins * 60;
      return Math.max(0, Math.min(180 * 60, prev + delta * 60));
    });
  }

  function resetTimer() {
    setRunning(false);
    setRemainingSeconds(targetMinutes * 60);
  }

  const finished = remainingSeconds === 0;
  const started = remainingSeconds < totalSeconds;

  return (
    <div className="card p-4" aria-label="Focus clock">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold tracking-wider text-mustard uppercase">
          Focus clock
        </span>
        <select
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          aria-label="Focus subject"
          className="h-7 rounded-lg border border-line bg-[#0c0e14] px-2 text-xs font-semibold text-ink focus:border-mustard focus:outline-none"
        >
          {subjects.map((sub) => (
            <option key={sub} value={sub}>
              {sub}
            </option>
          ))}
        </select>
      </div>

      {/* Digital Countdown */}
      <div className="mt-3 text-center">
        <p className="font-mono text-4xl font-black tracking-tight text-ink tabular-nums">
          {mm}:{ss}
        </p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-mustard transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Compact Time Adjust & Presets */}
      <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={() => adjustMinutes(-5)}
          aria-label="Subtract 5 minutes"
          className="inline-flex h-7 items-center gap-0.5 rounded-lg border border-line px-2 text-xs font-bold text-ink hover:border-mustard hover:text-mustard"
        >
          <Minus className="h-3 w-3" /> 5
        </button>

        {[15, 25, 45].map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => applyPreset(m)}
            className={`h-7 rounded-lg border px-2.5 text-xs font-bold transition ${
              targetMinutes === m && !started
                ? "border-mustard bg-mustard/15 text-mustard"
                : "border-line text-faded hover:text-ink"
            }`}
          >
            {m}m
          </button>
        ))}

        <button
          type="button"
          onClick={() => adjustMinutes(5)}
          aria-label="Add 5 minutes"
          className="inline-flex h-7 items-center gap-0.5 rounded-lg border border-line px-2 text-xs font-bold text-ink hover:border-mustard hover:text-mustard"
        >
          <Plus className="h-3 w-3" /> 5
        </button>
      </div>

      {/* Compact Transport Controls */}
      <div className="mt-3 flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => {
            if (finished) resetTimer();
            setRunning((v) => !v);
          }}
          className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-mustard px-3 text-xs font-bold text-[#08090c] hover:brightness-105"
        >
          {running ? (
            <>
              <Pause className="h-3.5 w-3.5" /> Pause
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" /> {finished ? "Restart" : started ? "Resume" : "Start"}
            </>
          )}
        </button>

        <button
          type="button"
          onClick={resetTimer}
          aria-label="Reset focus clock"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line text-faded hover:border-mustard hover:text-ink"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        {started && !running && (
          <button
            type="button"
            onClick={() => onFinish(subject, finished ? targetMinutes : elapsedMinutes)}
            className="inline-flex h-8 shrink-0 items-center rounded-lg border border-mustard/50 bg-mustard/15 px-3 text-xs font-bold text-mustard hover:bg-mustard hover:text-[#08090c]"
          >
            Log {finished ? targetMinutes : elapsedMinutes}m
          </button>
        )}
      </div>
    </div>
  );
}

export function StudyZoneView({
  subjects,
  onExit,
  onOpenLiveAi,
  onOpenChat,
  onFinishFocus,
  onToast,
}: {
  subjects: string[];
  onExit: () => void;
  onOpenLiveAi: () => void;
  onOpenChat?: () => void;
  onFinishFocus: (subject: string, minutes: number) => void;
  onToast: (message: string) => void;
}) {
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [trackIndex, setTrackIndex] = useState(0); // 0..3 built-in, 4 = custom upload slot
  const [customAudio, setCustomAudio] = useState<{ name: string; url: string } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const TOTAL_SLOTS = STUDY_TRACKS.length + 1; // 4 built-in + 1 upload slot
  const isCustomSlot = trackIndex === STUDY_TRACKS.length;
  const currentTrack = !isCustomSlot ? STUDY_TRACKS[trackIndex] : null;

  useEffect(() => {
    studyMusic.setVolume(0.38);

    return () => {
      studyMusic.stop();
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (customAudio?.url) URL.revokeObjectURL(customAudio.url);
    };
  }, [customAudio]);

  function stopCustomAudio() {
    if (audioRef.current) {
      audioRef.current.pause();
    }
  }

  async function startBuiltInTrack(trackId: string) {
    setMusicPlaying(false);
    try {
      await studyMusic.start(trackId);
      setMusicPlaying(true);
    } catch (error) {
      setMusicPlaying(false);
      console.error("Study music playback failed.", error);
      onToast("Music could not start. Tap Play again and check your phone's media volume.");
    }
  }

  async function toggleMusic() {
    if (isCustomSlot) {
      if (!customAudio) {
        fileInputRef.current?.click();
        return;
      }
      if (musicPlaying) {
        stopCustomAudio();
        setMusicPlaying(false);
      } else {
        studyMusic.stop();
        void audioRef.current?.play().catch(() => {});
        setMusicPlaying(true);
      }
      return;
    }

    if (musicPlaying) {
      studyMusic.stop();
      setMusicPlaying(false);
    } else if (currentTrack) {
      stopCustomAudio();
      await startBuiltInTrack(currentTrack.id);
    }
  }

  function selectTrack(idx: number) {
    const safeIdx = (idx + TOTAL_SLOTS) % TOTAL_SLOTS;
    setTrackIndex(safeIdx);

    if (safeIdx === STUDY_TRACKS.length) {
      studyMusic.stop();
      if (customAudio && audioRef.current) {
        void audioRef.current.play().catch(() => {});
        setMusicPlaying(true);
      } else {
        setMusicPlaying(false);
      }
      return;
    }

    stopCustomAudio();
    const nextBuiltIn = STUDY_TRACKS[safeIdx];
    void startBuiltInTrack(nextBuiltIn.id);
  }

  function handleUploadAudio(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (customAudio?.url) URL.revokeObjectURL(customAudio.url);
    const url = URL.createObjectURL(file);
    const cleanName = file.name.replace(/\.[^/.]+$/, "");
    setCustomAudio({ name: cleanName, url });
    setTrackIndex(STUDY_TRACKS.length);
    studyMusic.stop();
    setMusicPlaying(true);
    onToast(`Loaded custom track: ${cleanName}`);
    window.setTimeout(() => {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        void audioRef.current.play().catch(() => {});
      }
    }, 60);
  }

  return (
    <section id="study-zone" className="scroll-mt-24 pt-7 sm:pt-10" aria-label="Study Zone">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.16em] text-mustard uppercase">
            <Sparkles className="h-3.5 w-3.5" /> Immersive Study Zone
          </p>
          <h2 className="mt-1 font-display text-3xl font-black tracking-tight text-ink sm:text-4xl">
            Focus Sanctuary
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenLiveAi}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-mustard px-3.5 text-xs font-bold text-[#08090c] transition hover:brightness-105"
          >
            <Radio className="h-3.5 w-3.5" /> AI Live
          </button>
          {onOpenChat && (
            <button
              type="button"
              onClick={onOpenChat}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-mustard/40 bg-mustard/15 px-3 text-xs font-bold text-mustard transition hover:bg-mustard hover:text-[#08090c]"
            >
              <MessageSquare className="h-3.5 w-3.5" /> Chat
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              studyMusic.stop();
              onExit();
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line px-3 text-xs font-bold text-ink transition hover:border-coral hover:text-coral"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
          </button>
        </div>
      </div>

      {/* Main Grid: Mobile = Room → Clocks → Music Disk; Desktop = Room/Music left, Clocks right */}
      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        <div className="order-1 lg:col-span-7 lg:col-start-1 lg:row-start-1">
          <PixelStudyRoom />
        </div>

        <div className="order-3 lg:col-span-7 lg:col-start-1 lg:row-start-2">
          {/* Hidden audio element for custom uploaded track */}
          <audio ref={audioRef} src={customAudio?.url} loop preload="auto" />
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            onChange={handleUploadAudio}
            className="hidden"
          />

          {/* Circular Vinyl Music Disk with 3 controls */}
          <div className="flex items-center justify-center gap-5 pt-2" aria-label="Study music player">
            <button
              type="button"
              onClick={() => selectTrack(trackIndex - 1)}
              aria-label="Previous track"
              className="grid h-10 w-10 place-items-center rounded-full border border-line bg-[#101318] text-ink transition hover:border-mustard hover:text-mustard"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleMusic}
              aria-label={
                isCustomSlot && !customAudio
                  ? "Upload your own music"
                  : musicPlaying
                    ? "Pause music"
                    : "Play music"
              }
              className="group relative grid h-36 w-36 place-items-center overflow-hidden rounded-full border border-white/20 bg-[#0c0e14] shadow-2xl transition hover:border-mustard/60 sm:h-40 sm:w-40"
            >
              {isCustomSlot ? (
                <div
                  className="flex h-full w-full flex-col items-center justify-center rounded-full border-2 border-dashed border-mustard/45 bg-[#10131c] p-3 text-center"
                  style={{
                    animation: customAudio ? "orbit-cw 12s linear infinite" : "none",
                    animationPlayState: customAudio && musicPlaying ? "running" : "paused",
                  }}
                >
                  <Upload className="h-6 w-6 text-mustard" />
                  <span className="mt-1.5 line-clamp-2 text-[10px] font-bold text-ink">
                    {customAudio ? customAudio.name : "Upload Music"}
                  </span>
                </div>
              ) : (
                <img
                  src={DISK_IMAGES[currentTrack?.id || "lofi"]}
                  alt={currentTrack?.title || "Music disk"}
                  className="h-full w-full rounded-full object-cover"
                  style={{
                    animation: "orbit-cw 12s linear infinite",
                    animationPlayState: musicPlaying ? "running" : "paused",
                  }}
                />
              )}

              {/* Subtle center play/pause badge on hover or when paused */}
              {(!isCustomSlot || customAudio) && (
                <span
                  className={`absolute grid h-10 w-10 place-items-center rounded-full border border-white/25 bg-[#08090c]/65 text-mustard backdrop-blur-sm transition ${
                    musicPlaying ? "opacity-0 group-hover:opacity-100" : "opacity-100"
                  }`}
                >
                  {musicPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => selectTrack(trackIndex + 1)}
              aria-label="Next track"
              className="grid h-10 w-10 place-items-center rounded-full border border-line bg-[#101318] text-ink transition hover:border-mustard hover:text-mustard"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Right Column: Main Digital Live Clock + Compact Focus Clock below it */}
        <div className="order-2 space-y-4 lg:col-span-5 lg:col-start-8 lg:row-span-2 lg:row-start-1">
          <LiveDigitalClockCard />

          <CompactFocusClock
            subjects={subjects}
            onToast={onToast}
            onFinish={(subject, minutes) => {
              onFinishFocus(subject, minutes);
              onToast(`${formatMinutes(minutes)} of ${subject} ready to log.`);
            }}
          />
        </div>
      </div>
    </section>
  );
}
