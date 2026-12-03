/**
 * Everything the job matcher may cite as evidence: work roles, degrees, and
 * ventures / board service. Shared by the website (chips that link to the
 * right page) and the worker (the ids Claude may use, and their validation).
 */
import { ROLES } from "./experience";
import { CREDENTIALS } from "./education";
import { COMMUNITY, VENTURES } from "./ventures";

export type EvidenceSource = {
  id: string;
  kind: "role" | "education" | "venture";
  /** chip text */
  label: string;
  /** page the chip opens */
  route: string;
  /** one line for the model's catalog */
  describe: string;
};

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const shortTitle = (t: string) =>
  t.replace("Senior Business System Analyst / Product Owner", "Sr. BSA / PO").replace("Associate Automation Quality Assurance", "Automation QA");

export const EVIDENCE_SOURCES: EvidenceSource[] = [
  ...ROLES.map((r) => ({
    id: r.id,
    kind: "role" as const,
    label: `${r.company} · ${shortTitle(r.title)}`,
    route: "/experience",
    describe: `Job: ${r.title}, ${r.company} (${r.period})`,
  })),
  ...CREDENTIALS.map((c) => ({
    id: `edu-${c.id}`,
    kind: "education" as const,
    label: `${c.abbr ?? c.school} · ${c.degree.replace("Master of Science", "MS").replace("Bachelor of Science", "BS").replace("Associate of Science", "AS").replace("Master of Business Administration", "MBA")}${c.inProgress ? " (in progress)" : ""}`,
    route: "/education",
    describe: `Degree: ${c.degree}, ${c.school} (${c.inProgress ? `in progress, ${c.period}` : "completed"})`,
  })),
  ...[...VENTURES, ...COMMUNITY].map((v) => ({
    id: `venture-${slug(v.name)}`,
    kind: "venture" as const,
    label: `${v.name} · ${v.role}`,
    route: "/professional-development",
    describe: `Venture/board role: ${v.role}, ${v.name}`,
  })),
];

export const EVIDENCE_IDS = EVIDENCE_SOURCES.map((s) => s.id);
export const getEvidenceSource = (id: string) => EVIDENCE_SOURCES.find((s) => s.id === id);
