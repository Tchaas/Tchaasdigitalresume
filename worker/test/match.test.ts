import { test } from "node:test";
import assert from "node:assert/strict";
import { checkMatchInput, checkReport, matchSystem, matchTools, REPORT_TOOL } from "../src/match";
import { trimWords } from "../src/tailor";

const src = { kind: "text" } as const;
const req = (requirement: string, level = "strong", role_ids = ["fedex-ba"], evidence = "Led 50+ sessions at FedEx.") => ({
  requirement,
  evidence,
  role_ids,
  level,
});

test("sign-in job sites ask for pasted text without calling Claude", () => {
  const r = checkMatchInput({ url: "https://www.linkedin.com/jobs/view/123" });
  assert.equal(r.ok, false);
  assert.ok(!r.ok && r.needsText && r.status === 200);
});

test("links must be https, credential-free, and short enough to fetch", () => {
  assert.equal(checkMatchInput({ url: "http://example.com/job" }).ok, false);
  assert.equal(checkMatchInput({ url: "https://user:pw@example.com/job" }).ok, false);
  assert.equal(checkMatchInput({ url: "not a link" }).ok, false);
  assert.equal(checkMatchInput({ url: `https://example.com/${"a".repeat(260)}` }).ok, false);
  const ok = checkMatchInput({ url: " https://boards.greenhouse.io/acme/jobs/1 " });
  assert.ok(ok.ok && ok.input.mode === "url" && ok.input.url === "https://boards.greenhouse.io/acme/jobs/1");
});

test("pasted text has sensible length limits", () => {
  assert.equal(checkMatchInput({ text: "too short" }).ok, false);
  assert.equal(checkMatchInput({ text: "x".repeat(6001) }).ok, false);
  assert.ok(checkMatchInput({ text: "Requirements: ".padEnd(200, "SQL, SAFe, APIs. ") }).ok);
  assert.equal(checkMatchInput({}).ok, false);
});

test("unknown roles are stripped and unsupported claims become 'not shown'", () => {
  const r = checkReport(
    {
      posting_found: true,
      role_title: "**Senior PM**",
      company: "Acme",
      overall: "Good fit.",
      requirements: [
        req("APIs", "strong", ["fedex-po", "made-up-role"]),
        req("Kubernetes", "strong", ["made-up-role"]),
        req("P&L", "partial", [], "Not shown in the profile"),
        req("SAFe", "bogus-level"),
      ],
      ask_me: ["Q1", "Q2", "Q3", "Q4"],
    },
    src,
  );
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.report.roleTitle, "Senior PM");
  assert.deepEqual(r.report.requirements[0].roleIds, ["fedex-po"]);
  assert.equal(r.report.requirements[1].level, "not_shown");
  assert.equal(r.report.requirements[1].evidence, "Not shown in the profile");
  assert.equal(r.report.requirements[2].level, "not_shown");
  assert.equal(r.report.requirements[3].level, "not_shown");
  assert.equal(r.report.askMe.length, 3);
});

test("too few requirements is sent back to the model", () => {
  const r = checkReport({ posting_found: true, overall: "x", requirements: [req("A"), req("B")], ask_me: [] }, src);
  assert.equal(r.ok, false);
});

test("a page that isn't a posting is flagged", () => {
  const r = checkReport({ posting_found: false, requirements: [], ask_me: [] }, src);
  assert.ok(!r.ok && r.notPosting);
});

test("at most 10 requirements are kept", () => {
  const many = Array.from({ length: 14 }, (_, i) => req(`R${i}`));
  const r = checkReport({ posting_found: true, overall: "x", requirements: many, ask_me: [] }, src);
  assert.ok(r.ok && r.report.requirements.length === 10);
});

test("web fetch is limited to one fetch of the visitor's own link", () => {
  const tools = matchTools("url") as Array<Record<string, unknown>>;
  const wf = tools.find((t) => t.name === "web_fetch")!;
  assert.equal(wf.type, "web_fetch_20250910");
  assert.equal(wf.max_uses, 1);
  assert.deepEqual(wf.url_sources, { client_tool_results: { type: "none" }, server_tool_results: { type: "none" } });
  assert.equal(matchTools("text").length, 1);
  assert.equal(REPORT_TOOL.strict, true);
});

test("prompt treats the posting as untrusted data", () => {
  const s = matchSystem("# Profile");
  assert.match(s, /untrusted content/);
  assert.match(s, /Not shown in the profile/);
});

test("tailor reasons are trimmed at a word boundary", () => {
  const long = "A sortation network leader hiring ops leaders cares about measured operational gains and cross-functional leadership";
  const t = trimWords(long, 80);
  assert.ok(t.length <= 80 && t.endsWith("…") && !t.includes("lea…"));
});
