/**
 * Scroll-reveal motion, shared by every page so they behave the same.
 *
 * Sections start fading in a quarter of a screen *before* they scroll into
 * view, so by the time a visitor sees them they are already (nearly) in
 * place — no blank gaps while scrolling. Reduced-motion visitors get no
 * animation at all.
 */
const EASE = [0.22, 1, 0.36, 1] as const;

/** Start revealing 25% of the viewport height before the element enters. */
export const REVEAL_VIEWPORT = { once: true, margin: "0px 0px 25% 0px" } as const;

export function reveal(reduceMotion: boolean | null, delay = 0) {
  if (reduceMotion) return {};
  return {
    initial: { opacity: 0, y: 12 },
    whileInView: { opacity: 1, y: 0 },
    viewport: REVEAL_VIEWPORT,
    transition: { duration: 0.4, delay, ease: EASE },
  };
}
