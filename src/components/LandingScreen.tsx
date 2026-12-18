import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, X } from "lucide-react";

interface LandingScreenProps {
  savedName: string;
  initialGoalHours: number;
  goalLocked: boolean;
  onStart: (name: string, goalHours: number, goalUpdated: boolean) => void;
}

interface Star {
  x: number;
  y: number;
  r: number;
  alpha: number;
  phase: number;
  speed: number;
}

interface PlanetDef {
  name: string;
  radiusX: number;
  radiusZ: number;
  tiltX: number;
  tiltZ: number;
  speed: number;
  angle: number;
  size: number;
  lightColor: string;
  midColor: string;
  darkColor: string;
  orbitColor: string;
  hasRing?: boolean;
  hasMoon?: boolean;
}

interface AsteroidDef {
  radiusX: number;
  radiusZ: number;
  yOffset: number;
  tiltX: number;
  tiltZ: number;
  angle: number;
  speed: number;
  size: number;
  shade: string;
  points: number[];
}

const PLANETS: PlanetDef[] = [
  {
    name: "Ember",
    radiusX: 165,
    radiusZ: 145,
    tiltX: 0.28,
    tiltZ: -0.14,
    speed: 0.65,
    angle: 0.4,
    size: 8.5,
    lightColor: "#fef3c7",
    midColor: "#f2b63f",
    darkColor: "#78350f",
    orbitColor: "rgba(242, 182, 63, 0.22)",
  },
  {
    name: "Terra",
    radiusX: 235,
    radiusZ: 215,
    tiltX: 0.22,
    tiltZ: 0.12,
    speed: 0.44,
    angle: 2.1,
    size: 12,
    lightColor: "#a7f3d0",
    midColor: "#0e8a6d",
    darkColor: "#022c22",
    orbitColor: "rgba(14, 138, 109, 0.2)",
    hasMoon: true,
  },
  {
    name: "Ares",
    radiusX: 300,
    radiusZ: 275,
    tiltX: 0.34,
    tiltZ: -0.08,
    speed: 0.31,
    angle: 4.3,
    size: 10,
    lightColor: "#fecaca",
    midColor: "#e85d3f",
    darkColor: "#450a0a",
    orbitColor: "rgba(232, 93, 63, 0.18)",
  },
  {
    name: "Kronos",
    radiusX: 430,
    radiusZ: 390,
    tiltX: 0.25,
    tiltZ: 0.16,
    speed: 0.19,
    angle: 5.5,
    size: 17,
    lightColor: "#fde68a",
    midColor: "#d97706",
    darkColor: "#451a03",
    orbitColor: "rgba(217, 119, 6, 0.18)",
    hasRing: true,
  },
  {
    name: "Boreas",
    radiusX: 525,
    radiusZ: 485,
    tiltX: 0.3,
    tiltZ: -0.18,
    speed: 0.13,
    angle: 1.3,
    size: 13.5,
    lightColor: "#e0f2fe",
    midColor: "#60a5fa",
    darkColor: "#172554",
    orbitColor: "rgba(96, 165, 250, 0.16)",
  },
];

// Extrusion layers behind the front face for true 3D pop-out depth
const TEXT_DEPTH_LAYERS = [
  { z: -14, color: "#1c1914" },
  { z: -12, color: "#2b241a" },
  { z: -10, color: "#3d3221" },
  { z: -8, color: "#524229" },
  { z: -6, color: "#6e5633" },
  { z: -4, color: "#8c6d3e" },
  { z: -2, color: "#ad874c" },
];

function createAsteroids(count: number): AsteroidDef[] {
  const shades = ["#a8a29e", "#78716c", "#d6d3d1", "#b45309", "#9ca3af"];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: count }, (_, i) => {
    // Stratified radius with sqrt weighting so outer space isn't sparser than inner space
    const t = (i + 0.5) / count;
    const r = 175 + Math.sqrt(t) * 445;
    const normalizedR = (r - 175) / 445;
    return {
      radiusX: r,
      radiusZ: r * (0.9 + ((i * 7) % 11) * 0.015),
      yOffset: Math.sin(i * 1.7) * 55,
      tiltX: ((i % 7) - 3) * 0.24,
      tiltZ: (((i * 3) % 7) - 3) * 0.22,
      angle: i * goldenAngle,
      speed: 0.28 - normalizedR * 0.16,
      size: 1.3 + (i % 4) * 0.55,
      shade: shades[i % shades.length],
      points: Array.from({ length: 6 }, (_, k) => 0.68 + ((i + k) % 5) * 0.11),
    };
  });
}

