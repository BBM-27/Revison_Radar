import { useEffect, useMemo, useState } from "react";

function buildGearPath(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  teeth: number,
): string {
  const step = (Math.PI * 2) / teeth;
  let d = "";
  for (let i = 0; i < teeth; i += 1) {
    const a0 = i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.34;
    const a3 = a0 + step * 0.66;
    const a4 = a0 + step * 0.78;

    const pts: Array<[number, number]> = [
      [cx + Math.cos(a0) * innerR, cy + Math.sin(a0) * innerR],
      [cx + Math.cos(a1) * innerR, cy + Math.sin(a1) * innerR],
      [cx + Math.cos(a2) * outerR, cy + Math.sin(a2) * outerR],
      [cx + Math.cos(a3) * outerR, cy + Math.sin(a3) * outerR],
      [cx + Math.cos(a4) * innerR, cy + Math.sin(a4) * innerR],
    ];

    for (let j = 0; j < pts.length; j += 1) {
      const [px, py] = pts[j];
      d += `${i === 0 && j === 0 ? "M" : "L"}${px.toFixed(2)},${py.toFixed(2)} `;
    }
  }
  return `${d}Z`;
}

interface GearSpec {
  id: string;
  cx: number;
  cy: number;
  outerR: number;
  innerR: number;
  holeR: number;
  teeth: number;
  spokes: number;
  color: string;
  duration: string;
  dir: "orbit-cw" | "orbit-ccw";
}

const GEARS: GearSpec[] = [
  {
    id: "main",
    cx: 100,
    cy: 100,
    outerR: 34,
    innerR: 29,
    holeR: 19,
    teeth: 18,
    spokes: 5,
    color: "rgba(242, 182, 63, 0.42)",
    duration: "36s",
    dir: "orbit-cw",
  },
  {
    id: "top-left",
    cx: 66,
    cy: 72,
    outerR: 21,
    innerR: 17,
    holeR: 10,
    teeth: 12,
    spokes: 4,
    color: "rgba(227, 218, 199, 0.42)",
    duration: "24s",
    dir: "orbit-ccw",
  },
  {
    id: "bottom-right",
    cx: 132,
    cy: 126,
    outerR: 24,
    innerR: 19.5,
    holeR: 12,
    teeth: 14,
    spokes: 4,
    color: "rgba(242, 182, 63, 0.38)",
    duration: "28s",
    dir: "orbit-ccw",
  },
  {
    id: "top-right",
    cx: 136,
    cy: 74,
    outerR: 17,
    innerR: 13.5,
    holeR: 7,
    teeth: 10,
    spokes: 3,
    color: "rgba(232, 93, 63, 0.38)",
    duration: "20s",
    dir: "orbit-ccw",
  },
  {
    id: "bottom-left",
    cx: 68,
    cy: 132,
    outerR: 19,
    innerR: 15.5,
    holeR: 9,
    teeth: 11,
    spokes: 4,
    color: "rgba(14, 138, 109, 0.42)",
    duration: "22s",
    dir: "orbit-cw",
  },
  {
    id: "escapement",
    cx: 100,
    cy: 146,
    outerR: 13,
    innerR: 10,
    holeR: 4.5,
    teeth: 9,
    spokes: 3,
    color: "rgba(227, 218, 199, 0.45)",
    duration: "14s",
    dir: "orbit-cw",
  },
];

// Lunar maria / crater patches for realistic moon texture
const CRATERS = [
  { cx: 74, cy: 76, r: 22, fill: "rgba(64, 52, 38, 0.48)" },
  { cx: 112, cy: 66, r: 16, fill: "rgba(56, 46, 34, 0.42)" },
  { cx: 132, cy: 96, r: 24, fill: "rgba(60, 49, 36, 0.45)" },
  { cx: 88, cy: 116, r: 19, fill: "rgba(72, 58, 42, 0.38)" },
  { cx: 56, cy: 112, r: 14, fill: "rgba(52, 42, 31, 0.42)" },
  { cx: 118, cy: 134, r: 17, fill: "rgba(64, 52, 38, 0.35)" },
  { cx: 64, cy: 98, r: 7, fill: "rgba(246, 241, 229, 0.25)" },
  { cx: 124, cy: 118, r: 5, fill: "rgba(246, 241, 229, 0.22)" },
  { cx: 86, cy: 56, r: 6, fill: "rgba(45, 36, 26, 0.36)" },
];

