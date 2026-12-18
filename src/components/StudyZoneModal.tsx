import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Music,
  Pause,
  Play,
  Radio,
  Sparkles,
  Volume2,
} from "lucide-react";
import { formatMinutes } from "../lib/study";
import { STUDY_TRACKS, studyMusic } from "../lib/studyMusic";
import { FocusTimer } from "./Bonus";
import { CelestialClock } from "./CelestialClock";
import { PixelStudyRoom } from "./PixelStudyRoom";

export function StudyZoneView({
  subjects,
  onExit,
  onOpenLiveAi,
  onFinishFocus,
  onToast,
}: {
  subjects: string[];
  onExit: () => void;
  onOpenLiveAi: () => void;
  onFinishFocus: (subject: string, minutes: number) => void;
  onToast: (message: string) => void;
}) {
  const [musicPlaying, setMusicPlaying] = useState(true);
  const [trackIndex, setTrackIndex] = useState(0);
  const [volume, setVolume] = useState(0.38);

  useEffect(() => {
    studyMusic.setVolume(volume);
    studyMusic.start(STUDY_TRACKS[trackIndex].id);
    setMusicPlaying(true);

    return () => {
      studyMusic.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentTrack = STUDY_TRACKS[trackIndex];

  function toggleMusic() {
    if (musicPlaying) {
      studyMusic.stop();
      setMusicPlaying(false);
    } else {
      studyMusic.start(currentTrack.id);
      setMusicPlaying(true);
    }
  }

  function selectTrack(idx: number) {
    const safeIdx = (idx + STUDY_TRACKS.length) % STUDY_TRACKS.length;
    setTrackIndex(safeIdx);
    studyMusic.switchTrack(STUDY_TRACKS[safeIdx].id);
    if (!musicPlaying) {
      studyMusic.start(STUDY_TRACKS[safeIdx].id);
      setMusicPlaying(true);
    }
  }

  function handleVolumeChange(next: number) {
    setVolume(next);
    studyMusic.setVolume(next);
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
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-mustard px-4 text-xs font-bold text-[#08090c] transition hover:brightness-105 sm:text-sm"
          >
            <Radio className="h-4 w-4" /> AI Assistant Live
          </button>
          <button
            type="button"
            onClick={() => {
              studyMusic.stop();
              onExit();
            }}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line px-3.5 text-xs font-bold text-ink transition hover:border-coral hover:text-coral sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Dashboard
          </button>
        </div>
      </div>

      {/* Main Grid: Animated Pixel Study Room + Music Player on left, Clocks on right */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <PixelStudyRoom />

          {/* Attached Calm Music Player */}
          <div className="card p-4 sm:p-5" aria-label="Study music player">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-mustard/15 text-mustard">
                  <Music className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-bold text-ink">{currentTrack.title}</p>
                  <p className="text-xs text-faded">
                    {musicPlaying ? `Playing · ${currentTrack.subtitle}` : "Paused"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => selectTrack(trackIndex - 1)}
                  aria-label="Previous track"
                  className="grid h-9 w-9 place-items-center rounded-xl border border-line text-ink transition hover:border-mustard hover:text-mustard"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={toggleMusic}
                  aria-label={musicPlaying ? "Pause music" : "Play music"}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-mustard px-3.5 text-xs font-bold text-[#08090c] transition hover:brightness-105"
                >
                  {musicPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" /> Pause
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" /> Play
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => selectTrack(trackIndex + 1)}
                  aria-label="Next track"
                  className="grid h-9 w-9 place-items-center rounded-xl border border-line text-ink transition hover:border-mustard hover:text-mustard"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
              <div className="flex flex-wrap gap-1.5">
                {STUDY_TRACKS.map((track, idx) => {
                  const active = idx === trackIndex;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => selectTrack(idx)}
                      className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                        active
                          ? "border-mustard bg-mustard/15 text-mustard"
                          : "border-line text-faded hover:text-ink"
                      }`}
                    >
                      {track.title}
                    </button>
                  );
                })}
              </div>

              <label className="flex items-center gap-2 text-xs text-faded">
                <Volume2 className="h-4 w-4 text-mustard" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={volume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  aria-label="Music volume"
                  className="w-24 accent-[#f2b63f]"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Right Column: Main Live Clock + Focus Clock */}
        <div className="space-y-4 lg:col-span-5">
          <div className="card flex flex-col items-center justify-center p-4 sm:p-5">
            <CelestialClock />
          </div>

          <FocusTimer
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