function rotatePoint3D(
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz = 0,
): { x: number; y: number; z: number } {
  // Rotate around Z
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  const x1 = x * cz - y * sz;
  const y1 = x * sz + y * cz;
  const z1 = z;

  // Rotate around X
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const x2 = x1;
  const y2 = y1 * cx - z1 * sx;
  const z2 = y1 * sx + z1 * cx;

  // Rotate around Y
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const x3 = x2 * cy + z2 * sy;
  const y3 = y2;
  const z3 = -x2 * sy + z2 * cy;

  return { x: x3, y: y3, z: z3 };
}

export function LandingScreen({
  savedName,
  initialGoalHours,
  goalLocked,
  onStart,
}: LandingScreenProps) {
  const backCanvasRef = useRef<HTMLCanvasElement>(null);
  const frontCanvasRef = useRef<HTMLCanvasElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const goalInputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef({ rx: 0.34, ry: -0.06, targetRx: 0.34, targetRy: -0.06 });

  const hasSavedName = savedName.trim().length > 0;
  const bothReady = hasSavedName && goalLocked;

  const [promptOpen, setPromptOpen] = useState(false);
  const [name, setName] = useState(savedName);
  const [goalDraft, setGoalDraft] = useState(String(initialGoalHours));
  const [error, setError] = useState("");
  const [tilt, setTilt] = useState({ rx: 6, ry: -4 });

  useEffect(() => {
    const backCanvas = backCanvasRef.current;
    const frontCanvas = frontCanvasRef.current;
    if (!backCanvas || !frontCanvas) return;
    const backCtx = backCanvas.getContext("2d");
    const frontCtx = frontCanvas.getContext("2d");
    if (!backCtx || !frontCtx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let stars: Star[] = [];
    const asteroids = createAsteroids(85);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let lastTime = performance.now();

    function setupCanvas(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function init() {
      if (!backCanvas || !frontCanvas || !backCtx || !frontCtx) return;
      width = window.innerWidth;
      height = window.innerHeight;
      setupCanvas(backCanvas, backCtx);
      setupCanvas(frontCanvas, frontCtx);

      const count = Math.min(220, Math.floor((width * height) / 7500));
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() * 1.35 + 0.35,
        alpha: Math.random() * 0.55 + 0.25,
        phase: Math.random() * Math.PI * 2,
        speed: Math.random() * 0.0012 + 0.0004,
      }));
    }

    function project(p: { x: number; y: number; z: number }, worldScale: number) {
      const focal = 920;
      const sx = p.x * worldScale;
      const sy = p.y * worldScale;
      const sz = p.z * worldScale;
      const depth = Math.max(180, focal - sz);
      const factor = focal / depth;
      return {
        x: width / 2 + sx * factor,
        y: height / 2 + sy * factor,
        z: sz,
        scale: factor * worldScale,
      };
    }

    function drawOrbitSegments(
      ctx: CanvasRenderingContext2D,
      planet: PlanetDef,
      camRx: number,
      camRy: number,
      worldScale: number,
      frontOnly: boolean,
    ) {
      const steps = 84;
      ctx.strokeStyle = planet.orbitColor;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      let drawing = false;

      for (let i = 0; i <= steps; i += 1) {
        const a = (i / steps) * Math.PI * 2;
        const localX = Math.cos(a) * planet.radiusX;
        const localZ = Math.sin(a) * planet.radiusZ;

        // Tilt the orbital plane, then apply camera rotation
        const tilted = rotatePoint3D(localX, 0, localZ, planet.tiltX, 0, planet.tiltZ);
        const cam = rotatePoint3D(tilted.x, tilted.y, tilted.z, camRx, camRy, 0);
        const proj = project(cam, worldScale);

        const isFront = proj.z >= 0;
        if (isFront === frontOnly) {
          if (!drawing) {
            ctx.moveTo(proj.x, proj.y);
            drawing = true;
          } else {
            ctx.lineTo(proj.x, proj.y);
          }
        } else {
          drawing = false;
        }
      }
      ctx.stroke();
    }

    function drawAsteroidBeltSegments(
      ctx: CanvasRenderingContext2D,
      camRx: number,
      camRy: number,
      worldScale: number,
      dt: number,
      frontOnly: boolean,
      advance: boolean,
    ) {
      for (const ast of asteroids) {
        if (advance && !reducedMotion) {
          ast.angle += ast.speed * dt;
        }
        const lx = Math.cos(ast.angle) * ast.radiusX;
        const lz = Math.sin(ast.angle) * ast.radiusZ;
        const tilted = rotatePoint3D(lx, ast.yOffset, lz, ast.tiltX, 0, ast.tiltZ);
        const cam = rotatePoint3D(tilted.x, tilted.y, tilted.z, camRx, camRy, 0);
        const proj = project(cam, worldScale);

        if ((proj.z >= 0) !== frontOnly) continue;

        const r = Math.max(0.8, ast.size * proj.scale);
        ctx.fillStyle = ast.shade;
        ctx.globalAlpha = proj.z >= 0 ? 0.85 : 0.45;
        ctx.beginPath();
        for (let k = 0; k < ast.points.length; k += 1) {
          const pa = (k / ast.points.length) * Math.PI * 2;
          const pr = r * ast.points[k];
          const px = proj.x + Math.cos(pa) * pr;
          const py = proj.y + Math.sin(pa) * pr;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawPlanet(
      ctx: CanvasRenderingContext2D,
      planet: PlanetDef,
      proj: { x: number; y: number; z: number; scale: number },
      timeSec: number,
    ) {
      const r = Math.max(3, planet.size * proj.scale);
      const centerX = width / 2;
      const centerY = height / 2;

      // Highlight faces the central Revision Radar sun
      const dx = centerX - proj.x;
      const dy = centerY - proj.y;
      const len = Math.hypot(dx, dy) || 1;
      const hx = proj.x + (dx / len) * r * 0.36;
      const hy = proj.y + (dy / len) * r * 0.36;

      // Planetary ring (back half)
      if (planet.hasRing) {
        ctx.save();
        ctx.translate(proj.x, proj.y);
        ctx.rotate(-0.32);
        ctx.strokeStyle = "rgba(253, 230, 138, 0.42)";
        ctx.lineWidth = Math.max(1.5, r * 0.22);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 2.05, r * 0.56, 0, Math.PI, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Subtle luminous halo
      const halo = ctx.createRadialGradient(proj.x, proj.y, r * 0.6, proj.x, proj.y, r * 2.2);
      halo.addColorStop(0, planet.orbitColor.replace(/[\d.]+\)$/, "0.35)"));
      halo.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, r * 2.2, 0, Math.PI * 2);
      ctx.fill();

      // 3D shaded sphere
      const grad = ctx.createRadialGradient(hx, hy, r * 0.1, proj.x, proj.y, r);
      grad.addColorStop(0, planet.lightColor);
      grad.addColorStop(0.45, planet.midColor);
      grad.addColorStop(1, planet.darkColor);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, r, 0, Math.PI * 2);
      ctx.fill();

      // Subtle rim light
      ctx.strokeStyle = "rgba(246, 241, 229, 0.18)";
      ctx.lineWidth = 0.75;
      ctx.stroke();

      // Planetary ring (front half)
      if (planet.hasRing) {
        ctx.save();
        ctx.translate(proj.x, proj.y);
        ctx.rotate(-0.32);
        ctx.strokeStyle = "rgba(253, 230, 138, 0.55)";
        ctx.lineWidth = Math.max(1.5, r * 0.22);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 2.05, r * 0.56, 0, 0, Math.PI);
        ctx.stroke();
        ctx.restore();
      }

      // Orbiting moon
      if (planet.hasMoon) {
        const ma = timeSec * 1.9;
        const mx = proj.x + Math.cos(ma) * r * 1.9;
        const my = proj.y + Math.sin(ma) * r * 0.75;
        const mr = Math.max(1.5, r * 0.28);
        ctx.fillStyle = "#e7e5e4";
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function render(now: number) {
      if (!backCtx || !frontCtx) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const timeSec = now / 1000;

      // Smoothly ease camera toward pointer target
      cameraRef.current.rx += (cameraRef.current.targetRx - cameraRef.current.rx) * 0.08;
      cameraRef.current.ry += (cameraRef.current.targetRy - cameraRef.current.ry) * 0.08;
      const camRx = cameraRef.current.rx;
      const camRy = cameraRef.current.ry;

      const worldScale = Math.min(1.05, Math.max(0.5, Math.min(width, height) / 920));

      backCtx.clearRect(0, 0, width, height);
      frontCtx.clearRect(0, 0, width, height);

      // 1. Twinkling starfield on back canvas
      for (const s of stars) {
        const twinkle = reducedMotion ? 1 : 0.6 + 0.4 * Math.sin(now * s.speed + s.phase);
        backCtx.fillStyle = `rgba(246, 241, 229, ${(s.alpha * twinkle).toFixed(3)})`;
        backCtx.beginPath();
        backCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        backCtx.fill();
      }

      // 2. Back halves of orbits & asteroid belt (behind Revision Radar)
      for (const planet of PLANETS) {
        drawOrbitSegments(backCtx, planet, camRx, camRy, worldScale, false);
      }
      drawAsteroidBeltSegments(backCtx, camRx, camRy, worldScale, dt, false, true);

      // 3. Front halves of orbits & asteroid belt (in front of Revision Radar)
      for (const planet of PLANETS) {
        drawOrbitSegments(frontCtx, planet, camRx, camRy, worldScale, true);
      }
      drawAsteroidBeltSegments(frontCtx, camRx, camRy, worldScale, dt, true, false);

      // 4. Advance and depth-sort planets into back (z < 0) or front (z >= 0)
      const projectedPlanets = PLANETS.map((planet) => {
        if (!reducedMotion) {
          planet.angle += planet.speed * dt;
        }
        const lx = Math.cos(planet.angle) * planet.radiusX;
        const lz = Math.sin(planet.angle) * planet.radiusZ;
        const tilted = rotatePoint3D(lx, 0, lz, planet.tiltX, 0, planet.tiltZ);
        const cam = rotatePoint3D(tilted.x, tilted.y, tilted.z, camRx, camRy, 0);
        return { planet, proj: project(cam, worldScale) };
      }).sort((a, b) => a.proj.z - b.proj.z);

      // Draw luminous 3D fading trails behind each planet
      for (const { planet, proj } of projectedPlanets) {
        const trailSteps = 24;
        const arcSpan = 0.85;
        const baseWidth = Math.max(1.5, planet.size * proj.scale * 0.65);

        let prev: { x: number; y: number; z: number } | null = null;
        for (let i = 0; i <= trailSteps; i += 1) {
          const t = i / trailSteps;
          const a = planet.angle - t * arcSpan;
          const tx = Math.cos(a) * planet.radiusX;
          const tz = Math.sin(a) * planet.radiusZ;
          const tilted = rotatePoint3D(tx, 0, tz, planet.tiltX, 0, planet.tiltZ);
          const cam = rotatePoint3D(tilted.x, tilted.y, tilted.z, camRx, camRy, 0);
          const tp = project(cam, worldScale);

          if (prev) {
            const targetCtx = (prev.z + tp.z) / 2 >= 0 ? frontCtx : backCtx;
            const fade = Math.pow(1 - t, 1.8);
            targetCtx.save();
            targetCtx.strokeStyle = planet.lightColor;
            targetCtx.globalAlpha = fade * 0.55;
            targetCtx.lineWidth = Math.max(0.6, baseWidth * fade);
            targetCtx.lineCap = "round";
            targetCtx.beginPath();
            targetCtx.moveTo(prev.x, prev.y);
            targetCtx.lineTo(tp.x, tp.y);
            targetCtx.stroke();
            targetCtx.restore();
          }
          prev = tp;
        }
      }

      for (const { planet, proj } of projectedPlanets) {
        const targetCtx = proj.z >= 0 ? frontCtx : backCtx;
        drawPlanet(targetCtx, planet, proj, timeSec);
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    }

    init();
    rafId = window.requestAnimationFrame(render);
    window.addEventListener("resize", init);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", init);
    };
  }, []);

  useEffect(() => {
    if (!promptOpen) return;
    const t = window.setTimeout(() => {
      if (!hasSavedName) nameInputRef.current?.focus();
      else goalInputRef.current?.focus();
    }, 60);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPromptOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [promptOpen, hasSavedName]);

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (promptOpen) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const nx = (e.clientX / window.innerWidth - 0.5) * 2;
    const ny = (e.clientY / window.innerHeight - 0.5) * 2;
    cameraRef.current.targetRx = 0.34 - ny * 0.18;
    cameraRef.current.targetRy = nx * 0.22;
    setTilt({
      rx: Math.round((-ny * 8 + 4) * 10) / 10,
      ry: Math.round(nx * 10 * 10) / 10,
    });
  }

  function handleScreenActivate() {
    if (promptOpen) return;
    if (bothReady) {
      onStart(savedName, initialGoalHours, false);
      return;
    }
    setPromptOpen(true);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const finalName = hasSavedName ? savedName.trim() : name.trim();
    const parsedGoal = goalLocked ? initialGoalHours : Number(goalDraft);

    if (!finalName) {
      setError("Enter your name to begin.");
      return;
    }
    if (!goalLocked && (!Number.isFinite(parsedGoal) || parsedGoal <= 0 || parsedGoal > 100)) {
      setError("Enter a weekly goal between 1 and 100 hours.");
      return;
    }

    setError("");
    onStart(finalName, Math.round(parsedGoal * 10) / 10, !goalLocked);
  }

  return (
    <div
      onClick={handleScreenActivate}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => {
        cameraRef.current.targetRx = 0.34;
        cameraRef.current.targetRy = -0.06;
        setTilt({ rx: 6, ry: -4 });
      }}
      role={!promptOpen ? "button" : undefined}
      tabIndex={!promptOpen ? 0 : undefined}
      onKeyDown={(e) => {
        if (!promptOpen && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          handleScreenActivate();
        }
      }}
      aria-label={!promptOpen ? (bothReady ? "Enter Revision Radar" : "Open session setup") : undefined}
      className={`relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-[#08090c] text-[#f6f1e5] select-none ${
        !promptOpen ? "cursor-pointer" : ""
      }`}
    >
      {/* Back 3D layer (stars + far half of orbits, asteroids & planets) */}
      <canvas ref={backCanvasRef} aria-hidden className="pointer-events-none absolute inset-0 z-0" />

      {/* Warm solar core glow behind the central Revision Radar */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-[1] bg-[radial-gradient(circle_at_center,rgba(242,182,63,0.11)_0%,rgba(242,182,63,0.03)_28%,rgba(8,9,12,0)_58%)]"
      />

      {/* Center Sun: 3D Extruded Viking Heading */}
      <div
        className="pointer-events-none relative z-10 flex items-center justify-center"
        style={{ perspective: "1100px" }}
      >
        <div
          className="px-6 text-center transition-transform duration-300 ease-out"
          style={{
            transformStyle: "preserve-3d",
            transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          }}
        >
          <p
            className="font-mono text-xs tracking-[0.28em] text-[#f2b63f]/80 uppercase"
            style={{ transform: "translateZ(10px)" }}
          >
            {hasSavedName ? `Welcome, ${savedName}` : "Smart Study Planner"}
          </p>

          <div
            className="relative mt-4 inline-block"
            style={{ transformStyle: "preserve-3d" }}
          >
            {TEXT_DEPTH_LAYERS.map((layer) => (
              <span
                key={layer.z}
                aria-hidden
                className="pointer-events-none absolute inset-0 block text-5xl font-black tracking-[0.06em] sm:text-7xl md:text-8xl"
                style={{
                  fontFamily: "var(--font-viking)",
                  color: layer.color,
                  transform: `translateZ(${layer.z}px)`,
                }}
              >
                Revision Radar
              </span>
            ))}

            <h1
              className="relative text-5xl font-black tracking-[0.06em] text-[#f6f1e5] sm:text-7xl md:text-8xl"
              style={{
                fontFamily: "var(--font-viking)",
                transform: "translateZ(6px)",
                textShadow: "0 14px 34px rgba(0, 0, 0, 0.9)",
              }}
            >
              Revision Radar
            </h1>
          </div>

          <p
            className={`mt-7 text-sm font-medium tracking-wide text-[#e3dac7]/75 transition-opacity duration-300 ${
              promptOpen ? "opacity-0" : "opacity-100"
            }`}
            style={{ transform: "translateZ(12px)" }}
          >
            {bothReady ? "Click anywhere to enter" : "Click anywhere on the screen to begin"}
          </p>
        </div>
      </div>

      {/* Front 3D layer (near half of orbits, asteroid belt & planets passing over the title) */}
      <canvas ref={frontCanvasRef} aria-hidden className="pointer-events-none absolute inset-0 z-20" />

      {/* Setup Modal on Click */}
      {promptOpen && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={(e) => {
            e.stopPropagation();
            setPromptOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="landing-setup-title"
            onClick={(e) => e.stopPropagation()}
            className="pop relative w-full max-w-md rounded-2xl border border-[#f6f1e5]/15 bg-[#101318] p-6 text-[#f6f1e5] shadow-2xl sm:p-8"
          >
            <button
              type="button"
              onClick={() => setPromptOpen(false)}
              aria-label="Close setup"
              className="absolute top-4 right-4 grid h-9 w-9 place-items-center rounded-lg text-[#e3dac7]/60 transition hover:bg-white/10 hover:text-[#f6f1e5]"
            >
              <X className="h-4.5 w-4.5" />
            </button>

            <h2
              id="landing-setup-title"
              className="text-2xl font-bold tracking-wide text-[#f6f1e5]"
              style={{ fontFamily: "var(--font-viking)" }}
            >
              {hasSavedName ? `Welcome, ${savedName}` : "Begin Your Sprint"}
            </h2>
            <p className="mt-1.5 text-sm text-[#e3dac7]/70">
              {hasSavedName
                ? "A new week has started — set your weekly study goal for the next 7 days."
                : "Set your name once and your weekly study target (updatable once a week)."}
            </p>

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
              {!hasSavedName && (
                <div>
                  <label htmlFor="landing-name" className="block text-xs font-semibold text-[#e3dac7]/80">
                    Your name
                  </label>
                  <input
                    ref={nameInputRef}
                    id="landing-name"
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setError("");
                    }}
                    placeholder="e.g. Riya"
                    className="mt-1.5 min-h-11 w-full rounded-xl border border-[#f6f1e5]/15 bg-[#171b22] px-3.5 text-base text-[#f6f1e5] placeholder:text-[#e3dac7]/35 focus:border-[#f2b63f] focus:outline-none"
                  />
                </div>
              )}

              {!goalLocked && (
                <div>
                  <label htmlFor="landing-goal" className="block text-xs font-semibold text-[#e3dac7]/80">
                    Weekly goal (hours)
                  </label>
                  <input
                    ref={goalInputRef}
                    id="landing-goal"
                    type="number"
                    min="1"
                    max="100"
                    step="0.5"
                    value={goalDraft}
                    onChange={(e) => {
                      setGoalDraft(e.target.value);
                      setError("");
                    }}
                    className="mt-1.5 min-h-11 w-full rounded-xl border border-[#f6f1e5]/15 bg-[#171b22] px-3.5 font-mono text-base text-[#f6f1e5] tabular-nums focus:border-[#f2b63f] focus:outline-none"
                  />
                </div>
              )}

              {error && (
                <p role="alert" className="text-sm font-medium text-[#fca5a5]">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="mt-2 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#f2b63f] px-5 text-sm font-bold text-[#1b2620] transition hover:bg-[#f7c55f]"
              >
                Start session <ArrowRight className="h-4.5 w-4.5" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
