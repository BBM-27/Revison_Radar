import { useEffect, useRef, useState } from "react";

interface UseHoldToTalkOptions {
  onAudioCaptured: (base64: string, mimeType: string) => Promise<void> | void;
}

export function useHoldToTalk({ onAudioCaptured }: UseHoldToTalkOptions) {
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const holdingRef = useRef(false);

  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [micError, setMicError] = useState("");

  function cleanupStream() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setMicStream(null);
  }

  useEffect(() => {
    return () => {
      holdingRef.current = false;
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      cleanupStream();
    };
  }, []);

  async function startHold() {
    if (holdingRef.current || processing) return;
    holdingRef.current = true;
    setMicError("");

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      holdingRef.current = false;
      setMicError("Microphone requires http://localhost:5173/ or HTTPS.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (!holdingRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      setMicStream(stream);
      chunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : MediaRecorder.isTypeSupported("audio/mp4")
            ? "audio/mp4"
            : "";

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        cleanupStream();
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        chunksRef.current = [];

        if (blob.size < 800) {
          setMicError("Hold the button a moment longer while speaking.");
          return;
        }

        setProcessing(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const result = typeof reader.result === "string" ? reader.result : "";
              resolve(result.split(",")[1] || "");
            };
            reader.onerror = () => reject(new Error("Read failed"));
            reader.readAsDataURL(blob);
          });

          await onAudioCaptured(base64, blob.type || "audio/webm");
        } catch {
          setMicError("Could not process audio. Type below instead.");
        }
        setProcessing(false);
      };

      recorderRef.current = recorder;
      recorder.start();
      setListening(true);
    } catch (err) {
      holdingRef.current = false;
      cleanupStream();
      setListening(false);
      const name = err instanceof Error ? err.name : "";
      setMicError(
        name === "NotAllowedError"
          ? "Mic permission was blocked by the browser. Allow mic access and try again."
          : "Could not access your microphone. Check your audio input device.",
      );
    }
  }

  function stopHold() {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    setListening(false);
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    } else {
      cleanupStream();
    }
  }

  return {
    listening,
    processing,
    micStream,
    micError,
    setMicError,
    startHold,
    stopHold,
  };
}
