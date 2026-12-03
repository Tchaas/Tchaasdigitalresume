import { FormEvent, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Copy, Link2, Mail, MessageSquare, RotateCcw } from "lucide-react";
import { NavLink } from "react-router-dom";
import { getEvidenceSource } from "../../data/evidence";
import { MATCH_ENDPOINT, isAskAIEnabled, openAskAI } from "../AskAI";
import { readEvents } from "../impact/useTailor";
import { SignalLine } from "../SignalPulse";

/**
 * "Match me to your role": a visitor shares a job posting link (or pastes the
 * text) and the worker's /match agent maps each requirement to résumé
 * evidence. See worker/src/match.ts for the agent and its validation.
 */

type Level = "strong" | "partial" | "not_shown";
type Requirement = { requirement: string; evidence: string; roleIds: string[]; level: Level };
type Report = {
  roleTitle: string;
  company: string;
  overall: string;
  requirements: Requirement[];
  askMe: string[];
  source: { kind: "url"; url: string; title: string } | { kind: "text" } | { kind: "sample" };
};
type StepKey = "source" | "analyze" | "report";
type StepState = { status: "pending" | "active" | "done" | "failed"; note: string };

const EMAIL = "tchaasawright@gmail.com";

const LEVEL: Record<Level, { label: string; badge: string; bar: string }> = {
  strong: {
    label: "Strong",
    badge: "border-[var(--color-signal-500)]/50 bg-[var(--color-signal-500)]/15 text-[#C2C8FF]",
    bar: "var(--color-signal-500)",
  },
  partial: {
    label: "Partial",
    badge: "border-[var(--color-brass-500)]/50 bg-[var(--color-brass-500)]/10 text-[var(--color-brass-400)]",
    bar: "var(--color-brass-400)",
  },
  not_shown: {
    label: "Not shown",
    badge: "border-[var(--color-line-strong)] text-[var(--color-fog)]",
    bar: "#4A5262",
  },
};

/** A fictional posting, mapped by hand from résumé facts, so visitors can see the output for free. */
const SAMPLE: Report = {
  roleTitle: "Senior Technical Product Manager, Logistics Platform",
  company: "",
  overall:
    "Strong fit on scaled-agile delivery, API platforms, data architecture and the logistics domain; hands-on analytics is lighter, and P&L ownership isn't shown.",
  requirements: [
    {
      requirement: "7+ years in product management or business analysis",
      evidence: "Product and business analysis roles since 2017 across FedEx, Kohl's and FIS; Business Architect at FedEx since 2025.",
      roleIds: ["fedex-ba", "kohls", "fis-bsa"],
      level: "strong",
    },
    {
      requirement: "Scaled agile (SAFe) delivery",
      evidence: "Streamlined demand intake for 5 Agile Release Trains, cutting processing time by 40%; SAFe 6 certified.",
      roleIds: ["fedex-ba"],
      level: "strong",
    },
    {
      requirement: "Own API-first platform products",
      evidence: "Led backend teams building agnostic APIs for multiple business areas, and structured API contracts for all UI applications.",
      roleIds: ["fedex-spo", "fedex-po"],
      level: "strong",
    },
    {
      requirement: "Data architecture across many systems",
      evidence: "Architected data architecture integrating 15+ data sources, with a projected 60% improvement in data consistency.",
      roleIds: ["fedex-ba"],
      level: "strong",
    },
    {
      requirement: "Apply AI to automate workflows",
      evidence: "Led AI agents that automate business architecture tasks, reducing manual analysis by 50%.",
      roleIds: ["fedex-ba"],
      level: "strong",
    },
    {
      requirement: "Logistics or transportation domain",
      evidence: "Architectural direction across Transportation Network and Labor, and solutions bridging FedEx Express and Ground.",
      roleIds: ["fedex-ba"],
      level: "strong",
    },
    {
      requirement: "Hands-on SQL and analytics",
      evidence: "Used SQL to trace payment transactions and validate payment data at Kohl's.",
      roleIds: ["kohls"],
      level: "partial",
    },
    { requirement: "P&L or pricing ownership", evidence: "Not shown in the profile", roleIds: [], level: "not_shown" },
  ],
  askMe: [
    "How were the demand-intake AI agents built, and how was the 50% reduction measured?",
    "How close has the FedEx portfolio work come to pricing or P&L decisions?",
  ],
  source: { kind: "sample" },
};