export function CelestialClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const gearPaths = useMemo(
    () =>
      GEARS.map((g) => ({
        ...g,
        path: buildGearPath(g.cx, g.cy, g.outerR, g.innerR, g.teeth),
      })),
    [],
  );

  const hours24 = now.getHours();
  const minutes = now.getMinutes();
  const seconds = now.getSeconds();
  const ampm = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 || 12;

  const digitalTime = `${String(hours12).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  const dateLabel = now.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  const secondDeg = seconds * 6;
  const minuteDeg = minutes * 6 + seconds * 0.1;
  const hourDeg = (hours24 % 12) * 30 + minutes * 0.5;

  return (
    <div
      className="card flex flex-col items-center gap-4 p-5 text-center sm:p-6"
      aria-label="12-hour lunar mechanical clock"
    >
      {/* Digital 12-hour readout + date on top */}
      <div>
        <p className="text-sm font-semibold text-ink/85">{dateLabel}</p>
        <div className="mt-1 flex items-baseline justify-center gap-2">
          <span
            className="text-3xl font-extrabold tracking-tight text-ink tabular-nums sm:text-4xl"
            style={{ fontFamily: "var(--font-clock)" }}
          >
            {digitalTime}
          </span>
          <span className="rounded-md bg-mustard/20 px-2 py-0.5 font-mono text-xs font-bold text-mustard">
            {ampm}
          </span>
        </div>
      </div>

      {/* Moon-textured 12-hour mechanical clock below */}
      <div className="relative h-36 w-36 shrink-0 sm:h-40 sm:w-40">
        <svg
          viewBox="0 0 200 200"
          className="h-full w-full overflow-visible"
          style={{ filter: "drop-shadow(0 0 14px rgba(242, 214, 150, 0.34))" }}
        >
          <defs>
            <radialGradient id="lunar-face" cx="42%" cy="38%" r="62%">
              <stop offset="0%" stopColor="#efe6d5" />
              <stop offset="55%" stopColor="#c9bca4" />
              <stop offset="88%" stopColor="#8f816c" />
              <stop offset="100%" stopColor="#635747" />
            </radialGradient>
            <clipPath id="lunar-clip">
              <circle cx="100" cy="100" r="92" />
            </clipPath>
          </defs>

          {/* Warm lunar corona rim */}
          <circle
            cx="100"
            cy="100"
            r="93.5"
            fill="none"
            stroke="rgba(251, 226, 154, 0.45)"
            strokeWidth="2.5"
          />

          {/* Moon disc */}
          <circle cx="100" cy="100" r="92" fill="url(#lunar-face)" />

          {/* Lunar maria & craters */}
          <g clipPath="url(#lunar-clip)">
            {CRATERS.map((c, idx) => (
              <circle key={idx} cx={c.cx} cy={c.cy} r={c.r} fill={c.fill} />
            ))}

            {/* Interlocking mechanical gears */}
            {gearPaths.map((g) => (
              <g
                key={g.id}
                className={g.dir}
                style={
                  {
                    "--orbit-duration": g.duration,
                    transformOrigin: `${g.cx}px ${g.cy}px`,
                  } as React.CSSProperties
                }
              >
                <path
                  d={g.path}
                  fill="rgba(16, 19, 24, 0.24)"
                  stroke={g.color}
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
                <circle
                  cx={g.cx}
                  cy={g.cy}
                  r={g.holeR}
                  fill="none"
                  stroke={g.color}
                  strokeWidth="1.2"
                />
                {Array.from({ length: g.spokes }, (_, sIdx) => {
                  const a = (sIdx * Math.PI * 2) / g.spokes;
                  return (
                    <line
                      key={sIdx}
                      x1={g.cx}
                      y1={g.cy}
                      x2={g.cx + Math.cos(a) * g.holeR}
                      y2={g.cy + Math.sin(a) * g.holeR}
                      stroke={g.color}
                      strokeWidth="1.4"
                    />
                  );
                })}
                <circle cx={g.cx} cy={g.cy} r="2.6" fill={g.color} />
              </g>
            ))}
          </g>

          {/* Double-bar hour ticks for 1, 2, 4, 5, 7, 8, 10, 11 */}
          {Array.from({ length: 12 }, (_, i) => {
            if (i % 3 === 0) return null;
            const deg = i * 30;
            return (
              <g key={i} transform={`rotate(${deg} 100 100)`}>
                <line
                  x1="98.2"
                  y1="14"
                  x2="98.2"
                  y2="24"
                  stroke="#ffffff"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <line
                  x1="101.8"
                  y1="14"
                  x2="101.8"
                  y2="24"
                  stroke="#ffffff"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </g>
            );
          })}

          {/* Crisp 12, 3, 6, 9 numerals */}
          <text
            x="100"
            y="29"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="22"
            fontWeight="800"
            fontFamily="var(--font-clock)"
            style={{ filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.65))" }}
          >
            12
          </text>
          <text
            x="175"
            y="107"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="22"
            fontWeight="800"
            fontFamily="var(--font-clock)"
            style={{ filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.65))" }}
          >
            3
          </text>
          <text
            x="100"
            y="184"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="22"
            fontWeight="800"
            fontFamily="var(--font-clock)"
            style={{ filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.65))" }}
          >
            6
          </text>
          <text
            x="25"
            y="107"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="22"
            fontWeight="800"
            fontFamily="var(--font-clock)"
            style={{ filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.65))" }}
          >
            9
          </text>

          {/* Mechanical black clock hands */}
          <line
            x1="100"
            y1="108"
            x2="100"
            y2="52"
            stroke="#111317"
            strokeWidth="5"
            strokeLinecap="round"
            transform={`rotate(${hourDeg} 100 100)`}
          />
          <line
            x1="100"
            y1="112"
            x2="100"
            y2="34"
            stroke="#111317"
            strokeWidth="3.6"
            strokeLinecap="round"
            transform={`rotate(${minuteDeg} 100 100)`}
          />
          <line
            x1="100"
            y1="118"
            x2="100"
            y2="27"
            stroke="#1c1f26"
            strokeWidth="1.5"
            strokeLinecap="round"
            transform={`rotate(${secondDeg} 100 100)`}
          />

          {/* Center pin */}
          <circle cx="100" cy="100" r="4.5" fill="#111317" />
          <circle cx="100" cy="100" r="2" fill="#e3dac7" />
        </svg>
      </div>
    </div>
  );
}
