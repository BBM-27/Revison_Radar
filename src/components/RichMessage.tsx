import type { ReactNode } from "react";

function renderInline(text: string): ReactNode[] {
  // Strip stray comment markers like "// "
  const cleaned = text.replace(/^\s*\/\/\s?/, "");
  const parts = cleaned.split(/(\*\*[^*]+\*\*|__[^_]+__|\*[^*\s][^*]*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-bold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("__") && part.endsWith("__")) {
      return (
        <span key={i} className="font-bold text-ink underline decoration-mustard/60 underline-offset-2">
          {part.slice(2, -2)}
        </span>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <strong key={i} className="font-semibold text-ink">
          {part.slice(1, -1)}
        </strong>
      );
    }
    return part;
  });
}

export function RichMessage({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");

  return (
    <div className="space-y-1.5 text-left">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        // Markdown heading (#, ##, ###) -> clean bold & underlined heading without #
        const headingMatch = line.match(/^#{1,6}\s+(.*)$/);
        if (headingMatch) {
          return (
            <p
              key={idx}
              className="pt-1 text-xs font-extrabold text-mustard underline decoration-mustard/50 underline-offset-4 sm:text-[13px]"
            >
              {renderInline(headingMatch[1])}
            </p>
          );
        }

        // Bullet item (*, -, •) -> clean bullet without raw *
        const bulletMatch = line.match(/^(?:[*\-•]|\d+\.)\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-mustard" />
              <p className="min-w-0 flex-1 leading-relaxed text-ink/95">
                {renderInline(bulletMatch[1])}
              </p>
            </div>
          );
        }

        // Standalone bold label line (**Heading:**) -> underlined section title
        if (/^\*\*[^*]+:?\*\*$/.test(line)) {
          return (
            <p
              key={idx}
              className="pt-1 font-bold text-ink underline decoration-mustard/50 underline-offset-4"
            >
              {line.slice(2, -2)}
            </p>
          );
        }

        return (
          <p key={idx} className="leading-relaxed text-ink/95">
            {renderInline(line)}
          </p>
        );
      })}
    </div>
  );
}
