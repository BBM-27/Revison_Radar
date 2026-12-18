let sharedAudioCtx: AudioContext | null = null;
let activeSource: AudioBufferSourceNode | null = null;
let speechToken = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!sharedAudioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
  }
  return sharedAudioCtx;
}

export function unlockAudio() {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    // Play a 1-sample silent buffer to permanently unlock AudioContext on user gesture
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    /* ignore */
  }
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function fallbackBrowserSpeak(
  clean: string,
  token: number,
  options?: { onStart?: () => void; onEnd?: () => void },
) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    options?.onEnd?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.rate = 1.02;
    utterance.pitch = 1.04;
    utterance.onstart = () => {
      if (token === speechToken) options?.onStart?.();
    };
    utterance.onend = () => {
      if (token === speechToken) options?.onEnd?.();
    };
    utterance.onerror = () => {
      if (token === speechToken) options?.onEnd?.();
    };
    window.speechSynthesis.speak(utterance);
  } catch {
    options?.onEnd?.();
  }
}

export async function playWavBase64(
  audioBase64: string,
  options?: {
    muted?: boolean;
    onStart?: () => void;
    onEnd?: () => void;
  },
): Promise<boolean> {
  if (options?.muted || typeof window === "undefined") {
    options?.onEnd?.();
    return true;
  }
  const ctx = getAudioContext();
  if (!ctx) return false;

  stopSpeaking();
  const token = ++speechToken;
  try {
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    const arrayBuffer = base64ToArrayBuffer(audioBase64);
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    if (token !== speechToken) return true;

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);
    activeSource = source;

    source.onended = () => {
      if (activeSource === source) activeSource = null;
      if (token === speechToken) options?.onEnd?.();
    };

    options?.onStart?.();
    source.start(0);
    return true;
  } catch {
    return false;
  }
}

export function speakText(
  text: string,
  options?: {
    muted?: boolean;
    onStart?: () => void;
    onEnd?: () => void;
  },
) {
  if (options?.muted || typeof window === "undefined") {
    options?.onEnd?.();
    return;
  }

  const clean = text
    .replace(/[*_`#>-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) {
    options?.onEnd?.();
    return;
  }

  stopSpeaking();
  const token = ++speechToken;

  void (async () => {
    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "tts", text: clean }),
      });

      if (token !== speechToken) return;

      if (res.ok) {
        const data = (await res.json()) as { audioBase64?: string };
        const ctx = getAudioContext();
        if (data.audioBase64 && ctx && token === speechToken) {
          if (ctx.state === "suspended") {
            await ctx.resume();
          }
          const arrayBuffer = base64ToArrayBuffer(data.audioBase64);
          const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
          if (token !== speechToken) return;

          const source = ctx.createBufferSource();
          source.buffer = audioBuffer;
          source.connect(ctx.destination);
          activeSource = source;

          source.onended = () => {
            if (activeSource === source) activeSource = null;
            if (token === speechToken) options?.onEnd?.();
          };

          options?.onStart?.();
          source.start(0);
          return;
        }
      }
    } catch {
      /* Fallback to browser speech if AudioContext or network fails */
    }

    if (token === speechToken) {
      fallbackBrowserSpeak(clean, token, options);
    }
  })();
}

export function stopSpeaking() {
  speechToken += 1;
  if (activeSource) {
    try {
      activeSource.onended = null;
      activeSource.stop();
    } catch {
      /* already stopped */
    }
    activeSource = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}
