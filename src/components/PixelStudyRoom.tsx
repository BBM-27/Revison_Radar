import { useEffect, useRef, useState } from "react";

type ActivityMode = "write" | "laptop" | "coffee";
type TimeOfDay = "sunrise" | "day" | "sunset" | "night";

interface ActivityPreset {
  id: string;
  label: string;
  shortLabel: string;
  mode: ActivityMode;
}

const ACTIVITIES: ActivityPreset[] = [
  { id: "write", label: "Writing notes", shortLabel: "Write", mode: "write" },
  { id: "laptop", label: "Laptop revision", shortLabel: "Laptop", mode: "laptop" },
  { id: "coffee", label: "Coffee break", shortLabel: "Coffee", mode: "coffee" },
];

function getRealTimeOfDay(date: Date = new Date()): TimeOfDay {
  const hour = date.getHours() + date.getMinutes() / 60;
  if (hour >= 5 && hour < 8) return "sunrise";
  if (hour >= 8 && hour < 17) return "day";
  if (hour >= 17 && hour < 19.5) return "sunset";
  return "night";
}

const TIME_LABELS: Record<TimeOfDay, string> = {
  sunrise: "Sunrise",
  day: "Daylight",
  sunset: "Sunset",
  night: "Night",
};

// Native 224x168 crisp 16-bit pixel canvas (4:3)
const PW = 224;
const PH = 168;

// 3x5 pixel font for the live desk clock
const PIXEL_DIGITS: Record<string, string[]> = {
  "0": ["111", "101", "101", "101", "111"],
  "1": ["010", "110", "010", "010", "111"],
  "2": ["111", "001", "111", "100", "111"],
  "3": ["111", "001", "111", "001", "111"],
  "4": ["101", "101", "111", "001", "001"],
  "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"],
  "7": ["111", "001", "001", "010", "010"],
  "8": ["111", "101", "111", "101", "111"],
  "9": ["111", "101", "111", "001", "111"],
};

interface DustMote {
  x: number;
  y: number;
  speedX: number;
  speedY: number;
  phase: number;
}

