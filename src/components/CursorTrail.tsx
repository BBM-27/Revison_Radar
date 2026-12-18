import { useEffect, useRef } from "react";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  decay: number;
  color: string;
}

const COLORS = ["#f2b63f", "#f6f1e5", "#0e8a6d", "#e85d3f"];

export function CursorTrail() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    const particles: Particle[] = [];
    const pointer = { x: -999, y: -999, active: false };
    let lastSpawnX = -999;
    let lastSpawnY = -999;

    function resize() {
      if (!canvas || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function spawnAt(cx: number, cy: number) {
      pointer.x = cx;
      pointer.y = cy;
      pointer.active = true;

      const dist = Math.hypot(cx - lastSpawnX, cy - lastSpawnY);
      if (dist >= 9) {
        lastSpawnX = cx;
        lastSpawnY = cy;
        particles.push({
          x: cx + (Math.random() - 0.5) * 6,
          y: cy + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 0.65,
          vy: (Math.random() - 0.5) * 0.65 - 0.15,
          size: Math.random() * 1.8 + 2.0,
          alpha: 0.85,
          decay: 0.022 + Math.random() * 0.01,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
        });
        if (particles.length > 55) {
          particles.splice(0, particles.length - 55);
        }
      }
    }

    function onPointerMove(e: PointerEvent) {
      spawnAt(e.clientX, e.clientY);
    }

    function onTouchMove(e: TouchEvent) {
      if (e.touches.length > 0) {
        spawnAt(e.touches[0].clientX, e.touches[0].clientY);
      }
    }

    function onPointerLeave() {
      pointer.active = false;
    }

    function render() {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);

      // Soft celestial cursor halo
      if (pointer.active) {
        const halo = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 84);
        halo.addColorStop(0, "rgba(242, 182, 63, 0.14)");
        halo.addColorStop(0.5, "rgba(246, 241, 229, 0.05)");
        halo.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, 84, 0, Math.PI * 2);
        ctx.fill();
      }

      // Update & draw stardust trail + constellation links
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.alpha -= p.decay;

        if (p.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }

        // Connect adjacent trail particles with constellation lines
        if (i > 0) {
          const prev = particles[i - 1];
          const d = Math.hypot(p.x - prev.x, p.y - prev.y);
          if (d < 54) {
            ctx.save();
            ctx.strokeStyle = "#f2b63f";
            ctx.globalAlpha = Math.min(p.alpha, prev.alpha) * 0.34;
            ctx.lineWidth = 1.1;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(prev.x, prev.y);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
            ctx.restore();
          }
        }

        const radius = p.size * p.alpha + 0.5;
        ctx.save();
        ctx.globalAlpha = p.alpha * 0.28;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius * 1.65, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    }

    resize();
    rafId = window.requestAnimationFrame(render);
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerMove, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchstart", onTouchMove, { passive: true });
    document.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("touchend", onPointerLeave, { passive: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerMove);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchstart", onTouchMove);
      document.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("touchend", onPointerLeave);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 z-50" />;
}
