import { useEffect, useRef, useState } from "react";

interface UseHandsFreeVoiceOptions {
  active: boolean;
  paused: boolean; // pause mic while AI is speaking or thinking
  onUtterance: (base64: string, mimeType: string) => Promise<void> | void;
}

export function useHandsFreeVoice({ active, paused, onUtterance }: UseHandsFreeVoiceOptions) {
  const [status, setStatus] = useState<"off" | "calibrating" | "listening" | "hearing" | "error">("off");
  const [level, setLevel] = useState(0);
  const [error, setError] = useState("");

  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const onUtteranceRef = useRef(onUtterance);
  onUtteranceRef.current = onUtterance;

  useEffect(() => {
    if (!active) {
      setStatus("off");
      setLevel(0);
      return;
    }

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setStatus("error");
      setError("Hands-free voice requires http://localhost:5173/ or HTTPS.");
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let stream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;
    let recorder: MediaRecorder | null = null;
    let chunks: Blob[] = [];
    let speaking = false;
    let speechStartAt = 0;
    let lastVoiceAt = 0;
    let peakSpeechLevel = 0;
    let noiseFloor = 18;
    const calibrationSamples: number[] = [];
    const startedAt = performance.now();

    function stopRecorder(discard: boolean) {
      if (!recorder || recorder.state === "inactive") return;
      if (discard) {
        recorder.ondataavailable = null;
        recorder.onstop = null;
      }
      recorder.stop();
    }

    async function startMic() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtx = new AudioCtx();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);

        const freqData = new Uint8Array(analyser.frequencyBinCount);
        const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : MediaRecorder.isTypeSupported("audio/webm")
            ? "audio/webm"
            : MediaRecorder.isTypeSupported("audio/mp4")
              ? "audio/mp4"
              : "";

        setStatus("calibrating");
        setError("");

        const tick = (now: number) => {
          if (cancelled || !stream) return;

          if (pausedRef.current) {
            if (speaking) {
              speaking = false;
              stopRecorder(true);
            }
            setLevel(0);
            rafId = window.requestAnimationFrame(tick);
            return;
          }

          analyser.getByteFrequencyData(freqData);
          // Focus on human speech band (~300Hz - 3400Hz)
          let speechSum = 0;
          const startBin = 3;
          const endBin = Math.min(freqData.length - 1, 36);
          for (let i = startBin; i <= endBin; i += 1) {
            speechSum += freqData[i];
          }
          const speechAvg = speechSum / (endBin - startBin + 1);

          // Calibrate ambient room noise during first 600ms
          if (now - startedAt < 600) {
            calibrationSamples.push(speechAvg);
            noiseFloor = Math.max(
              14,
              calibrationSamples.reduce((a, b) => a + b, 0) / calibrationSamples.length,
            );
            setStatus("calibrating");
            setLevel(0.05);
            rafId = window.requestAnimationFrame(tick);
            return;
          }

          // Slowly adapt noise floor when idle
          if (!speaking && speechAvg < noiseFloor + 12) {
            noiseFloor = noiseFloor * 0.96 + speechAvg * 0.04;
          }

          // Require clear voice energy above ambient noise floor
          const triggerThreshold = Math.max(noiseFloor * 1.65, noiseFloor + 24);
          const isVoice = speechAvg > triggerThreshold;
          const normLevel = Math.min(1, Math.max(0, (speechAvg - noiseFloor) / 65));
          setLevel(normLevel);

          if (isVoice) {
            lastVoiceAt = now;
            if (!speaking) {
              speaking = true;
              speechStartAt = now;
              peakSpeechLevel = normLevel;
              setStatus("hearing");
              chunks = [];
              recorder = mimeType
                ? new MediaRecorder(stream, { mimeType })
                : new MediaRecorder(stream);
              recorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) chunks.push(e.data);
              };
              recorder.onstop = async () => {
                const blob = new Blob(chunks, { type: recorder?.mimeType || "audio/webm" });
                chunks = [];
                if (blob.size < 2200 || cancelled) return;

                const base64 = await new Promise<string>((resolve, reject) => {
                  const reader = new FileReader();
                  reader.onloadend = () => {
                    const result = typeof reader.result === "string" ? reader.result : "";
                    resolve(result.split(",")[1] || "");
                  };
                  reader.onerror = () => reject(new Error("Read failed"));
                  reader.readAsDataURL(blob);
                });
                await onUtteranceRef.current(base64, blob.type || "audio/webm");
              };
              recorder.start();
            } else {
              peakSpeechLevel = Math.max(peakSpeechLevel, normLevel);
              if (now - speechStartAt > 12000) {
                speaking = false;
                setStatus("listening");
                stopRecorder(false);
              }
            }
          } else if (speaking) {
            if (now - lastVoiceAt > 650) {
              speaking = false;
              setStatus("listening");
              const duration = now - speechStartAt;
              // Discard short noises or weak ambient spikes
              const isNoise = duration < 700 || peakSpeechLevel < 0.22;
              stopRecorder(isNoise);
            }
          } else {
            setStatus("listening");
          }

          rafId = window.requestAnimationFrame(tick);
        };

        rafId = window.requestAnimationFrame(tick);
      } catch (err) {
        if (cancelled) return;
        setStatus("error");
        const name = err instanceof Error ? err.name : "";
        setError(
          name === "NotAllowedError"
            ? "Mic permission blocked. Allow mic access at http://localhost:5173/."
            : "Could not open microphone.",
        );
      }
    }

    void startMic();

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      stopRecorder(true);
      if (stream) stream.getTracks().forEach((t) => t.stop());
      if (audioCtx) void audioCtx.close().catch(() => {});
    };
  }, [active]);

  return { status, level, error };
}