export function PixelStudyRoom() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [activityIdx, setActivityIdx] = useState(0);
  const [autoCycle, setAutoCycle] = useState(true);
  const [activeTime, setActiveTime] = useState<TimeOfDay>(() => getRealTimeOfDay());

  const activityRef = useRef(0);
  activityRef.current = activityIdx;
  const timeRef = useRef<TimeOfDay>(activeTime);
  timeRef.current = activeTime;

  useEffect(() => {
    const sync = () => setActiveTime(getRealTimeOfDay());
    const id = window.setInterval(sync, 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!autoCycle) return;
    const id = window.setInterval(() => {
      setActivityIdx((p) => (p + 1) % ACTIVITIES.length);
    }, 11000);
    return () => window.clearInterval(id);
  }, [autoCycle]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = PW;
    canvas.height = PH;

    const motes: DustMote[] = Array.from({ length: 14 }, (_, i) => ({
      x: 110 + ((i * 19) % 98),
      y: 18 + ((i * 13) % 78),
      speedX: 0.03 + (i % 3) * 0.015,
      speedY: 0.015 + (i % 2) * 0.01,
      phase: i * 1.1,
    }));

    let rafId = 0;

    function p(x: number, y: number, w: number, h: number, color: string) {
      if (!ctx) return;
      ctx.fillStyle = color;
      ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
    }

    function dot(x: number, y: number, color: string) {
      p(x, y, 1, 1, color);
    }

    function drawPixelDigit(ch: string, ox: number, oy: number, color: string) {
      const glyph = PIXEL_DIGITS[ch];
      if (!glyph) return;
      for (let r = 0; r < 5; r += 1) {
        for (let c = 0; c < 3; c += 1) {
          if (glyph[r][c] === "1") dot(ox + c, oy + r, color);
        }
      }
    }

    function drawEllipse(cx: number, cy: number, rx: number, ry: number, color: string) {
      if (!ctx) return;
      ctx.fillStyle = color;
      for (let y = -Math.ceil(ry); y <= Math.ceil(ry); y += 1) {
        const ratio = y / ry;
        if (Math.abs(ratio) > 1) continue;
        const hw = Math.floor(rx * Math.sqrt(1 - ratio * ratio));
        ctx.fillRect(Math.floor(cx - hw), Math.floor(cy + y), hw * 2 + 1, 1);
      }
    }

    function drawLine(x0: number, y0: number, x1: number, y1: number, color: string) {
      let ix0 = Math.floor(x0);
      let iy0 = Math.floor(y0);
      const ix1 = Math.floor(x1);
      const iy1 = Math.floor(y1);
      const dx = Math.abs(ix1 - ix0);
      const dy = Math.abs(iy1 - iy0);
      const sx = ix0 < ix1 ? 1 : -1;
      const sy = iy0 < iy1 ? 1 : -1;
      let err = dx - dy;
      while (true) {
        dot(ix0, iy0, color);
        if (ix0 === ix1 && iy0 === iy1) break;
        const e2 = 2 * err;
        if (e2 > -dy) {
          err -= dy;
          ix0 += sx;
        }
        if (e2 < dx) {
          err += dx;
          iy0 += sy;
        }
      }
    }

    function drawWindow(time: TimeOfDay, tick: number) {
      // Chamfered outer frame (x: 118..208, y: 16..82)
      p(117, 15, 92, 68, "#0f121a");
      p(118, 16, 90, 66, "#252c3c");
      p(120, 18, 86, 62, "#191e2b");
      // Corner rivets
      dot(119, 17, "#4b566e");
      dot(206, 17, "#4b566e");
      dot(119, 80, "#4b566e");
      dot(206, 80, "#4b566e");

      const wx = 122;
      const wy = 20;
      const ww = 82;
      const wh = 58;

      // Multi-band sky gradient
      if (time === "sunrise") {
        p(wx, wy, ww, 11, "#3b4675");
        p(wx, wy + 11, ww, 11, "#7b5e8f");
        p(wx, wy + 22, ww, 11, "#cf7c84");
        p(wx, wy + 33, ww, 11, "#f2ab79");
        p(wx, wy + 44, ww, 14, "#fce19c");
        // Rising sun low on the left horizon
        drawEllipse(144, 59, 12, 12, "rgba(255, 224, 150, 0.28)");
        drawEllipse(144, 59, 7, 7, "#ffd97d");
        drawEllipse(144, 59, 4, 4, "#fff7d6");
      } else if (time === "day") {
        p(wx, wy, ww, 12, "#3b6fd4");
        p(wx, wy + 12, ww, 12, "#588ce8");
        p(wx, wy + 24, ww, 12, "#86b0f5");
        p(wx, wy + 36, ww, 12, "#b7d2fc");
        p(wx, wy + 48, ww, 10, "#d8e6fd");
        // Warm sun with soft pixel halo
        drawEllipse(184, 31, 7, 7, "rgba(255, 234, 167, 0.25)");
        drawEllipse(184, 31, 4, 4, "#ffeaa7");
        drawEllipse(184, 31, 2, 2, "#fff9e0");
      } else if (time === "sunset") {
        p(wx, wy, ww, 11, "#232146");
        p(wx, wy + 11, ww, 11, "#4d325c");
        p(wx, wy + 22, ww, 11, "#8f4566");
        p(wx, wy + 33, ww, 11, "#c96859");
        p(wx, wy + 44, ww, 14, "#eba15e");
        // Setting sun behind horizon
        drawEllipse(166, 57, 13, 13, "rgba(255, 209, 102, 0.22)");
        drawEllipse(166, 57, 8, 8, "#ffd166");
        drawEllipse(166, 57, 5, 5, "#fff4c9");
      } else {
        p(wx, wy, ww, 14, "#070a14");
        p(wx, wy + 14, ww, 14, "#0d1326");
        p(wx, wy + 28, ww, 16, "#141c36");
        p(wx, wy + 44, ww, 14, "#1d2747");
        // Crescent moon with halo
        drawEllipse(183, 31, 8, 8, "rgba(246, 241, 229, 0.12)");
        drawEllipse(183, 31, 5, 5, "#f6f1e5");
        drawEllipse(186, 29, 4, 4, "#0d1326");
      }

      // Twinkling stars in sunset/night
      if (time !== "day") {
        const stars = [
          [128, 25], [140, 29], [151, 23], [164, 33], [174, 24],
          [194, 38], [134, 39], [157, 42], [198, 26], [145, 36],
        ];
        stars.forEach(([sx, sy], i) => {
          const phase = Math.floor(tick / 16 + i * 2) % 4;
          if (phase === 0) {
            dot(sx, sy, "#fff");
            dot(sx - 1, sy, "rgba(246,241,229,0.4)");
            dot(sx + 1, sy, "rgba(246,241,229,0.4)");
          } else if (phase !== 3) {
            dot(sx, sy, time === "night" ? "#d9dde8" : "rgba(246,241,229,0.55)");
          }
        });

        // Shooting star across night sky
        if (time === "night" && tick % 260 < 28) {
          const st = tick % 260;
          const sx = 128 + st * 2.1;
          const sy = 23 + st * 0.7;
          if (sx < 198 && sy < 56) {
            drawLine(sx - 6, sy - 2, sx, sy, "rgba(242,182,63,0.45)");
            dot(sx, sy, "#ffffff");
          }
        }
      }

      // Drifting parallax clouds
      const slowCloud = Math.floor(tick * 0.05) % 98;
      const fastCloud = Math.floor(tick * 0.09) % 98;
      const cMain =
        time === "night"
          ? "#1e2742"
          : time === "sunset"
            ? "#e5a08b"
            : time === "sunrise"
              ? "#ffd5c2"
              : "#eef4ff";
      const cShade =
        time === "night"
          ? "#151c33"
          : time === "sunset"
            ? "#bd7272"
            : time === "sunrise"
              ? "#d9929c"
              : "#c7d9f7";

      const drawCloud = (cx: number, cy: number, cw: number) => {
        p(cx, cy + 2, cw, 3, cShade);
        p(cx + 1, cy + 1, cw - 2, 3, cMain);
        p(cx + 3, cy - 1, Math.max(4, cw - 7), 2, cMain);
      };
      drawCloud(wx + ((slowCloud + 4) % 72), 34, 15);
      drawCloud(wx + ((fastCloud + 42) % 70), 46, 12);

      // Layered distant mountain ridges
      const mFar =
        time === "day"
          ? "#5a7499"
          : time === "sunrise"
            ? "#6e5273"
            : time === "sunset"
              ? "#422b49"
              : "#121830";
      const mNear =
        time === "day"
          ? "#3b4f6b"
          : time === "sunrise"
            ? "#44324d"
            : time === "sunset"
              ? "#261b33"
              : "#0b0f1f";
      // Far ridge
      for (let x = 0; x < ww; x += 1) {
        const mh = Math.floor(6 + Math.sin(x * 0.11 + 1) * 5 + Math.cos(x * 0.23) * 2);
        p(wx + x, wy + wh - mh - 4, 1, mh + 4, mFar);
      }
      // Near ridge
      for (let x = 0; x < ww; x += 1) {
        const mh = Math.floor(5 + Math.sin(x * 0.14 + 3.2) * 3.5);
        p(wx + x, wy + wh - mh, 1, mh, mNear);
      }

      // Tiny glowing distant outpost lights at sunset/night
      if (time !== "day") {
        const lights = [
          [138, 72], [141, 73], [144, 72], [174, 74], [177, 73], [189, 73],
        ];
        lights.forEach(([lx, ly], i) => {
          const glow = Math.floor(tick / 35 + i) % 5 !== 0;
          if (glow) dot(lx, ly, i % 2 === 0 ? "#f2b63f" : "#ffeaa7");
        });
      }

      // Diagonal glass reflection sheen
      ctx!.save();
      ctx!.fillStyle = "rgba(255, 255, 255, 0.05)";
      for (let i = 0; i < wh; i += 1) {
        p(wx + 22 - i * 0.35, wy + i, 5, 1, "rgba(255,255,255,0.045)");
        p(wx + 31 - i * 0.35, wy + i, 2, 1, "rgba(255,255,255,0.035)");
      }
      ctx!.restore();

      // Window cross-frame & sill
      p(wx + 40, wy, 3, wh, "#212736");
      p(wx, wy + 29, ww, 2, "#212736");
      p(116, 81, 94, 4, "#2d3548");
      p(116, 81, 94, 1, "#4a556e");
    }

    function drawBookshelf(tick: number) {
      // Bookshelf casing (x: 24..66, y: 24..102)
      p(23, 23, 44, 80, "#0f0d0d");
      p(24, 24, 42, 78, "#3e2b22");
      p(24, 24, 42, 1, "#5c4033"); // top highlight

      // Shelf compartments
      for (const sy of [28, 52, 76]) {
        p(27, sy, 36, 20, "#1b120e"); // deep shadow back
        p(27, sy + 20, 36, 4, "#4b3328"); // plank front
        p(27, sy + 20, 36, 1, "#6b4b3c"); // plank rim
      }

      // Shelf 1: colorful books + red apple
      const s1Books = [
        [28, 34, 4, 14, "#c94c38", "#e87866"],
        [32, 31, 4, 17, "#d9a032", "#f7ce68"],
        [36, 35, 5, 13, "#0d755c", "#34d399"],
        [41, 32, 4, 16, "#3b76c9", "#7cb2fa"],
        [45, 36, 4, 12, "#8c5a46", "#c48e76"],
      ];
      for (const [bx, by, bw, bh, c, hi] of s1Books) {
        p(bx as number, by as number, bw as number, bh as number, c as string);
        p(bx as number, (by as number) + 2, bw as number, 1, hi as string);
        p(bx as number, (by as number) + (bh as number) - 3, bw as number, 1, hi as string);
      }
      // Cute red apple on shelf 1
      drawEllipse(56, 44, 3, 3, "#d64545");
      dot(55, 43, "#ff9999");
      p(56, 40, 1, 2, "#4b3328");
      dot(57, 40, "#4cc38a");

      // Shelf 2: books + warm flickering lantern + framed mini photo
      p(28, 57, 5, 15, "#5a463b");
      p(28, 59, 5, 1, "#9c8273");
      p(33, 55, 4, 17, "#b5485c");
      p(37, 58, 4, 14, "#355f8c");
      // Framed mini star photo
      p(43, 62, 7, 10, "#6b4b3c");
      p(44, 63, 5, 8, "#1b2436");
      dot(46, 65, "#f2b63f");
      dot(48, 67, "#fff");
      // Warm glass lantern with flicker halo
      const flick = Math.floor(tick / 9) % 3;
      const haloR = flick === 0 ? 9 : 8;
      drawEllipse(56, 65, haloR, haloR, "rgba(242, 182, 63, 0.14)");
      p(53, 59, 6, 2, "#2a303d");
      p(53, 70, 6, 2, "#2a303d");
      p(54, 61, 4, 9, "#f2b63f");
      p(55, 62, 2, 6, flick === 1 ? "#fff8d6" : "#ffe08a");

      // Shelf 3: books + gently swaying potted plant
      p(28, 82, 4, 14, "#0d755c");
      p(32, 80, 5, 16, "#b88428");
      p(37, 83, 4, 13, "#7a4d6e");
      p(41, 81, 4, 15, "#42628c");
      // Swaying potted plant
      const sway = Math.floor(tick / 32) % 2 === 0 ? 0 : 1;
      p(51, 90, 8, 6, "#b56a41");
      p(50, 89, 10, 2, "#d18456");
      p(53 + sway, 83, 4, 6, "#2e9e75");
      p(51 + sway, 85, 3, 3, "#34d399");
      p(56, 84 + sway, 3, 4, "#34d399");
      dot(54 + sway, 82, "#6ee7b7");
    }

    function drawWallRadar(tick: number) {
      // Far left wall radar monitor (x: 3..19, y: 38..68)
      p(2, 37, 18, 32, "#0d1017");
      p(3, 38, 16, 30, "#252c3c");
      p(4, 39, 14, 24, "#0e1411"); // dark phosphor screen

      const cx = 11;
      const cy = 51;
      // Radar concentric rings + crosshairs
      drawEllipse(cx, cy, 5, 6, "#163024");
      drawEllipse(cx, cy, 4, 5, "#0e1411");
      drawEllipse(cx, cy, 2, 3, "#163024");
      drawEllipse(cx, cy, 1, 2, "#0e1411");
      p(5, cy, 12, 1, "#1e4231");
      p(cx, 44, 1, 14, "#1e4231");

      // Rotating sweep beam with trail
      const angle = (tick * 0.065) % (Math.PI * 2);
      for (let trail = 4; trail >= 0; trail -= 1) {
        const ta = angle - trail * 0.14;
        const color =
          trail === 0
            ? "#9ff7d4"
            : trail === 1
              ? "#34d399"
              : trail === 2
                ? "#0e8a6d"
                : "#164031";
        drawLine(cx, cy, cx + Math.cos(ta) * 5.2, cy + Math.sin(ta) * 6.2, color);
      }
      dot(cx, cy, "#fff");

      // Target blips
      const blips = [
        { a: 0.9, r: 4.2, c: "#f2b63f" },
        { a: 3.4, r: 3.2, c: "#6ee7b7" },
        { a: 5.1, r: 4.8, c: "#f2b63f" },
      ];
      for (const b of blips) {
        const diff = ((angle - b.a) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
        if (diff < 2.2) {
          dot(cx + Math.cos(b.a) * b.r, cy + Math.sin(b.a) * b.r * 1.15, b.c);
        }
      }

      // Tiny telemetry LEDs below screen
      dot(5, 65, Math.floor(tick / 18) % 2 === 0 ? "#4cc38a" : "#1c4a35");
      dot(8, 65, "#e5a93c");
      dot(11, 65, "#60a5fa");
      p(14, 65, 3, 1, "#4b566e");
    }

    function drawCharacter(mode: ActivityMode, tick: number) {
      const breath = Math.floor(tick / 30) % 2 === 0 ? 0 : 1;
      const cx = 96;
      const cy = 62 + breath;

      // Ergonomic chair behind character
      drawEllipse(cx, 88, 24, 22, "#121621");
      drawEllipse(cx, 88, 21, 19, "#222938");
      p(cx - 21, 90, 42, 16, "#1b202d");

      // Articulated antennae (out-of-phase gentle bounce)
      const antL = Math.floor(tick / 22) % 2 === 0 ? 0 : -1;
      const antR = Math.floor(tick / 22) % 2 === 0 ? -1 : 0;
      // Left antenna
      drawLine(cx - 10, cy - 2, cx - 14, cy - 10 + antL, "#142334");
      drawLine(cx - 9, cy - 2, cx - 13, cy - 9 + antL, "#5ec2c0");
      drawEllipse(cx - 14, cy - 11 + antL, 3, 3, "#142334");
      drawEllipse(cx - 14, cy - 11 + antL, 2, 2, "#6bc7c5");
      dot(cx - 15, cy - 12 + antL, "#b6f0ee");
      // Right antenna
      drawLine(cx + 10, cy - 2, cx + 14, cy - 10 + antR, "#142334");
      drawLine(cx + 9, cy - 2, cx + 13, cy - 9 + antR, "#5ec2c0");
      drawEllipse(cx + 14, cy - 11 + antR, 3, 3, "#142334");
      drawEllipse(cx + 14, cy - 11 + antR, 2, 2, "#6bc7c5");
      dot(cx + 13, cy - 12 + antR, "#b6f0ee");

      // Character silhouette + shading (round cozy teal study buddy)
      drawEllipse(cx, cy + 20, 22, 24, "#142334"); // dark outline
      drawEllipse(cx, cy + 20, 20, 22, "#3d9898"); // shadow base
      drawEllipse(cx - 1, cy + 19, 19, 21, "#5ec2c0"); // main teal
      drawEllipse(cx, cy + 31, 13, 10, "#8ad8d6"); // soft belly
      // Top glossy crown highlight
      p(cx + 7, cy + 3, 5, 2, "#b6f0ee");
      p(cx + 9, cy + 5, 3, 2, "#c7f7f5");

      // Subtle glasses temple arms
      p(cx - 19, cy + 15, 5, 1, "#142334");
      p(cx + 14, cy + 15, 5, 1, "#142334");

      // Round glasses rims
      drawEllipse(cx - 9, cy + 17, 7, 7, "#142334");
      drawEllipse(cx + 9, cy + 17, 7, 7, "#142334");
      // Bridge
      p(cx - 2, cy + 15, 4, 2, "#142334");

      // Eyes inside glasses (blinking & expressive)
      const blinkCycle = tick % 130;
      const isClosed = mode === "coffee" || blinkCycle > 122;
      const isHalf = blinkCycle > 118 && blinkCycle <= 122;

      if (isClosed) {
        drawEllipse(cx - 9, cy + 17, 6, 6, "#5ec2c0");
        drawEllipse(cx + 9, cy + 17, 6, 6, "#5ec2c0");
        // Happy curved ^_^ eyelids
        p(cx - 12, cy + 17, 6, 1, "#142334");
        dot(cx - 13, cy + 18, "#142334");
        dot(cx - 6, cy + 18, "#142334");
        p(cx + 6, cy + 17, 6, 1, "#142334");
        dot(cx + 5, cy + 18, "#142334");
        dot(cx + 12, cy + 18, "#142334");
      } else {
        drawEllipse(cx - 9, cy + 17, 6, 6, "#f6f1e5");
        drawEllipse(cx + 9, cy + 17, 6, 6, "#f6f1e5");
        const lookX = mode === "laptop" ? 2 : 0;
        const lookY = mode === "write" ? 1 : 0;
        drawEllipse(cx - 9 + lookX, cy + 17 + lookY, 3, 4, "#142334");
        drawEllipse(cx + 9 + lookX, cy + 17 + lookY, 3, 4, "#142334");
        // Crisp glossy eye catchlights
        p(cx - 11 + lookX, cy + 14 + lookY, 2, 2, "#ffffff");
        dot(cx - 8 + lookX, cy + 19 + lookY, "#cde5ff");
        p(cx + 7 + lookX, cy + 14 + lookY, 2, 2, "#ffffff");
        dot(cx + 10 + lookX, cy + 19 + lookY, "#cde5ff");

        if (isHalf) {
          p(cx - 15, cy + 11, 12, 4, "#5ec2c0");
          p(cx + 3, cy + 11, 12, 4, "#5ec2c0");
        }
      }

      // Sweeping glass reflection glint every ~4 seconds
      const glint = tick % 180;
      if (glint < 14) {
        drawLine(cx - 14 + glint * 0.6, cy + 13, cx - 10 + glint * 0.6, cy + 21, "rgba(255,255,255,0.22)");
      }

      // Rosy pixel cheeks + cute smile
      p(cx - 16, cy + 24, 3, 2, "rgba(244, 114, 182, 0.45)");
      p(cx + 13, cy + 24, 3, 2, "rgba(244, 114, 182, 0.45)");
      p(cx - 3, cy + 27, 6, 1, "#142334");
      dot(cx - 4, cy + 26, "#142334");
      dot(cx + 3, cy + 26, "#142334");

      // Articulated arms & hands per activity
      if (mode === "write") {
        // Resting left paw on desk
        drawEllipse(cx + 16, 98, 5, 4, "#142334");
        drawEllipse(cx + 16, 98, 4, 3, "#5ec2c0");

        // Animated right arm + yellow pencil scribbling across open notebook
        const cycle = (tick * 0.09) % (Math.PI * 2);
        const wx = Math.round(Math.sin(cycle) * 4.5);
        const wy = Math.round(Math.cos(cycle * 2) * 1.4);
        const handX = cx - 11 + wx;
        const handY = 93 + wy;

        // Forearm connecting shoulder to moving hand
        drawLine(cx - 16, 86, handX, handY, "#142334");
        drawLine(cx - 15, 86, handX + 1, handY, "#5ec2c0");
        drawLine(cx - 14, 86, handX + 2, handY, "#5ec2c0");

        // Yellow pencil angled toward notebook
        drawLine(handX + 3, handY + 7, handX - 2, handY - 5, "#142334");
        drawLine(handX + 4, handY + 6, handX - 1, handY - 5, "#f2b63f");
        drawLine(handX + 5, handY + 6, handX, handY - 5, "#d99b26");
        dot(handX + 4, handY + 7, "#e8c49a"); // wood cone
        dot(handX + 4, handY + 8, "#142334"); // lead tip
        p(handX - 2, handY - 6, 2, 2, "#e86b7a"); // pink eraser

        // Pixel paw gripping pencil
        drawEllipse(handX + 1, handY + 1, 4, 4, "#142334");
        drawEllipse(handX + 1, handY + 1, 3, 3, "#6bc7c5");
        dot(handX, handY, "#b6f0ee");
      } else if (mode === "laptop") {
        // Alternating typing paws with soft head bop
        const tap = Math.floor(tick / 6) % 2 === 0;
        const ly = tap ? 98 : 95;
        const ry = tap ? 95 : 98;
        // Left arm & paw
        drawLine(cx + 6, 88, cx + 10, ly, "#5ec2c0");
        drawEllipse(cx + 10, ly, 4, 3, "#142334");
        drawEllipse(cx + 10, ly, 3, 2, "#6bc7c5");
        // Right arm & paw
        drawLine(cx + 16, 88, cx + 22, ry, "#5ec2c0");
        drawEllipse(cx + 22, ry, 4, 3, "#142334");
        drawEllipse(cx + 22, ry, 3, 2, "#6bc7c5");
      } else {
        // Coffee break: both paws lifting warm steaming mug
        const sip = Math.floor(tick / 26) % 2 === 0 ? 0 : -2;
        // Warm glow around mug
        drawEllipse(cx, 89 + sip, 11, 8, "rgba(242, 182, 63, 0.14)");
        // Mug body
        p(cx - 6, 84 + sip, 12, 11, "#142334");
        p(cx - 5, 85 + sip, 10, 9, "#f6f1e5");
        p(cx + 3, 85 + sip, 2, 9, "#dcd5c5");
        p(cx - 4, 85 + sip, 8, 2, "#5c3a21"); // coffee
        // Both paws hugging mug
        drawEllipse(cx - 7, 90 + sip, 4, 3, "#142334");
        drawEllipse(cx - 7, 90 + sip, 3, 2, "#6bc7c5");
        drawEllipse(cx + 7, 90 + sip, 4, 3, "#142334");
        drawEllipse(cx + 7, 90 + sip, 3, 2, "#6bc7c5");
        // Floating cozy sparkle above mug
        if (Math.floor(tick / 20) % 3 === 0) {
          dot(cx - 8, 76 - (tick % 10), "#f2b63f");
          dot(cx + 9, 78 - ((tick + 4) % 10), "#fca5a5");
        }
      }
    }

    function drawDeskAndProps(mode: ActivityMode, tick: number) {
      // Main desk surface (y: 100..168)
      p(0, 100, PW, 1, "#705749"); // crisp rim highlight
      p(0, 101, PW, 7, "#4d3a30"); // top slab
      p(0, 108, PW, 3, "#2b201b"); // lip shadow
      p(0, 111, PW, 57, "#1e1715"); // front cabinet face
      // Subtle desk panel seams
      p(70, 116, 1, 48, "#2b221e");
      p(154, 116, 1, 48, "#2b221e");
      // Tiny amber desk edge indicator LEDs
      p(20, 116, 10, 1, "#e5a93c");
      p(190, 116, 10, 1, "#e5a93c");

      // Stacked hardcover books on left
      p(14, 96, 22, 6, "#141821");
      p(16, 97, 18, 4, "#3b76c9");
      p(15, 98, 20, 1, "#93c5fd");
      p(18, 90, 20, 6, "#141821");
      p(20, 91, 16, 4, "#b88428");
      p(19, 92, 18, 1, "#fde68a");

      // LIVE Digital Pixel Desk Clock (actual local HH:MM!)
      p(44, 93, 27, 14, "#0d1017");
      p(45, 94, 25, 12, "#222836");
      p(47, 96, 21, 8, "#080a0f");
      const now = new Date();
      const hh = String(now.getHours() % 12 || 12).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");
      drawPixelDigit(hh[0], 48, 97, "#f2b63f");
      drawPixelDigit(hh[1], 52, 97, "#f2b63f");
      if (Math.floor(tick / 30) % 2 === 0) {
        dot(56, 98, "#f2b63f");
        dot(56, 100, "#f2b63f");
      }
      drawPixelDigit(mm[0], 58, 97, "#f2b63f");
      drawPixelDigit(mm[1], 62, 97, "#f2b63f");

      // Open Red Hardcover Notebook (center)
      p(76, 99, 44, 15, "#141821");
      p(77, 100, 42, 13, "#9b2c2c"); // red leather cover
      p(79, 98, 18, 12, "#f5ebd5"); // left cream page
      p(99, 98, 18, 12, "#ebe0c7"); // right cream page
      p(97, 99, 2, 11, "#bfa98e"); // spine gutter shadow

      // Animated handwritten pixel ink lines appearing as character writes
      const prog = mode === "write" ? ((Math.floor(tick / 5) % 14) + 1) : 12;
      p(82, 101, Math.min(12, prog), 1, "#4b5563");
      p(82, 103, Math.min(11, Math.max(2, prog - 2)), 1, "#4b5563");
      p(82, 105, Math.min(12, Math.max(1, prog - 4)), 1, "#4b5563");
      p(82, 107, Math.min(8, Math.max(0, prog - 6)), 1, "#6b7280");
      p(102, 101, 11, 1, "#6b7280");
      p(102, 103, 9, 1, "#6b7280");
      p(102, 105, 11, 1, "#6b7280");

      // Soft laptop light pool on desk
      drawEllipse(139, 105, 22, 6, "rgba(76, 195, 138, 0.08)");

      // Detailed Open Laptop (right side)
      // Base keyboard deck
      p(122, 101, 34, 10, "#141821");
      p(123, 102, 32, 8, "#2b3446");
      // Tiny keyboard keys
      for (let kx = 126; kx <= 150; kx += 3) {
        p(kx, 104, 2, 1, "#475569");
        p(kx, 106, 2, 1, "#475569");
      }
      // Tilted screen bezel
      p(131, 83, 32, 20, "#141821");
      p(132, 84, 30, 18, "#252f42");
      p(134, 86, 26, 14, "#0b1120");
      // Animated scrolling code/notes lines on screen
      const scroll = Math.floor(tick / 14) % 4;
      p(136, 88 + (scroll % 2), 11, 1, "#4cc38a");
      p(136, 91, 17, 1, "#f2b63f");
      p(136, 94 - (scroll % 2), 14, 1, "#60a5fa");
      p(136, 97, 9, 1, "#a78bfa");
      // Blinking cursor block
      if (Math.floor(tick / 15) % 2 === 0) {
        p(147, 97, 2, 1, "#eef0f5");
      }

      // Coffee mug on desk (when not held in coffee mode)
      if (mode !== "coffee") {
        p(171, 93, 12, 11, "#141821");
        p(172, 94, 10, 9, "#f6f1e5");
        p(179, 94, 3, 9, "#d6cfc2"); // curved shading
        p(182, 96, 3, 5, "#141821"); // handle
        p(182, 97, 2, 3, "#d6cfc2");
        p(173, 94, 8, 2, "#5c3a21"); // dark coffee
      }

      // Animated curling pixel steam wisps
      const steamX = mode === "coffee" ? 96 : 176;
      const steamBaseY = mode === "coffee" ? 80 : 91;
      for (let i = 0; i < 4; i += 1) {
        const age = (tick * 0.1 + i * 2.2) % 9;
        const sy = steamBaseY - Math.floor(age);
        const sx = steamX + Math.round(Math.sin(tick * 0.08 + i * 1.5) * 1.5);
        const alpha = Math.max(0.1, 0.55 - age * 0.055);
        p(sx, sy, 2, 1, `rgba(246, 241, 229, ${alpha.toFixed(2)})`);
      }
    }

    let tick = 0;
    function render() {
      if (!ctx) return;
      tick += 1;
      const act = ACTIVITIES[activityRef.current];
      const currentTime = timeRef.current;

      // Deep cozy study room wall
      p(0, 0, PW, PH, "#0e111a");
      p(0, 0, PW, 13, "#171b28"); // ceiling beam
      p(0, 13, PW, 2, "#0a0c12"); // trim shadow

      // Warm overhead strip lights
      p(66, 6, 42, 2, "#f2b63f");
      p(66, 8, 42, 1, "rgba(242, 182, 63, 0.35)");
      p(142, 6, 48, 2, "#f2b63f");
      p(142, 8, 48, 1, "rgba(242, 182, 63, 0.35)");

      // Subtle architectural wall panels
      p(0, 15, PW, 85, "#121622");
      p(70, 15, 1, 85, "#1d2334");
      p(112, 15, 1, 85, "#1d2334");

      // Star chart constellation poster above character
      p(75, 22, 33, 21, "#090c14");
      p(76, 23, 31, 19, "#141a2b");
      drawLine(81, 31, 89, 27, "rgba(242, 182, 63, 0.35)");
      drawLine(89, 27, 98, 33, "rgba(242, 182, 63, 0.35)");
      drawLine(98, 33, 102, 28, "rgba(242, 182, 63, 0.35)");
      dot(81, 31, "#f2b63f");
      dot(89, 27, Math.floor(tick / 20) % 2 === 0 ? "#fff" : "#f2b63f");
      dot(98, 33, "#6ee7b7");
      dot(102, 28, "#f2b63f");

      drawBookshelf(tick);
      drawWallRadar(tick);
      drawWindow(currentTime, tick);
      drawCharacter(act.mode, tick);
      drawDeskAndProps(act.mode, tick);

      // Floating warm ambient dust motes drifting across the room
      for (const m of motes) {
        const mx = (m.x + tick * m.speedX) % PW;
        const my = m.y + Math.sin(tick * m.speedY + m.phase) * 3;
        const alpha = 0.18 + 0.18 * Math.sin(tick * 0.04 + m.phase);
        dot(mx, my, `rgba(242, 214, 155, ${alpha.toFixed(2)})`);
      }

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
            <span className="h-2 w-2 rounded-full bg-[#34d399]" />
            {TIME_LABELS[activeTime]} · {ACTIVITIES[activityIdx].label}
          </span>

          <button
            type="button"
            onClick={() => setAutoCycle((v) => !v)}
            className="rounded-full border border-white/15 bg-[#08090c]/75 px-3 py-1 text-[11px] font-bold text-mustard backdrop-blur-md hover:border-mustard"
          >
            {autoCycle ? "Auto: On" : "Auto: Off"}
          </button>
        </div>
      </div>
    </div>
  );
}
