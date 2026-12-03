import type { CSSProperties } from "react";

/**
 * A 1px line with a glowing dot travelling along it — the site's signature
 * motion, first used on the strategy-to-value framework. Use it only on lines
 * that mean "flow" (a rule, a rail, a timeline), never on numbers or buttons.
 * Hidden under prefers-reduced-motion (see .u-signal-dot in index.css).
 */
export function SignalLine({
  axis = "x",
  duration = 6,
  delay = 0,
  className = "",
  color = "var(--color-line)",
  style,
}: {
  axis?: "x" | "y";
  /** seconds per pass */
  duration?: number;
  /** seconds before the first pass */
  delay?: number;
  className?: string;
  color?: string;
  style?: CSSProperties;
}) {
  const horizontal = axis === "x";
  return (
    <div
      aria-hidden="true"
      className={`${horizontal ? "relative h-px w-full" : "w-px"} ${className}`}
      style={{ background: color, ...style }}
    >
      <span
        className="u-signal-track"
        style={{
          animationName: horizontal ? "signal-x" : "signal-y",
          animationDuration: `${duration}s`,
          animationDelay: `${delay}s`,
        }}
      >
        <span className="u-signal-dot" style={horizontal ? { top: 0, left: 0 } : { top: 0, left: "50%" }} />
      </span>
    </div>
  );
}