/** Evidence chip: a job, degree or venture, linking to the page that shows it. */
const sourceChip = (id: string) => {
  const s = getEvidenceSource(id);
  return s ? { label: s.label, route: s.route } : null;
};

function summaryText(r: Report) {
  const head = `${r.roleTitle}${r.company ? ` at ${r.company}` : ""}`;
  const by = (l: Level) => r.requirements.filter((q) => q.level === l);
  const lines = [`Fit summary: ${head}`, "", r.overall, ""];
  for (const l of ["strong", "partial", "not_shown"] as Level[]) {
    const rows = by(l);
    if (!rows.length) continue;
    lines.push(`${LEVEL[l].label}:`);
    for (const q of rows) lines.push(`- ${q.requirement}${l === "not_shown" ? "" : ` — ${q.evidence}`}`);
    lines.push("");
  }
  if (r.source.kind === "url") lines.push(`Posting: ${r.source.url}`);
  lines.push("Mapped on tchaasawright.com");
  return lines.join("\n");
}

const STEP_LABEL = (mode: "link" | "text"): Record<StepKey, string> => ({
  source: mode === "link" ? "web_fetch" : "read_posting",
  analyze: "map_to_profile",
  report: "report_match",
});

const emptySteps = (): Record<StepKey, StepState> => ({
  source: { status: "pending", note: "" },
  analyze: { status: "pending", note: "" },
  report: { status: "pending", note: "" },
});

