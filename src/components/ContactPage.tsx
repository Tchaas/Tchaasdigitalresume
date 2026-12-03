import { motion, useReducedMotion } from "framer-motion";
import { Download, Github, Linkedin, Mail } from "lucide-react";
import contactImg from "../assets/TchaasCartoon.webp";
import { COMPETENCIES } from "../data/skills";
import { SignalLine } from "./SignalPulse";
import { MatchCard } from "./contact/MatchCard";
import { MATCH_ENDPOINT } from "./AskAI";

const EMAIL = "tchaasawright@gmail.com";
const LINKEDIN = "https://www.linkedin.com/in/tchaas-alexander-wright/";

const CHANNELS = [
  { icon: Mail, label: "Email", value: EMAIL, href: `mailto:${EMAIL}`, external: false },
  { icon: Linkedin, label: "LinkedIn", value: "Tchaas Alexander-Wright", href: LINKEDIN, external: true },
  { icon: Github, label: "GitHub", value: "View my projects", href: "https://github.com/Tchaas", external: true },
];

const DETAILS = [
  { label: "Location", value: "United States", note: "Open to remote opportunities" },
  { label: "Response time", value: "Within 24–48 hours", note: "Usually much faster" },
  { label: "Availability", value: "Open to opportunities", note: "Full-time & consulting" },
];

export function ContactPage() {
  const reduceMotion = useReducedMotion();
  const rise = (delay = 0) =>
    reduceMotion
      ? {}
      : {
          initial: { opacity: 0, y: 18 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, amount: 0.15 },
          transition: { duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] as const },
        };

  return (
    <div className="bg-[var(--color-ink-950)]">
      {/* header */}
      <section className="u-shell pt-14 pb-10 sm:pt-20 sm:pb-12">
        <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:gap-14">
          <motion.div {...rise()}>
            <p className="u-eyebrow u-eyebrow-accent mb-4">Contact</p>
            <h1 className="u-display text-[clamp(2.25rem,7vw,4.25rem)]">Let’s connect</h1>
            <p className="mt-6 max-w-[58ch] text-lg text-[var(--color-fog)]">
              I'm always excited to connect with professionals, discuss new opportunities, or explore
              potential collaborations. Whether you have a project in mind, want to discuss logistics
              innovation, or just want to say hello, I'd love to hear from you.
            </p>

            <ul className="mt-8 grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
              {CHANNELS.map(({ icon: Icon, label, value, href, external }) => (
                <li key={label}>
                  <a
                    href={href}
                    {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
                    className="u-card group flex h-full items-center gap-3 p-3.5 transition-colors hover:border-[var(--color-signal-500)]/60 hover:bg-[var(--color-ink-700)]"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-[var(--color-signal-500)]/15 text-[var(--color-signal-400)] transition-colors group-hover:bg-[var(--color-signal-500)] group-hover:text-white">
                      <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="u-eyebrow block text-[0.5625rem]">{label}</span>
                      <span className="block break-words text-sm text-[var(--color-bone)]">{value}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>

            <a
              href="/TchaasHAlexanderWright_Resume.pdf"
              download="TchaasHAlexanderWright_Resume.pdf"
              className="u-btn u-btn-primary mt-4 min-h-11"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download my résumé
            </a>
          </motion.div>

          <motion.div {...rise(0.08)} className="mx-auto w-full max-w-[360px] lg:max-w-[420px]">
            <div className="u-card overflow-hidden p-2">
              <img
                src={contactImg}
                alt="Illustration of Tchaas Alexander-Wright"
                width={1200}
                height={1200}
                loading="lazy"
                decoding="async"
                className="aspect-square w-full rounded object-cover"
              />
            </div>
          </motion.div>
        </div>
        <SignalLine duration={6} className="mt-12" />
      </section>

      {/* job matcher (hidden when the AI worker isn't configured) */}
      {MATCH_ENDPOINT && (
        <motion.div {...rise()} className="u-shell pb-12 sm:pb-16">
          <MatchCard />
        </motion.div>
      )}

      {/* what I bring */}
      <section className="u-shell pb-12 sm:pb-16" aria-labelledby="bring-title">
        <motion.div {...rise()}>
          <p className="u-eyebrow u-eyebrow-accent mb-3">What I bring to the table</p>
          <h2 id="bring-title" className="u-display max-w-[32ch] text-[clamp(1.5rem,4vw,2.25rem)]">
            Solutions that drive real business value
          </h2>
        </motion.div>
        <ul className="mt-8 grid gap-4 md:grid-cols-3">
          {COMPETENCIES.map((c, i) => (
            <motion.li key={c.id} {...rise(0.06 * i)} className="u-card relative flex flex-col gap-3 overflow-hidden p-6">
              <SignalLine
                duration={4.5}
                delay={i * 1.5}
                color="color-mix(in srgb, var(--color-signal-500) 35%, transparent)"
                className="absolute! inset-x-0 top-0"
              />
              <span className="u-mono text-xs text-[var(--color-brass-400)]">{c.id}</span>
              <h3 className="text-lg">{c.title}</h3>
              <p className="text-sm text-[var(--color-fog)]">{c.body}</p>
              <ul className="mt-auto flex flex-wrap gap-1.5 pt-2">
                {c.tags.map((t) => (
                  <li key={t} className="u-chip">
                    {t}
                  </li>
                ))}
              </ul>
            </motion.li>
          ))}
        </ul>

        <dl className="mt-4 grid gap-4 sm:grid-cols-3">
          {DETAILS.map((d) => (
            <div key={d.label} className="rounded border border-[var(--color-line)] px-5 py-4">
              <dt className="u-eyebrow">{d.label}</dt>
              <dd className="mt-1.5 text-[var(--color-bone)]">{d.value}</dd>
              <dd className="text-sm text-[var(--color-dim)]">{d.note}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* CTA */}
      <section className="u-section border-t border-[var(--color-line)] bg-[var(--color-ink-900)]">
        <motion.div {...rise()} className="u-shell flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="u-display text-[clamp(1.5rem,4vw,2.25rem)]">Ready to start a conversation?</h2>
            <p className="mt-3 max-w-[56ch] text-[var(--color-fog)]">
              Whether you're looking to collaborate on a project, explore job opportunities, or simply connect, I'm here and eager to hear from you.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a href={`mailto:${EMAIL}`} className="u-btn u-btn-primary min-h-11">
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              Send me an email
            </a>
            <a href={LINKEDIN} target="_blank" rel="noreferrer" className="u-btn min-h-11">
              <Linkedin className="h-3.5 w-3.5" aria-hidden="true" />
              Connect on LinkedIn
            </a>
          </div>
        </motion.div>
      </section>
    </div>
  );
}
