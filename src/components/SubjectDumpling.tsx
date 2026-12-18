interface SubjectDumplingProps {
  subject: string;
  size?: number;
}

interface DumplingStyle {
  body: string;
  ears: "cat" | "bear" | "round" | "none";
  face: "cat" | "puppy" | "happy" | "wink";
}

const SUBJECT_DUMPLINGS: Record<string, DumplingStyle> = {
  Maths: { body: "#93c5fd", ears: "cat", face: "cat" },
  Science: { body: "#86efac", ears: "none", face: "happy" },
  Physics: { body: "#fef08a", ears: "bear", face: "puppy" },
  Chemistry: { body: "#a7f3d0", ears: "round", face: "wink" },
  English: { body: "#fbcfe8", ears: "cat", face: "cat" },
  "Social Studies": { body: "#fed7aa", ears: "round", face: "puppy" },
  Hindi: { body: "#fef9c3", ears: "none", face: "puppy" },
  "Computer Science": { body: "#a5f3fc", ears: "cat", face: "happy" },
  Sanskrit: { body: "#fecdd3", ears: "bear", face: "wink" },
};

const FALLBACK_DUMPLINGS: DumplingStyle[] = [
  { body: "#fbcfe8", ears: "cat", face: "cat" },
  { body: "#fef9c3", ears: "none", face: "puppy" },
  { body: "#86efac", ears: "none", face: "happy" },
  { body: "#93c5fd", ears: "bear", face: "wink" },
  { body: "#fed7aa", ears: "round", face: "cat" },
];

function styleForSubject(subject: string): DumplingStyle {
  if (SUBJECT_DUMPLINGS[subject]) return SUBJECT_DUMPLINGS[subject];
  let hash = 0;
  for (let i = 0; i < subject.length; i += 1) {
    hash = (hash * 31 + subject.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_DUMPLINGS[hash % FALLBACK_DUMPLINGS.length];
}

export function SubjectDumpling({ subject, size = 24 }: SubjectDumplingProps) {
  const style = styleForSubject(subject);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      aria-hidden
      className="shrink-0"
    >
      {/* Ears */}
      {style.ears === "cat" && (
        <>
          <path d="M8 17 L10 6 L18 12 Z" fill={style.body} stroke="#1b2620" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M32 17 L30 6 L22 12 Z" fill={style.body} stroke="#1b2620" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M10.5 14.5 L11.5 9 L16 12.5 Z" fill="#f472b6" />
          <path d="M29.5 14.5 L28.5 9 L24 12.5 Z" fill="#f472b6" />
        </>
      )}
      {style.ears === "bear" && (
        <>
          <circle cx="11" cy="11" r="4.5" fill={style.body} stroke="#1b2620" strokeWidth="2.2" />
          <circle cx="29" cy="11" r="4.5" fill={style.body} stroke="#1b2620" strokeWidth="2.2" />
          <circle cx="11" cy="11" r="2" fill="#f472b6" />
          <circle cx="29" cy="11" r="2" fill="#f472b6" />
        </>
      )}
      {style.ears === "round" && (
        <>
          <ellipse cx="13" cy="9" rx="3" ry="5" fill={style.body} stroke="#1b2620" strokeWidth="2.2" />
          <ellipse cx="27" cy="9" rx="3" ry="5" fill={style.body} stroke="#1b2620" strokeWidth="2.2" />
        </>
      )}

      {/* Squishy dumpling body */}
      <path
        d="M6 24 C6 14 12 10 20 10 C28 10 34 14 34 24 C34 32 28 35 20 35 C12 35 6 32 6 24 Z"
        fill={style.body}
        stroke="#1b2620"
        strokeWidth="2.2"
      />

      {/* Rosy blush cheeks */}
      <ellipse cx="11.5" cy="26" rx="2.6" ry="1.8" fill="#f472b6" opacity="0.85" />
      <ellipse cx="28.5" cy="26" rx="2.6" ry="1.8" fill="#f472b6" opacity="0.85" />

      {/* Eyes & mouth */}
      {style.face === "cat" && (
        <>
          <circle cx="13" cy="22" r="2.2" fill="#1b2620" />
          <circle cx="27" cy="22" r="2.2" fill="#1b2620" />
          <path d="M17.5 23.5 Q20 26.5 22.5 23.5" fill="none" stroke="#1b2620" strokeWidth="2" strokeLinecap="round" />
        </>
      )}

      {style.face === "puppy" && (
        <>
          <circle cx="13" cy="22" r="2.2" fill="#1b2620" />
          <circle cx="27" cy="22" r="2.2" fill="#1b2620" />
          <polygon points="18.5,22 21.5,22 20,24" fill="#1b2620" />
          <path d="M17.5 25 Q20 28 22.5 25" fill="#f472b6" stroke="#1b2620" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}

      {style.face === "happy" && (
        <>
          <path d="M11 20 L14.5 22 L11 24" fill="none" stroke="#1b2620" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M29 20 L25.5 22 L29 24" fill="none" stroke="#1b2620" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M17.5 23.5 L22.5 23.5 Q20 28 17.5 23.5 Z" fill="#f472b6" stroke="#1b2620" strokeWidth="1.6" strokeLinejoin="round" />
        </>
      )}

      {style.face === "wink" && (
        <>
          <circle cx="13" cy="22" r="2.2" fill="#1b2620" />
          <path d="M25 22 Q27 19.8 29 22" fill="none" stroke="#1b2620" strokeWidth="2" strokeLinecap="round" />
          <path d="M18 24.5 Q20 26.8 22 24.5" fill="none" stroke="#1b2620" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}
