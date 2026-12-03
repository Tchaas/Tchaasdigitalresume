import { test } from "node:test";
import assert from "node:assert/strict";
import { checkMatchInput, checkReport, matchSystem, matchTools, REPORT_TOOL } from "../src/match";
import { trimWords } from "../src/tailor";

const src = { kind: "text" } as const;
const req = (requirement: string, level = "strong", source_ids = ["fedex-ba"], evidence = "Led 50+ sessions at FedEx.") => ({
  requirement,
  evidence,
  source_ids,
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

import { fetchWorkday, htmlToText, workdayCxsUrl } from "../src/match";

test("Workday links map to the posting's JSON endpoint", () => {
  const link =
    "https://salesforce.wd12.myworkdayjobs.com/External_Career_Site/job/California---San-Francisco/Applied-AI-Architect---Consumer-Business-Services_JR369157?source=LinkedIn_Jobs";
  assert.equal(
    workdayCxsUrl(link),
    "https://salesforce.wd12.myworkdayjobs.com/wday/cxs/salesforce/External_Career_Site/job/California---San-Francisco/Applied-AI-Architect---Consumer-Business-Services_JR369157",
  );
  assert.equal(
    workdayCxsUrl("https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite/job/US-CA-Santa-Clara/Engineer_JR1"),
    "https://nvidia.wd5.myworkdayjobs.com/wday/cxs/nvidia/NVIDIAExternalCareerSite/job/US-CA-Santa-Clara/Engineer_JR1",
  );
  assert.equal(workdayCxsUrl("https://boards.greenhouse.io/acme/jobs/1"), null);
  assert.equal(workdayCxsUrl("https://salesforce.wd12.myworkdayjobs.com/External_Career_Site"), null);
  assert.equal(workdayCxsUrl("https://evil.example/salesforce.wd12.myworkdayjobs.com/x/job/y"), null);
  assert.equal(workdayCxsUrl("https://myworkdayjobs.com.evil.example/x/job/y"), null);
});

test("posting HTML becomes readable text", () => {
  const t = htmlToText(
    "<p><b>What You&#39;ll Do</b></p><ul><li>Lead &amp; ship</li><li>Partner&nbsp;with sales</li></ul><script>x()</script><p>Pay: $1&ndash;2</p>",
  );
  assert.equal(t, "What You'll Do\n- Lead & ship\n- Partner with sales\n\nPay: $1–2");
});

test("Workday JSON is read into title and text; failures return null", async () => {
  const real = globalThis.fetch;
  const desc = `<p>About the role</p><ul>${"<li>Own enterprise AI architecture across many teams</li>".repeat(6)}</ul>`;
  try {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ jobPostingInfo: { title: "Applied AI Architect", location: "San Francisco", jobDescription: desc } }), {
        headers: { "Content-Type": "application/json" },
      })) as typeof fetch;
    const got = await fetchWorkday("https://x.wd1.myworkdayjobs.com/wday/cxs/x/s/job/a");
    assert.ok(got && got.title === "Applied AI Architect" && got.text.startsWith("Applied AI Architect\nSan Francisco\n\nAbout the role"));

    globalThis.fetch = (async () => new Response("", { status: 302, headers: { Location: "https://elsewhere.example" } })) as typeof fetch;
    assert.equal(await fetchWorkday("https://x.wd1.myworkdayjobs.com/wday/cxs/x/s/job/a"), null);

    globalThis.fetch = (async () => new Response(JSON.stringify({ jobPostingInfo: { title: "T", jobDescription: "<p>short</p>" } }))) as typeof fetch;
    assert.equal(await fetchWorkday("https://x.wd1.myworkdayjobs.com/wday/cxs/x/s/job/a"), null);
  } finally {
    globalThis.fetch = real;
  }
});

test("degrees and ventures count as evidence sources", () => {
  const r = checkReport(
    {
      posting_found: true,
      overall: "x",
      requirements: [
        req("BS or MS in CS or MIS", "strong", ["edu-msoe", "edu-gt"], "BS in Management Information Systems from MSOE; MS in Computer Science at Georgia Tech in progress."),
        req("AI tooling", "strong", ["venture-novaone-technology"], "Used GitHub Copilot to build JavaScript at NovaOne Technology."),
        req("Made-up school", "strong", ["edu-harvard"], "Harvard degree."),
      ],
      ask_me: [],
    },
    src,
  );
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.report.requirements[0].roleIds, ["edu-msoe", "edu-gt"]);
  assert.equal(r.report.requirements[0].level, "strong");
  assert.deepEqual(r.report.requirements[1].roleIds, ["venture-novaone-technology"]);
  assert.equal(r.report.requirements[2].level, "not_shown");
});

test("long evidence is trimmed at a word boundary", () => {
  const long = "Business Architect at FedEx since Mar 2025 with solution architecture work across many initiatives and teams, ".repeat(5);
  const r = checkReport({ posting_found: true, overall: "x", requirements: [req("A", "partial", ["fedex-ba"], long), req("B"), req("C")], ask_me: [] }, src);
  assert.ok(r.ok);
  if (!r.ok) return;
  const e = r.report.requirements[0].evidence;
  assert.ok(e.length <= 340 && e.endsWith("…") && !/\s\S{1,3}…$/.test(e.replace(/…$/, "x…")));
});

test("the prompt lists every evidence source id", () => {
  const s = matchSystem("# Profile");
  for (const id of ["fedex-ba", "edu-gt", "edu-msoe", "venture-novaone-technology"]) assert.ok(s.includes(`- ${id}:`), id);
});
