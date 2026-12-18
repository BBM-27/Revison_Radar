import { useEffect, useRef } from "react";

interface CurvedCloudVisualizerProps {
  mode: "idle" | "listening" | "hearing" | "thinking" | "speaking";
  level: number; // 0..1 normalized audio level
}

const LAYERS = [
  { color: "rgba(242, 182, 63, 0.36)", speed: 0.0022, freq: 2.1, phase: 0, ampScale: 1.0 },
  { color: "rgba(14, 138, 109, 0.32)", speed: -0.0017, freq: 2.7, phase: 1.6, ampScale: 0.85 },
  { color: "rgba(232, 93, 63, 0.24)", speed: 0.0028, freq: 1.8, phase: 3.1, ampScale: 0.72 },
  { color: "rgba(246, 241, 229, 0.22)", speed: -0.0024, freq: 3.2, phase: 4.5, ampScale: 0.6 },
];

export function CurvedCloudVisualizer({ mode, level }: CurvedCloudVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const levelRef = useRef(level);
  const modeRef = useRef(mode);

  levelRef.current = level;
  modeRef.current = mode;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let smoothLevel = 0.08;

    function draw(now: number) {
      if (!canvas || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth || window.innerWidth;
      const height = 128;

      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const m = modeRef.current;
      let target = levelRef.current;
      if (m === "speaking") {
        target = 0.38 + 0.32 * Math.abs(Math.sin(now * 0.006)) + 0.16 * Math.abs(Math.cos(now * 0.011));
      } else if (m === "thinking") {
        target = 0.2 + 0.12 * Math.sin(now * 0.004);
      } else if (m === "listening") {
        target = Math.max(0.08, target * 0.9);
      } else if (m === "idle") {
        target = 0.05;
      }

      smoothLevel += (target - smoothLevel) * 0.18;

      // Draw overlapping curved cloud hills rising from the bottom edge
      for (const layer of LAYERS) {
        ctx.save();
        const baseY = height - 12;
        const maxLift = 26 + smoothLevel * 74 * layer.ampScale;

        const grad = ctx.createLinearGradient(0, height - maxLift - 20, 0, height);
        grad.addColorStop(0, layer.color);
        grad.addColorStop(1, "rgba(8, 9, 12, 0)");

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, height);

        const steps = 40;
        for (let i = 0; i <= steps; i += 1) {
          const t = i / steps;
          const x = t * width;
          // Bell-curve envelope so the cloud swells cleanly in the center and tapers at screen edges
          const envelope = Math.sin(t * Math.PI);
          const wave =
            Math.sin(t * Math.PI * layer.freq + now * layer.speed + layer.phase) * 0.55 +
            Math.cos(t * Math.PI * (layer.freq * 1.4) - now * layer.speed * 1.3 + layer.phase) * 0.45;
          const lift = Math.max(4, envelope * maxLift * (0.65 + 0.35 * wave));
          const y = baseY - lift;
          ctx.lineTo(x, y);
        }

        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(draw);
    }

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="pointer-events-none w-full overflow-hidden">
      <canvas
        ref={canvasRef}
        aria-hidden
        className="block w-full"
        style={{ width: "100%", height: "128px" }}
      />
    </div>
  );
}
