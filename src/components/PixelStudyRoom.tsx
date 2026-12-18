import { useEffect, useRef, useState } from "react";

type ActivityMode = "write" | "laptop" | "coffee";
type TimeOfDay = "day" | "sunset" | "night";

interface RoomPreset {
  id: string;
  label: string;
  shortLabel: string;
  mode: ActivityMode;
  time: TimeOfDay;
}

const PRESETS: RoomPreset[] = [
  { id: "day-write", label: "Daylight · Writing notes", shortLabel: "Write", mode: "write", time: "day" },
  { id: "sunset-laptop", label: "Golden hour · Laptop revision", shortLabel: "Laptop", mode: "laptop", time: "sunset" },
  { id: "sunset-coffee", label: "Sunset · Coffee break", shortLabel: "Coffee", mode: "coffee", time: "sunset" },
  { id: "night-write", label: "Starry night · Deep focus", shortLabel: "Night", mode: "write", time: "night" },
];

// Native 160x120 16-bit pixel canvas
const PW = 160;
const PH = 120;

export function PixelStudyRoom() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [presetIdx, setPresetIdx] = useState(0);
  const [autoCycle, setAutoCycle] = useState(true);
  const presetRef = useRef(0);
  presetRef.current = presetIdx;

  useEffect(() => {
    if (!autoCycle) return;
    const id = window.setInterval(() => {
      setPresetIdx((p) => (p + 1) % PRESETS.length);
    }, 10000);
    return () => window.clearInterval(id);
  }, [autoCycle]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = PW;
    canvas.height = PH;

    let rafId = 0;

    function p(x: number, y: number, w: number, h: number, color: string) {
      if (!ctx) return;
      ctx.fillStyle = color;
      ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
    }

    function dot(x: number, y: number, color: string) {
      p(x, y, 1, 1, color);
    }

    function drawWindow(time: TimeOfDay, tick: number) {
      // Window frame (x: 84..148, y: 12..60)
      p(83, 11, 66, 50, "#151924");
      p(84, 12, 64, 48, "#2a3142");

      // Sky gradient bands
      if (time === "day") {
        p(86, 14, 60, 14, "#4b7bec");
        p(86, 28, 60, 12, "#77a1f3");
        p(86, 40, 60, 12, "#b8d0f8");
        // Sun
        p(132, 18, 6, 6, "#ffeaa7");
        p(133, 19, 4, 4, "#fff6d6");
      } else if (time === "sunset") {
        p(86, 14, 60, 12, "#2f2c54");
        p(86, 26, 60, 12, "#8c4a6b");
        p(86, 38, 60, 14, "#e88b5a");
        // Setting sun
        p(116, 36, 10, 10, "#ffd166");
        p(118, 38, 6, 6, "#fff3c4");
      } else {
        p(86, 14, 60, 16, "#080b16");
        p(86, 30, 60, 22, "#121830");
        // Moon
        p(130, 19, 7, 7, "#f6f1e5");
        p(134, 19, 3, 4, "#080b16"); // crescent cut
      }

      // Twinkling stars in sunset/night
      if (time !== "day") {
        const stars = [
          [92, 18], [104, 22], [114, 17], [123, 25], [140, 29], [96, 29],
        ];
        stars.forEach(([sx, sy], i) => {
          const on = Math.floor(tick / 18 + i) % 3 !== 0;
          if (on) dot(sx, sy, "#f6f1e5");
        });
        // Occasional shooting star at night
        if (time === "night" && tick % 240 < 22) {
          const st = tick % 240;
          const sx = 94 + st * 1.8;
          const sy = 16 + st * 0.6;
          if (sx < 142 && sy < 44) {
            dot(sx, sy, "#fff");
            dot(sx - 1, sy - 1, "#f2b63f");
          }
        }
      }

      // Drifting pixel clouds
      const cloudOffset = Math.floor(tick * 0.08) % 66;
      const cx1 = 86 + ((cloudOffset + 8) % 52);
      const cx2 = 86 + ((cloudOffset + 34) % 52);
      const cloudColor = time === "night" ? "#1e2742" : time === "sunset" ? "#e9a58a" : "#edf2ff";
      p(cx1, 24, 10, 3, cloudColor);
      p(cx1 + 2, 22, 6, 2, cloudColor);
      p(cx2, 33, 8, 2, cloudColor);
      p(cx2 + 2, 31, 4, 2, cloudColor);

      // Distant mountains silhouette
      p(86, 48, 60, 10, time === "day" ? "#455a75" : time === "sunset" ? "#2e243d" : "#0e1324");
      p(90, 45, 14, 3, time === "day" ? "#455a75" : time === "sunset" ? "#2e243d" : "#0e1324");
      p(110, 44, 18, 4, time === "day" ? "#3b4e66" : time === "sunset" ? "#261e33" : "#0b101f");
      p(132, 46, 14, 2, time === "day" ? "#455a75" : time === "sunset" ? "#2e243d" : "#0e1324");

      // Window cross-bar & sill
      p(115, 14, 2, 44, "#232938");
      p(86, 36, 60, 2, "#232938");
      p(82, 58, 68, 3, "#363e52");
    }

    function drawBookshelf(tick: number) {
      // Bookshelf frame (x: 16..46, y: 18..76)
      p(16, 18, 30, 58, "#171312");
      p(17, 19, 28, 56, "#3b2820");
      p(19, 21, 24, 15, "#211612"); // shelf 1 back
      p(19, 39, 24, 15, "#211612"); // shelf 2 back
      p(19, 57, 24, 15, "#211612"); // shelf 3 back

      // Shelf 1 books
      p(20, 25, 3, 11, "#e85d3f");
      p(23, 24, 3, 12, "#f2b63f");
      p(26, 26, 4, 10, "#0e8a6d");
      p(30, 25, 3, 11, "#60a5fa");
      // Tiny potted plant on shelf 1
      p(36, 32, 5, 4, "#c97a4b");
      p(37, 29, 3, 3, "#34d399");
      dot(36, 30, "#34d399");
      dot(40, 30, "#34d399");

      // Shelf 2 books + flickering lantern
      p(20, 44, 4, 10, "#7c5c48");
      p(24, 43, 3, 11, "#fca5a5");
      p(27, 45, 3, 9, "#93c5fd");
      // Warm lantern
      p(34, 45, 6, 9, "#2d3340");
      const flicker = Math.floor(tick / 10) % 2 === 0;
      p(35, 47, 4, 5, flicker ? "#f2b63f" : "#ffd166");
      p(36, 48, 2, 3, "#fff6d6");

      // Shelf 3 books
      p(20, 62, 3, 10, "#0e8a6d");
      p(23, 61, 4, 11, "#f2b63f");
      p(27, 63, 3, 9, "#e85d3f");
      p(31, 62, 4, 10, "#a78bfa");
      p(36, 68, 6, 4, "#4b5563");
    }

    function drawWallRadar(tick: number) {
      // Radar panel on far left wall (x: 2..14, y: 28..48)
      p(2, 28, 12, 20, "#232938");
      p(3, 29, 10, 18, "#0f1512");
      // Rings
      p(6, 35, 4, 6, "#183629");
      p(5, 36, 6, 4, "#183629");
      dot(8, 38, "#34d399");
      // Rotating radar pixel sweep
      const angle = (tick * 0.09) % (Math.PI * 2);
      for (let r = 1; r <= 4; r += 1) {
        const rx = 8 + Math.round(Math.cos(angle) * r);
        const ry = 38 + Math.round(Math.sin(angle) * r);
        dot(rx, ry, r === 4 ? "#6ee7b7" : "#0e8a6d");
      }
      // Blinking target blip
      if (Math.floor(tick / 15) % 2 === 0) {
        dot(10, 35, "#f2b63f");
      }
    }

    function drawCharacter(mode: ActivityMode, tick: number) {
      const breath = Math.floor(tick / 28) % 2 === 0 ? 0 : 1; // 1px breathing bob
      const cx = 68;
      const cy = 44 + breath;

      // Chair back behind character
      p(cx - 16, 52, 32, 24, "#1a1f2b");
      p(cx - 14, 54, 28, 20, "#262d3d");

      // Antennae (gentle alternate wiggle)
      const antL = Math.floor(tick / 20) % 2 === 0 ? 0 : -1;
      const antR = Math.floor(tick / 20) % 2 === 0 ? -1 : 0;
      p(cx - 9, cy - 6 + antL, 2, 5, "#142334");
      p(cx - 10, cy - 8 + antL, 3, 3, "#6bc7c5");
      dot(cx - 9, cy - 7 + antL, "#9be5e3");

      p(cx + 7, cy - 6 + antR, 2, 5, "#142334");
      p(cx + 7, cy - 8 + antR, 3, 3, "#6bc7c5");
      dot(cx + 8, cy - 7 + antR, "#9be5e3");

      // Round body + head outline
      p(cx - 14, cy, 28, 32, "#142334");
      p(cx - 12, cy - 2, 24, 34, "#142334");
      // Teal body fill
      p(cx - 13, cy + 1, 26, 30, "#6bc7c5");
      p(cx - 11, cy - 1, 22, 32, "#6bc7c5");
      // Lighter belly
      p(cx - 8, cy + 20, 16, 10, "#8ad8d6");
      // Head highlight
      p(cx + 5, cy + 2, 3, 2, "#b6f0ee");

      // Glasses frames
      p(cx - 11, cy + 9, 9, 9, "#142334");
      p(cx + 2, cy + 9, 9, 9, "#142334");
      p(cx - 2, cy + 12, 4, 1, "#142334"); // bridge

      // Eyes inside glasses
      const isBlinking = tick % 110 > 103;
      if (mode === "coffee" || isBlinking) {
        // Happy / blinking closed eyes
        p(cx - 10, cy + 10, 7, 7, "#6bc7c5");
        p(cx + 3, cy + 10, 7, 7, "#6bc7c5");
        p(cx - 9, cy + 13, 5, 1, "#142334");
        p(cx + 4, cy + 13, 5, 1, "#142334");
      } else {
        // Open big cute eyes
        p(cx - 10, cy + 10, 7, 7, "#f6f1e5");
        p(cx + 3, cy + 10, 7, 7, "#f6f1e5");
        const lookX = mode === "laptop" ? 1 : 0;
        p(cx - 8 + lookX, cy + 12, 3, 4, "#142334");
        p(cx + 5 + lookX, cy + 12, 3, 4, "#142334");
        dot(cx - 8 + lookX, cy + 12, "#ffffff");
        dot(cx + 5 + lookX, cy + 12, "#ffffff");
      }

      // Cute smile
      p(cx - 2, cy + 20, 4, 1, "#142334");

      // Arms & hands per activity (drawn after desk items or right at desk level)
      if (mode === "write") {
        // Left arm resting on desk
        p(cx + 10, 68, 6, 6, "#142334");
        p(cx + 11, 69, 4, 4, "#6bc7c5");

        // Animated writing right arm + yellow pencil
        const step = Math.floor(tick / 6) % 8;
        const wx = step < 4 ? step : 7 - step; // smooth back-and-forth
        const wy = step % 2 === 0 ? 0 : -1;
        const hx = cx - 10 + wx;
        const hy = 67 + wy;

        // Arm & hand
        p(hx - 1, hy - 1, 7, 7, "#142334");
        p(hx, hy, 5, 5, "#6bc7c5");
        // Yellow pencil
        p(hx + 3, hy + 3, 2, 5, "#f2b63f");
        dot(hx + 4, hy + 8, "#142334"); // pencil tip
        dot(hx + 2, hy + 2, "#e86b7a"); // eraser
      } else if (mode === "laptop") {
        // Alternating typing paws
        const tap = Math.floor(tick / 6) % 2 === 0;
        const ly = tap ? 69 : 67;
        const ry = tap ? 67 : 69;
        // Left paw
        p(cx + 4, ly, 6, 5, "#142334");
        p(cx + 5, ly + 1, 4, 3, "#6bc7c5");
        // Right paw
        p(cx + 13, ry, 6, 5, "#142334");
        p(cx + 14, ry + 1, 4, 3, "#6bc7c5");
      } else {
        // Holding warm mug with both hands
        const sip = Math.floor(tick / 24) % 2 === 0 ? 0 : -1;
        // Mug
        p(cx - 4, 61 + sip, 8, 8, "#f6f1e5");
        p(cx - 3, 62 + sip, 6, 2, "#5c3a21");
        // Both paws hugging mug
        p(cx - 8, 63 + sip, 5, 5, "#142334");
        p(cx - 7, 64 + sip, 3, 3, "#6bc7c5");
        p(cx + 3, 63 + sip, 5, 5, "#142334");
        p(cx + 4, 64 + sip, 3, 3, "#6bc7c5");
      }
    }

    function drawDeskAndProps(mode: ActivityMode, tick: number) {
      // Desk surface (y: 72..120)
      p(0, 72, PW, 4, "#4b382e");
      p(0, 76, PW, 44, "#231b18");
      p(0, 72, PW, 1, "#6b5143"); // rim highlight

      // Stacked books on left (x: 10..26, y: 66..76)
      p(10, 69, 16, 4, "#1e293b");
      p(11, 70, 14, 2, "#60a5fa");
      p(12, 65, 14, 4, "#312e81");
      p(13, 66, 12, 2, "#f2b63f");

      // Pixel Digital Desk Clock (x: 30..48, y: 67..77)
      p(30, 67, 18, 10, "#141821");
      p(31, 68, 16, 8, "#090b10");
      // Tiny amber indicator dots for live feel
      p(33, 70, 2, 4, "#f2b63f");
      p(36, 70, 2, 4, "#f2b63f");
      if (Math.floor(tick / 30) % 2 === 0) {
        dot(39, 71, "#f2b63f");
        dot(39, 73, "#f2b63f");
      }
      p(41, 70, 2, 4, "#f2b63f");
      p(44, 70, 2, 4, "#f2b63f");

      // Open Red Notebook (x: 52..82, y: 71..83)
      p(52, 72, 30, 11, "#992b2b"); // red cover
      p(54, 71, 12, 10, "#f5ebd5"); // left page
      p(68, 71, 12, 10, "#ebe0c7"); // right page
      p(66, 72, 2, 9, "#c4b69b"); // spine

      // Animated ink lines in notebook when writing
      const inkProg = mode === "write" ? (Math.floor(tick / 6) % 8) + 1 : 6;
      p(56, 73, Math.min(8, inkProg), 1, "#4b5563");
      p(56, 75, Math.min(7, Math.max(2, inkProg - 1)), 1, "#4b5563");
      p(56, 77, Math.min(6, Math.max(1, inkProg - 2)), 1, "#4b5563");
      p(70, 73, 7, 1, "#6b7280");
      p(70, 75, 6, 1, "#6b7280");

      // Laptop (x: 88..116, y: 63..82)
      // Base keyboard
      p(86, 74, 24, 7, "#334155");
      p(88, 75, 20, 4, "#1e293b");
      // Tilted screen
      p(94, 61, 22, 15, "#1e293b");
      p(95, 62, 20, 13, "#0f172a");
      // Animated scrolling code lines on laptop screen
      const scroll = Math.floor(tick / 12) % 3;
      p(97, 64 + scroll, 8, 1, "#34d399");
      p(97, 67 + scroll, 12, 1, "#f2b63f");
      p(97, 70, 10, 1, "#60a5fa");
      // Laptop back glow
      dot(105, 68, "#f6f1e5");

      // Coffee mug on desk (when not holding it in coffee mode)
      if (mode !== "coffee") {
        p(122, 68, 8, 8, "#f6f1e5");
        p(130, 70, 2, 4, "#d6cfc2"); // handle
        p(123, 68, 6, 2, "#5c3a21"); // coffee top
      }

      // Rising pixel steam
      const steamX = mode === "coffee" ? 68 : 125;
      const steamBaseY = mode === "coffee" ? 59 : 66;
      for (let i = 0; i < 3; i += 1) {
        const age = (tick * 0.12 + i * 2) % 6;
        const sy = steamBaseY - Math.floor(age);
        const sx = steamX + (Math.floor(tick / 12 + i) % 2 === 0 ? 0 : 1);
        dot(sx, sy, "rgba(246, 241, 229, 0.55)");
      }
    }

    let tick = 0;
    function render() {
      if (!ctx) return;
      tick += 1;
      const preset = PRESETS[presetRef.current];

      // Room back wall
      p(0, 0, PW, PH, "#10131c");
      p(0, 0, PW, 10, "#191e2c"); // ceiling beam
      p(48, 4, 30, 2, "#f2b63f"); // warm overhead strip light
      p(100, 4, 36, 2, "#f2b63f");

      // Wall panels
      p(0, 10, PW, 62, "#141824");
      p(50, 14, 1, 58, "#1e2436");
      p(78, 14, 1, 58, "#1e2436");

      // Mini star chart poster on wall above character
      p(53, 18, 22, 14, "#0b0e17");
      p(54, 19, 20, 12, "#141926");
      dot(58, 23, "#f2b63f");
      dot(63, 21, "#f6f1e5");
      dot(68, 25, "#34d399");
      dot(61, 27, "#f2b63f");

      drawBookshelf(tick);
      drawWallRadar(tick);
      drawWindow(preset.time, tick);
      drawDeskAndProps(preset.mode, tick);
      drawCharacter(preset.mode, tick);

      rafId = window.requestAnimationFrame(render);
    }

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="card overflow-hidden p-3 sm:p-4">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-line bg-[#08090c]">
        <canvas
          ref={canvasRef}
          className="block h-full w-full"
          style={{ imageRendering: "pixelated" }}
        />

        <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#08090c]/75 px-3 py-1 text-xs font-bold text-ink backdrop-blur-md">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#34d399]" />
            {PRESETS[presetIdx].label}
          </span>

          <button
            type="button"
            onClick={() => setAutoCycle((v) => !v)}
            className="rounded-full border border-white/15 bg-[#08090c]/75 px-3 py-1 text-[11px] font-bold text-mustard backdrop-blur-md hover:border-mustard"
          >
            {autoCycle ? "Auto cycle: On" : "Auto cycle: Off"}
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {PRESETS.map((preset, idx) => {
          const active = idx === presetIdx;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => setPresetIdx(idx)}
              className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                active
                  ? "border-mustard bg-mustard/15 text-mustard"
                  : "border-line text-faded hover:text-ink"
              }`}
            >
              {preset.shortLabel}
            </button>
          );
        })}
      </div>
    </div>
  );
}