export function MatchCard() {
  const reduceMotion = useReducedMotion();
  const [mode, setMode] = useState<"link" | "text">("link");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [phase, setPhase] = useState<"idle" | "running" | "done">("idle");
  const [steps, setSteps] = useState(emptySteps);
  const [report, setReport] = useState<Report | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (report && phase === "done") resultRef.current?.focus({ preventScroll: true });
  }, [report, phase]);

  const setStep = (k: StepKey, s: Partial<StepState>) => setSteps((prev) => ({ ...prev, [k]: { ...prev[k], ...s } }));

  const toText = (message: string) => {
    setMode("text");
    setNotice(message);
    setPhase("idle");
    setSteps(emptySteps());
    window.setTimeout(() => textRef.current?.focus(), 50);
  };

  const run = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!MATCH_ENDPOINT) return;
    const payload = mode === "link" ? { url: url.trim() } : { text: text.trim() };
    if (!Object.values(payload)[0]) {
      setNotice(mode === "link" ? "Add a link to the job posting." : "Paste the job description.");
      return;
    }
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    const timeout = window.setTimeout(() => ctrl.abort(), 90000);
    setNotice(null);
    setReport(null);
    setCopied(false);
    setSteps(emptySteps());
    setPhase("running");

    try {
      const res = await fetch(MATCH_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });
      if (!res.ok || res.headers.get("Content-Type")?.includes("application/json")) {
        const body = (await res.json().catch(() => ({}))) as { error?: string; needsText?: boolean };
        if (body.needsText) return toText(body.error ?? "Paste the job description instead.");
        setPhase("idle");
        setNotice(
          body.error ??
            (res.status === 429 ? "Matching takes a moment — try again in a minute." : "The matcher isn't available right now."),
        );
        return;
      }
      let got: Report | null = null;
      for await (const ev of readEvents(res)) {
        if (ev.type === "step") {
          const k: StepKey = ev.step === "fetch" || ev.step === "read" ? "source" : (ev.step as StepKey);
          if (k in STEP_LABEL(mode)) setStep(k, { status: ev.status as StepState["status"], note: String(ev.note ?? "") });
        } else if (ev.type === "result") {
          got = ev.report as Report;
          setReport(got);
        } else if (ev.type === "needs_text") {
          return toText(String(ev.message));
        } else if (ev.type === "error") {
          throw new Error(String(ev.message));
        }
      }
      if (!got) throw new Error("incomplete");
      setPhase("done");
    } catch (err) {
      if (ctrl.signal.aborted && abort.current !== ctrl) return;
      setPhase("idle");
      setSteps(emptySteps());
      const busy = err instanceof Error && /busy/i.test(err.message);
      setNotice(
        busy
          ? "The matcher is busy right now. Try again in a minute, or email me directly."
          : "The matcher couldn't finish that one. Try again, paste the description, or email me directly.",
      );
    } finally {
      window.clearTimeout(timeout);
      if (abort.current === ctrl) abort.current = null;
    }
  };

  const showSample = () => {
    abort.current?.abort();
    setNotice(null);
    setCopied(false);
    setSteps({
      source: { status: "done", note: "Sample posting (fictional)" },
      analyze: { status: "done", note: "" },
      report: { status: "done", note: `${SAMPLE.requirements.length} requirements mapped` },
    });
    setReport(SAMPLE);
    setPhase("done");
  };

  const startOver = () => {
    abort.current?.abort();
    setReport(null);
    setPhase("idle");
    setSteps(emptySteps());
    setNotice(null);
  };

  const copy = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(summaryText(report));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setNotice("Copy isn't available here. Select the text and copy it instead.");
    }
  };

  if (!MATCH_ENDPOINT) return null;

  const labels = STEP_LABEL(report?.source.kind === "text" ? "text" : mode);
  const counts = report
    ? (["strong", "partial", "not_shown"] as Level[]).map((l) => ({ l, n: report.requirements.filter((q) => q.level === l).length }))
    : [];
  const total = report?.requirements.length ?? 1;
  const mailto = report
    ? `mailto:${EMAIL}?subject=${encodeURIComponent(`Role match: ${report.roleTitle}`)}&body=${encodeURIComponent(
        summaryText(report).slice(0, 1800),
      )}`
    : `mailto:${EMAIL}`;

  return (
    <section
      aria-labelledby="match-title"
      className="u-card flex flex-col gap-5 border-[var(--color-signal-500)]/35 p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="match-title" className="u-eyebrow u-eyebrow-accent flex items-center gap-2 text-[0.6875rem]">
          <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
          Match me to your role
        </h2>
        <div role="group" aria-label="How to share the posting" className="u-mono flex overflow-hidden rounded border border-[var(--color-line-strong)] text-[0.625rem] uppercase tracking-[0.1em]">
          {(["link", "text"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => {
                setMode(m);
                setNotice(null);
              }}
              className={`min-h-9 px-3.5 transition-colors ${
                mode === m ? "bg-[var(--color-signal-500)] text-white" : "text-[var(--color-fog)] hover:text-[var(--color-bone)]"
              }`}
            >
              {m === "link" ? "Job link" : "Paste text"}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={run} className="flex flex-col gap-2.5">
        <div className="flex flex-wrap gap-2.5">
          {mode === "link" ? (
            <>
              <label htmlFor="match-url" className="sr-only">
                Link to the job posting
              </label>
              <input
                id="match-url"
                type="url"
                inputMode="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                maxLength={250}
                placeholder="https://boards.greenhouse.io/company/jobs/12345"
                className="h-12 min-w-0 flex-[1_1_20rem] rounded border border-[var(--color-line-strong)] bg-[var(--color-ink-900)] px-3.5 text-base text-[var(--color-bone)] placeholder:text-[var(--color-dim)] focus-visible:border-[var(--color-signal-500)] sm:text-sm"
              />
            </>
          ) : (
            <>
              <label htmlFor="match-text" className="sr-only">
                Job description text
              </label>
              <textarea
                id="match-text"
                ref={textRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={6000}
                rows={5}
                placeholder="Paste the job description, or at least its requirements…"
                className="min-h-28 min-w-0 flex-[1_1_100%] resize-y rounded border border-[var(--color-line-strong)] bg-[var(--color-ink-900)] px-3.5 py-3 text-base text-[var(--color-bone)] placeholder:text-[var(--color-dim)] focus-visible:border-[var(--color-signal-500)] sm:text-sm"
              />
            </>
          )}
          <button type="submit" disabled={phase === "running"} className="u-btn u-btn-primary h-12 disabled:opacity-60">
            {phase === "running" ? "Mapping…" : "Map my fit"}
          </button>
          <button type="button" onClick={showSample} className="u-btn h-12">
            Try a sample
          </button>
        </div>
        <p className="text-xs text-[var(--color-dim)]">
          Works with public postings on Greenhouse, Lever, Workday and most company career pages. Sites that need a sign-in,
          like LinkedIn, can't be read, so paste the text instead. Runs on Claude; nothing you share is stored.
        </p>
        {notice && (
          <p role="status" className="text-sm text-[var(--color-brass-400)]">
            {notice}
          </p>
        )}
      </form>

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        {/* trace */}
        <div className="rounded border border-[var(--color-line)] bg-[var(--color-ink-900)] p-4 lg:max-w-[20rem] lg:flex-[1_1_16rem]">
          <div className="u-mono mb-3 flex justify-between text-[0.625rem] uppercase tracking-[0.12em] text-[var(--color-dim)]">
            <span>Agent trace</span>
            <span aria-live="polite">{phase === "running" ? "Working…" : phase === "done" ? "Done" : "Idle"}</span>
          </div>
          <ol className="relative flex flex-col gap-2.5">
            <SignalLine
              axis="y"
              duration={phase === "running" ? 1.2 : 4}
              color="rgba(255,255,255,.12)"
              className="absolute bottom-3 left-[3.5px] top-3"
            />
            {(Object.keys(labels) as StepKey[]).map((k) => {
              const s = steps[k];
              return (
                <li key={k} className={`flex items-start gap-2.5 transition-opacity duration-300 ${s.status === "pending" ? "opacity-40" : ""}`}>
                  <span
                    aria-hidden="true"
                    className={`relative z-[1] mt-[5px] h-2 w-2 shrink-0 rounded-full ${
                      s.status === "done"
                        ? "bg-[var(--color-signal-500)]"
                        : s.status === "active"
                          ? "animate-pulse bg-[var(--color-signal-400)]"
                          : s.status === "failed"
                            ? "bg-[var(--color-brass-500)]"
                            : "border border-white/25 bg-[var(--color-ink-900)]"
                    }`}
                  />
                  <span className="u-mono min-w-0 text-xs">
                    <span className={s.status === "done" ? "text-[var(--color-bone)]" : s.status === "active" ? "text-[var(--color-signal-400)]" : "text-[var(--color-dim)]"}>
                      {labels[k]}
                    </span>
                    {s.note && <span className="block break-words text-[0.6875rem] text-[var(--color-dim)]">{s.note}</span>}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        {/* result */}
        <div ref={resultRef} tabIndex={-1} aria-live="polite" className="min-w-0 outline-none lg:flex-[999_1_32rem]">
          <AnimatePresence mode="wait">
            {report ? (
              <motion.div
                key="report"
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col gap-4"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="u-eyebrow" style={{ color: "var(--color-brass-400)" }}>
                    {report.source.kind === "sample" ? "Sample posting (fictional) · " : ""}
                    {report.roleTitle}
                    {report.company ? ` · ${report.company}` : ""}
                  </p>
                  {report.source.kind === "url" && (
                    <a href={report.source.url} target="_blank" rel="noreferrer" className="u-mono text-[0.625rem] uppercase tracking-[0.1em] text-[var(--color-signal-400)] hover:text-[var(--color-bone)]">
                      View posting
                    </a>
                  )}
                </div>
                <p className="max-w-[68ch] text-[1.0625rem] text-[var(--color-bone)]">{report.overall}</p>

                <div
                  role="img"
                  aria-label={counts.map((c) => `${c.n} ${LEVEL[c.l].label.toLowerCase()}`).join(", ")}
                  className="flex h-2.5 gap-[2px] overflow-hidden rounded-sm bg-[var(--color-ink-700)]"
                >
                  {counts.map((c) => (
                    <motion.span
                      key={c.l}
                      initial={reduceMotion ? false : { width: 0 }}
                      animate={{ width: `${(c.n / total) * 100}%` }}
                      transition={{ duration: 1, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
                      className="block h-full"
                      style={{ background: LEVEL[c.l].bar }}
                    />
                  ))}
                </div>
                <p className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[var(--color-fog)]">
                  {counts.map((c) => (
                    <span key={c.l} className="inline-flex items-center gap-1.5">
                      <span aria-hidden="true" className="h-2 w-2 rounded-sm" style={{ background: LEVEL[c.l].bar }} />
                      {c.n} {LEVEL[c.l].label.toLowerCase()}
                    </span>
                  ))}
                </p>

                <ul className="flex flex-col divide-y divide-[var(--color-line)] rounded border border-[var(--color-line)]">
                  {report.requirements.map((q, i) => (
                    <motion.li
                      key={`${q.requirement}-${i}`}
                      initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.35, delay: reduceMotion ? 0 : 0.05 * i }}
                      className="grid gap-x-5 gap-y-1.5 p-3.5 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)_auto] sm:p-4"
                    >
                      <span className="text-sm text-[var(--color-bone)]">{q.requirement}</span>
                      <span className="flex flex-col gap-1.5 text-sm text-[var(--color-fog)]">
                        {q.evidence}
                        {q.roleIds?.length > 0 && (
                          <span className="flex flex-wrap gap-1.5">
                            {q.roleIds.map((id) => {
                              const chip = sourceChip(id);
                              return chip ? (
                                <NavLink key={id} to={chip.route} className="u-chip hover:text-[var(--color-bone)]">
                                  {chip.label}
                                </NavLink>
                              ) : null;
                            })}
                          </span>
                        )}
                      </span>
                      <span className="sm:text-right">
                        <span className={`u-mono inline-block rounded border px-2 py-0.5 text-[0.625rem] uppercase tracking-[0.1em] ${LEVEL[q.level].badge}`}>
                          {LEVEL[q.level].label}
                        </span>
                      </span>
                    </motion.li>
                  ))}
                </ul>

                <div className="grid gap-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
                  {report.askMe.length > 0 && (
                    <div className="rounded border border-[var(--color-line)] bg-[var(--color-ink-800)] p-4">
                      <p className="u-eyebrow mb-2">Worth asking me</p>
                      <ul className="flex flex-col gap-1.5 text-sm text-[var(--color-bone)]">
                        {report.askMe.map((q) => (
                          <li key={q}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="flex flex-col gap-3 rounded border border-[var(--color-line)] bg-[var(--color-ink-800)] p-4">
                    <p className="u-eyebrow">Next step</p>
                    <div className="flex flex-wrap gap-2">
                      <a href={mailto} className="u-btn u-btn-primary min-h-10">
                        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                        Email me this match
                      </a>
                      <button type="button" onClick={copy} className="u-btn min-h-10">
                        {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                        {copied ? "Copied" : "Copy summary"}
                      </button>
                      {isAskAIEnabled && (
                        <button
                          type="button"
                          onClick={() => openAskAI(`I just mapped Tchaas against this role:\n\n${summaryText(report)}\n\nWhat else should I know?`)}
                          className="u-btn min-h-10"
                        >
                          <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                          Discuss in chat
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-[var(--color-dim)]">Or write to {EMAIL}</p>
                    <button type="button" onClick={startOver} className="u-mono inline-flex min-h-10 items-center gap-1.5 self-start text-[0.625rem] uppercase tracking-[0.11em] text-[var(--color-dim)] hover:text-[var(--color-bone)]">
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Start over
                    </button>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div key="how" initial={false} exit={reduceMotion ? undefined : { opacity: 0 }} className="rounded border border-[var(--color-line)] p-5 sm:p-6">
                <p className="u-eyebrow mb-5">How the match works</p>
                <ol className="relative grid grid-cols-3 gap-3 sm:gap-4">
                  <SignalLine
                    duration={phase === "running" ? 1.6 : 3.2}
                    color="rgba(255,255,255,.14)"
                    className="absolute! left-[16.7%] right-[16.7%] top-5 w-auto!"
                  />
                  {[
                    ["01", "Your posting", "A link or pasted text, read once and never stored"],
                    ["02", "Requirements", "Pulled out in the posting's own words"],
                    ["03", "My evidence", "Each one matched to a résumé line, gaps included"],
                  ].map(([n, t, b]) => (
                    <li key={n} className="relative z-[1] flex flex-col items-center gap-2 text-center">
                      <span className="u-mono flex h-10 w-10 items-center justify-center rounded-full border border-[var(--color-signal-500)]/60 bg-[var(--color-ink-850)] text-xs text-[var(--color-signal-400)]">
                        {n}
                      </span>
                      <span className="font-[family-name:var(--font-display)] text-sm font-semibold text-[var(--color-bone)] sm:text-base">{t}</span>
                      <span className="max-w-[22ch] text-xs text-[var(--color-dim)] sm:text-sm">{b}</span>
                    </li>
                  ))}
                </ol>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
