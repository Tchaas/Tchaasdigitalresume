import { useEffect, useRef, useState } from "react";
import { useInView, useReducedMotion } from "framer-motion";

/**
 * Counts a figure such as "$118M" or "40%" up from zero the first time it
 * scrolls into view (ease-out cubic). Shows the final value at once for
 * reduced-motion visitors and for screen readers (aria-label).
 */
export function CountUp({ value, duration = 1.3 }: { value: string; duration?: number }) {
  const match = value.match(/^([^\d]*)([\d.,]+)(.*)$/);
  const prefix = match?.[1] ?? "";
  const target = match ? parseFloat(match[2].replace(/,/g, "")) : NaN;
  const suffix = match?.[3] ?? "";
  const decimals = match?.[2].includes(".") ? match[2].split(".")[1].length : 0;

  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(reduceMotion || Number.isNaN(target) ? target : 0);

  useEffect(() => {
    if (!inView || reduceMotion || Number.isNaN(target)) {
      setShown(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / (duration * 1000));
      setShown(target * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, reduceMotion, target, duration]);

  if (Number.isNaN(target)) return <span>{value}</span>;
  // The final value, invisible, sets the box size; the counting value sits on
  // top of it. Digits are tabular, so the width never changes mid-count and
  // nothing beside or below the number shifts (no layout shift).
  return (
    <span ref={ref} aria-label={value} className="inline-grid tabular-nums">
      <span aria-hidden="true" className="invisible col-start-1 row-start-1">
        {value}
      </span>
      <span aria-hidden="true" className="col-start-1 row-start-1">
        {prefix}
        {shown.toFixed(decimals)}
        {suffix}
      </span>
    </span>
  );
}
