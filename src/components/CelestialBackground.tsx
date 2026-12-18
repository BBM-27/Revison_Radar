import { useEffect, useRef } from "react";

interface Dot {
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseRadius: number;
  phase: number;
  speed: number;
}

export function CelestialBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rafId = 0;
    let width = 0;
    let height = 0;
    let dots: Dot[] = [];
    const pointer = { x: -9999, y: -9999, active: false };

    function initDots() {
      if (!canvas || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const spacing = width < 640 ? 34 : 38;
      const nextDots: Dot[] = [];
      for (let y = spacing / 2; y < height; y += spacing) {
        for (let x = spacing / 2; x < width; x += spacing) {
          const jitterX = (Math.random() - 0.5) * 6;
          const jitterY = (Math.random() - 0.5) * 6;
          nextDots.push({
            homeX: x + jitterX,
            homeY: y + jitterY,
            x: x + jitterX,
            y: y + jitterY,
            vx: 0,
            vy: 0,
            baseRadius: Math.random() * 0.7 + 0.85,
            phase: Math.random() * Math.PI * 2,
            speed: Math.random() * 0.0014 + 0.0006,
          });
        }
      }
      dots = nextDots;
    }

    function onPointerMove(e: PointerEvent) {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    }

    function onTouchMove(e: TouchEvent) {
      if (e.touches.length > 0) {
        pointer.x = e.touches[0].clientX;
        pointer.y = e.touches[0].clientY;
        pointer.active = true;
      }
    }

    function onPointerLeave() {
      pointer.active = false;
    }

    function render(now: number) {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);

      const attractRadius = 150;

      for (const dot of dots) {
        const driftX = reducedMotion ? 0 : Math.sin(now * dot.speed + dot.phase) * 2.2;
        const driftY = reducedMotion ? 0 : Math.cos(now * dot.speed * 0.9 + dot.phase) * 2.2;
        let targetX = dot.homeX + driftX;
        let targetY = dot.homeY + driftY;
        let pull = 0;

        if (pointer.active && !reducedMotion) {
          const dx = pointer.x - dot.homeX;
          const dy = pointer.y - dot.homeY;
          const dist = Math.hypot(dx, dy);
          if (dist < attractRadius && dist > 0.001) {
            pull = 1 - dist / attractRadius;
            const strength = pull * pull * 26;
            targetX += (dx / dist) * strength;
            targetY += (dy / dist) * strength;
          }
        }

        dot.vx = (dot.vx + (targetX - dot.x) * 0.14) * 0.74;
        dot.vy = (dot.vy + (targetY - dot.y) * 0.14) * 0.74;
        dot.x += dot.vx;
        dot.y += dot.vy;

        const twinkle = reducedMotion ? 0.2 : 0.16 + 0.12 * Math.sin(now * dot.speed * 1.4 + dot.phase);
        const alpha = Math.min(0.85, twinkle + pull * 0.55);
        const r = dot.baseRadius + pull * 1.15;

        ctx.fillStyle =
          pull > 0.12
            ? `rgba(242, 182, 63, ${alpha.toFixed(3)})`
            : `rgba(246, 241, 229, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    }

    initDots();
    rafId = window.requestAnimationFrame(render);
    window.addEventListener("resize", initDots);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerMove, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchstart", onTouchMove, { passive: true });
    document.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("touchend", onPointerLeave, { passive: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", initDots);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerMove);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchstart", onTouchMove);
      document.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("touchend", onPointerLeave);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 z-0" />;
}
