import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";

// three.js lives in its own chunk, fetched after the page has painted.
const SignalNetworkCanvas = lazy(() => import("./SignalNetworkCanvas"));

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Full-bleed Signal network behind a section. Place it as the first child of
 * a `relative overflow-hidden` section. Fades in once the first frame is drawn;
 * until then (or without WebGL) the section's own background shows.
 */
export function SignalBackground({ intensity = 0.7 }: { intensity?: number }) {
  const reduceMotion = useReducedMotion();
  const [mount, setMount] = useState(false);
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);

  useEffect(() => {
    if (!hasWebGL()) return;
    // wait for the browser to be idle so the background never delays content
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(() => setMount(true), { timeout: 1200 });
      return () => (window as unknown as { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(id);
    }
    const id = window.setTimeout(() => setMount(true), 400);
    return () => window.clearTimeout(id);
  }, []);

  if (!mount) return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 transition-opacity duration-1000"
      style={{ opacity: ready ? 1 : 0 }}
    >
      <Suspense fallback={null}>
        <SignalNetworkCanvas still={!!reduceMotion} intensity={intensity} onReady={onReady} />
      </Suspense>
      {/* legibility scrim: darker where the text sits (left), clear on the right,
          and fading into the page at the bottom (a gradient, not a CSS mask,
          which is costly to composite on iOS) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(to bottom, transparent 55%, var(--color-ink-950) 100%), linear-gradient(90deg, rgba(8,9,12,.82) 0%, rgba(8,9,12,.45) 50%, rgba(8,9,12,.1) 100%)",
        }}
      />
    </div>
  );
}
