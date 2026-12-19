import { useCallback, useEffect, useRef, useState } from "react";

export type MicPermissionState =
  | "unknown"
  | "prompt"
  | "granted"
  | "denied"
  | "insecure"
  | "unsupported";

interface UseHandsFreeVoiceOptions {
  active: boolean;
  paused: boolean; // pause mic while AI is speaking or thinking
  onUtterance: (base64: string, mimeType: string) => Promise<void> | void;
}

export function useHandsFreeVoice({ active, paused, onUtterance }: UseHandsFreeVoiceOptions) {
  const [status, setStatus] = useState<"off" | "calibrating" | "listening" | "hearing" | "error">("off");
  const [level, setLevel] = useState(0);
  const [error, setError] = useState("");
  const [permissionState, setPermissionState] = useState<MicPermissionState>("unknown");
  const [retryToken, setRetryToken] = useState(0);

  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const onUtteranceRef = useRef(onUtterance);
  onUtteranceRef.current = onUtterance;

  const requestMicPermission = useCallback(async () => {
    setError("");
    if (!window.isSecureContext) {
      setPermissionState("insecure");
      setStatus("error");
      setError("Mobile browsers block mic on plain HTTP. Use HTTPS or localhost, or type below.");
      return false;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setPermissionState("unsupported");
      setStatus("error");
      setError("This browser does not support microphone capture. Use the prompt box below.");
      return false;
    }
    try {
      const tempStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      tempStream.getTracks().forEach((t) => t.stop());
      setPermissionState("granted");
      setRetryToken((n) => n + 1);
      return true;
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setPermissionState("denied");
        setError("Microphone blocked. Allow mic permission in browser settings, then tap Retry.");
      } else {
        setError("Could not access microphone. Check your device mic settings.");
      }
      setStatus("error");
      return false;
    }
  }, []);

  useEffect(() => {
    if (!active) {
      setStatus("off");
      setLevel(0);
      return;
    }

    if (!window.isSecureContext) {
      setPermissionState("insecure");
      setStatus("error");
      setError("Mobile browsers block mic on plain HTTP. Use HTTPS or localhost, or type below.");
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setPermissionState("unsupported");
      setStatus("error");
      setError("Microphone capture unavailable in this browser. Use the prompt box below.");
      return;
    }

    // Check existing permission state if supported
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then((perm) => {
          setPermissionState(perm.state as MicPermissionState);
          perm.onchange = () => {
            setPermissionState(perm.state as MicPermissionState);
            if (perm.state === "granted") setRetryToken((n) => n + 1);
          };
        })
        .catch(() => {
          /* ignore browsers that don't support microphone permission query */
        });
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
    let noiseFloor = 12;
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

        setPermissionState("granted");
        setError("");

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtx = new AudioCtx();
        if (audioCtx.state === "suspended") {
          await audioCtx.resume().catch(() => {});
        }

        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);

        const freqData = new Uint8Array(analyser.frequencyBinCount);
        const preferredMime =
          typeof MediaRecorder !== "undefined"
            ? MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
              ? "audio/webm;codecs=opus"
              : MediaRecorder.isTypeSupported("audio/webm")
                ? "audio/webm"
                : MediaRecorder.isTypeSupported("audio/mp4")
                  ? "audio/mp4"
                  : ""
            : "";

        setStatus("calibrating");

        const tick = (now: number) => {
          if (cancelled || !stream) return;

          if (audioCtx && audioCtx.state === "suspended") {
            void audioCtx.resume().catch(() => {});
          }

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
          const startBin = 2;
          const endBin = Math.min(freqData.length - 1, 40);
          for (let i = startBin; i <= endBin; i += 1) {
            speechSum += freqData[i];
          }
          const speechAvg = speechSum / (endBin - startBin + 1);

          // Calibrate ambient room noise during first 450ms
          if (now - startedAt < 450) {
            calibrationSamples.push(speechAvg);
            noiseFloor = Math.max(
              10,
              calibrationSamples.reduce((a, b) => a + b, 0) / calibrationSamples.length,
            );
            setStatus("calibrating");
            setLevel(0.05);
            rafId = window.requestAnimationFrame(tick);
            return;
          }

          // Slowly adapt noise floor when idle
          if (!speaking && speechAvg < noiseFloor + 10) {
            noiseFloor = noiseFloor * 0.96 + speechAvg * 0.04;
          }

          // More responsive threshold for both desktop & phone mics
          const triggerThreshold = Math.max(noiseFloor * 1.4, noiseFloor + 14);
          const isVoice = speechAvg > triggerThreshold;
          const normLevel = Math.min(1, Math.max(0, (speechAvg - noiseFloor) / 55));
          setLevel(normLevel);

          if (isVoice) {
            lastVoiceAt = now;
            if (!speaking) {
              speaking = true;
              speechStartAt = now;
              peakSpeechLevel = normLevel;
              setStatus("hearing");
              chunks = [];
              recorder = preferredMime
                ? new MediaRecorder(stream, { mimeType: preferredMime })
                : new MediaRecorder(stream);
              recorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) chunks.push(e.data);
              };
              recorder.onstop = async () => {
                const finalType = recorder?.mimeType || preferredMime || "audio/webm";
                const blob = new Blob(chunks, { type: finalType });
                chunks = [];
                if (blob.size < 800 || cancelled) return;

                const base64 = await new Promise<string>((resolve, reject) => {
                  const reader = new FileReader();
                  reader.onloadend = () => {
                    const result = typeof reader.result === "string" ? reader.result : "";
                    resolve(result.split(",")[1] || "");
                  };
                  reader.onerror = () => reject(new Error("Read failed"));
                  reader.readAsDataURL(blob);
                });
                await onUtteranceRef.current(base64, finalType);
              };
              recorder.start();
            } else {
              peakSpeechLevel = Math.max(peakSpeechLevel, normLevel);
              if (now - speechStartAt > 14000) {
                speaking = false;
                setStatus("listening");
                stopRecorder(false);
              }
            }
          } else if (speaking) {
            if (now - lastVoiceAt > 550) {
              speaking = false;
              setStatus("listening");
              const duration = now - speechStartAt;
              const isNoise = duration < 380 || peakSpeechLevel < 0.12;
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
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setPermissionState("denied");
          setError("Microphone permission denied. Tap Allow Mic or enable it in browser settings.");
        } else {
          setError("Could not open microphone. You can still type in the prompt box below.");
        }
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
  }, [active, retryToken]);

  return { status, level, error, permissionState, requestMicPermission };
}
