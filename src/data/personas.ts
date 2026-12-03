/**
 * Preset "Tailor this view" audiences for the Impact page.
 *
 * Each preset replays locally (no AI call): it highlights a few metrics,
 * focuses one framework layer, and shows a short brief. Every claim in a
 * brief must come from src/data/experience.ts — if you reword a bullet or a
 * metric, re-read the briefs below.
 */
import { METRICS } from "./impact";

export type LayerId = "L1" | "L2" | "L3" | "L4" | "L5";
export type PersonaId = "tpm" | "architect" | "ai" | "ops";

export type Persona = {
  id: PersonaId;
  /** chip label */
  chip: string;
  /** 2–6 ids from METRICS; must be `featured` so they show in the All-roles view */
  metricIds: string[];
  layer: LayerId;
  brief: string;
  /** words that map a free-text description to this preset */
  keywords: RegExp;
};

export const PERSONAS: Persona[] = [
  {
    id: "tpm",
    chip: "Hiring a technical PM",
    metricIds: ["features-16", "analysis-50", "sources-15", "intake-40"],
    layer: "L4",
    brief:
      "Start with delivery: 16+ features shipped as a FedEx Product Owner leading three offshore backend teams, then agnostic APIs as Senior Product Owner. The AI agents that cut manual analysis by 50% show technical depth, and a data architecture spanning 15+ sources shows platform thinking.",
    keywords: /\b(pm|product|owner|tpm|roadmap|platform|api|backlog|agile)\b/i,
  },
  {
    id: "architect",
    chip: "Enterprise architecture role",
    metricIds: ["efficiency-15", "sources-15", "sessions-50", "intake-40"],
    layer: "L2",
    brief:
      "The architecture story: 25+ process maps and capability models behind a 15% operational efficiency gain, a data architecture integrating 15+ sources, 50+ cross-functional requirements sessions, and demand intake for 5 Agile Release Trains running 40% faster.",
    keywords: /\b(architect\w*|capabilit\w*|enterprise|togaf|business architecture|value stream\w*)\b/i,
  },
  {
    id: "ai",
    chip: "AI / automation team",
    metricIds: ["analysis-50", "intake-40", "scripts-100", "sources-15"],
    layer: "L2",
    brief:
      "Automation runs through the whole career: 100+ test automation scripts supported at Northwestern Mutual, then AI agents at FedEx that reduced manual analysis by 50% and cut demand intake processing time by 40%, on a data architecture spanning 15+ sources.",
    keywords: /\b(ai|ml|agent\w*|automat\w*|llm|genai|machine learning|data science)\b/i,
  },
  {
    id: "ops",
    chip: "Logistics ops leader",
    metricIds: ["fy25-value", "efficiency-15", "sessions-50", "intake-40"],
    layer: "L5",
    brief:
      "Value first: about $118M in FY25 business value, $39.8M of it direct cost reduction and avoidance across Fleet Asset and Sortation. Behind it: 50+ requirements sessions on volume forecasting and dynamic routing, a 15% operational efficiency gain, and 40% faster demand intake.",
    keywords: /\b(ops|operation\w*|logistic\w*|supply|network|freight|transport\w*|fleet|sortation|routing|warehouse|shipping)\b/i,
  },
];

export const getPersona = (id: string | null | undefined) => PERSONAS.find((p) => p.id === id);

/** Map a visitor's own words to the closest preset, or null if nothing fits. */
export function matchPersona(text: string): Persona | null {
  const t = text.trim();
  if (!t) return null;
  // Most specific first: architecture and ops words beat generic "product" or "AI".
  for (const id of ["architect", "ops", "ai", "tpm"] as PersonaId[]) {
    const p = getPersona(id)!;
    if (p.keywords.test(t)) return p;
  }
  return null;
}

// Guard against typos when editing: every preset metric must exist and be featured.
if (import.meta.env.DEV) {
  for (const p of PERSONAS) {
    for (const id of p.metricIds) {
      const m = METRICS.find((x) => x.id === id);
      if (!m?.featured) console.warn(`[personas] ${p.id}: metric "${id}" is missing or not featured`);
    }
  }
}
