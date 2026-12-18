import { useEffect, useRef } from "react";

interface AudioVisualizerProps {
  mode: "idle" | "listening" | "speaking";
  stream?: MediaStream | null;
}

export function AudioVisualizer({ mode, stream }: AudioVisualizerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let audioCtx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let dataArray: Uint8Array<ArrayBuffer> | null = null;

    if (mode === "listening" && stream) {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtx = new AudioCtx();
        const source = audioCtx.createMediaStreamSource(stream);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.78;
        source.connect(analyser);
        dataArray = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      } catch {
        analyser = null;
      }
    }

    function draw(now: number) {
      if (!container || !canvas || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = container.clientWidth || 240;
      const height = 40;

      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const barCount = 24;
      const gap = 4;
      const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount);

      if (analyser && dataArray) {
        analyser.getByteFrequencyData(dataArray);
      }

      for (let i = 0; i < barCount; i += 1) {
        let level = 0.08;
        if (mode === "listening") {
          if (dataArray) {
            const bin = Math.min(
              dataArray.length - 1,
              Math.floor((i / barCount) * (dataArray.length * 0.7)),
            );
            level = Math.max(0.12, dataArray[bin] / 255);
          } else {
            level = 0.25 + 0.55 * Math.abs(Math.sin(now * 0.006 + i * 0.45));
          }
        } else if (mode === "speaking") {
          const wave1 = Math.sin(now * 0.008 + i * 0.42);
          const wave2 = Math.cos(now * 0.013 - i * 0.28);
          level = 0.2 + 0.65 * Math.abs(wave1 * 0.6 + wave2 * 0.4);
        }

        const barH = Math.max(3, level * (height - 8));
        const x = i * (barWidth + gap);
        const y = (height - barH) / 2;

        ctx.fillStyle =
          mode === "listening"
            ? "#e85d3f"
            : mode === "speaking"
              ? "#f2b63f"
              : "rgba(246, 241, 229, 0.24)";

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, barWidth / 2);
        ctx.fill();
      }

      if (mode !== "idle") {
        rafId = window.requestAnimationFrame(draw);
      }
    }

    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
      }
    };
  }, [mode, stream]);

  return (
    <div
      ref={containerRef}
      className="h-10 w-full overflow-hidden rounded-xl border border-line/60 px-2"
    >
      <canvas
        ref={canvasRef}
        aria-hidden
        className="block h-full w-full"
        style={{ width: "100%", height: "40px" }}
      />
    </div>
  );
}
