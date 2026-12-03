import { FormEvent, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";
import { NavLink } from "react-router-dom";
import { PERSONAS, type Persona } from "../../data/personas";
import { SignalLine } from "../SignalPulse";
import { isAskAIEnabled, openAskAI } from "../AskAI";

export type TraceStep = { tool: string; note: string };
export type TailorPhase = "idle" | "running" | "done";

/**
 * "Tailor this view": preset chips, a free-text box, the agent trace, and the
 * brief. Presentational only — ImpactPage owns the state and the timing.
 */
export function TailorBar({
  persona,
  phase,
  step,
  steps,
  notice,
  onPick,
  onDescribe,
  onReset,
}: {
  persona: Persona | null;
  phase: TailorPhase;
  /** index of the step in progress; steps before it are done */
  step: number;
  steps: TraceStep[];
  notice: string | null;
  onPick: (p: Persona) => void;
  onDescribe: (text: string) => void;
  onReset: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const [text, setText] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onDescribe(text);
  };

  return (
    <section
      aria-label="Tailor this view"
      className="u-card flex flex-col gap-6 border-[var(--color-signal-500)]/35 p-4 sm:p-5 lg:flex-row"
    >
      {/* controls + brief */}
      <div className="flex min-w-0 flex-[999_1_32rem] flex-col gap-4">
        <p className="u-eyebrow u-eyebrow-accent flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Tailor this view
        </p>

        <form onSubmit={submit} className="flex flex-wrap gap-2.5">
          <label htmlFor="tailor-who" className="sr-only">
            Who are you, or what role are you hiring for?
          </label>
          <input
            id="tailor-who"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={200}
            placeholder="e.g. I'm hiring a technical PM for a logistics platform"
            className="h-11 min-w-0 flex-[1_1_18rem] rounded border border-[var(--color-line-strong)] bg-[var(--color-ink-900)] px-3.5 text-base text-[var(--color-bone)] placeholder:text-[var(--color-dim)] focus-visible:border-[var(--color-signal-500)] sm:text-sm"
          />
          <button type="submit" className="u-btn u-btn-primary h-11">
            Tailor
          </button>
        </form>

        <div role="group" aria-label="Quick picks" className="flex flex-wrap gap-2">
          {PERSONAS.map((p) => {
            const on = persona?.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                onClick={() => onPick(p)}
                className={`min-h-10 rounded-full border px-3.5 text-sm transition-colors ${
                  on
                    ? "border-[var(--color-signal-500)] bg-[var(--color-signal-500)]/20 text-[var(--color-bone)]"
                    : "border-[var(--color-line-strong)] text-[var(--color-fog)] hover:border-white/30 hover:text-[var(--color-bone)]"
                }`}
              >
                {p.chip}
              </button>
            );
          })}
        </div>

        {notice && (
          <p role="status" className="text-sm text-[var(--color-brass-400)]">
            {notice}
          </p>
        )}

        <div aria-live="polite">
          <AnimatePresence>
            {phase === "done" && persona && (
              <motion.div
                key={persona.id}
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col gap-3 border-t border-[var(--color-line)] pt-4"
              >
                <p className="u-eyebrow" style={{ color: "var(--color-brass-400)" }}>
                  Why this view · {persona.chip}
                </p>
                <p className="max-w-[70ch] text-base text-[var(--color-bone)]">{persona.brief}</p>
                <div className="u-mono flex flex-wrap items-center gap-x-6 gap-y-1 text-[0.6875rem] uppercase tracking-[0.11em]">
                  <button
                    type="button"
                    onClick={onReset}
                    className="min-h-10 text-[var(--color-dim)] transition-colors hover:text-[var(--color-bone)]"
                  >
                    Reset view
                  </button>
                  {isAskAIEnabled && (
                    <button
                      type="button"
                      onClick={() =>
                        openAskAI(
                          `I'm reading Tchaas's profile through this lens: "${persona.chip}". Beyond these highlights, what else should I know?`,
                        )
                      }
                      className="min-h-10 text-[var(--color-signal-400)] transition-colors hover:text-[var(--color-bone)]"
                    >
                      Keep chatting
                    </button>
                  )}
                  <NavLink
                    to="/contact"
                    className="inline-flex min-h-10 items-center gap-1.5 text-[var(--color-signal-400)] transition-colors hover:text-[var(--color-bone)]"
                  >
                    Get in touch
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </NavLink>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* agent trace */}
      <AgentTrace phase={phase} step={step} steps={steps} />
    </section>
  );
}

function AgentTrace({ phase, step, steps }: { phase: TailorPhase; step: number; steps: TraceStep[] }) {
  const status = phase === "idle" ? "Idle" : phase === "running" ? "Working…" : "Done";
  return (
    <div className="flex-[1_1_18rem] rounded border border-[var(--color-line)] bg-[var(--color-ink-900)] p-4">
      <div className="u-mono mb-3 flex justify-between text-[0.625rem] uppercase tracking-[0.12em] text-[var(--color-dim)]">
        <span>Agent trace</span>
        <span aria-live="polite">{status}</span>
      </div>
      <ol className="relative flex flex-col gap-2.5">
        <SignalLine
          axis="y"
          duration={phase === "running" ? 1.2 : 4}
          color="rgba(255,255,255,.12)"
          className="absolute bottom-3 left-[3.5px] top-3"
        />
        {steps.map((s, i) => {
          const done = phase === "done" || (phase === "running" && i < step);
          const active = phase === "running" && i === step;
          return (
            <li
              key={s.tool}
              className={`flex items-start gap-2.5 transition-opacity duration-300 ${
                done || active ? "opacity-100" : "opacity-40"
              }`}
            >
              <span
                aria-hidden="true"
                className={`relative z-[1] mt-[5px] h-2 w-2 shrink-0 rounded-full ${
                  done
                    ? "bg-[var(--color-signal-500)]"
                    : active
                      ? "animate-pulse bg-[var(--color-signal-400)]"
                      : "border border-white/25 bg-[var(--color-ink-900)]"
                }`}
              />
              <span className="u-mono min-w-0 text-xs">
                <span
                  className={
                    done
                      ? "text-[var(--color-bone)]"
                      : active
                        ? "text-[var(--color-signal-400)]"
                        : "text-[var(--color-dim)]"
                  }
                >
                  {s.tool}
                </span>
                {(done || active) && s.note && (
                  <span className="block text-[0.6875rem] text-[var(--color-dim)]">{s.note}</span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
