import { test } from "node:test";
import assert from "node:assert/strict";
import { checkToolUse, HIGHLIGHTABLE, TOOLS, tailorSystem } from "../src/tailor";

const fresh = () => ({ highlighted: false });

test("unknown metric ids never reach the browser", () => {
  const r = checkToolUse("highlight_metrics", { metric_ids: ["intake-40", "made-up", "analysis-50", "intake-40"], reason: "x" }, fresh());
  assert.ok(r.ok);
  if (r.ok && r.event.type === "highlight") assert.deepEqual(r.event.metricIds, ["intake-40", "analysis-50"]);
});

test("fewer than two valid ids is rejected and the model is told the valid list", () => {
  const r = checkToolUse("highlight_metrics", { metric_ids: ["made-up", "intake-40"], reason: "x" }, fresh());
  assert.equal(r.ok, false);
  assert.match(r.result, /Pick 2 to 6 ids/);
});

test("highlights are capped at six", () => {
  const r = checkToolUse("highlight_metrics", { metric_ids: HIGHLIGHTABLE, reason: "x" }, fresh());
  assert.ok(r.ok && r.event.type === "highlight" && r.event.metricIds.length === 6);
});

test("only non-featured metrics are not highlightable", () => {
  const r = checkToolUse("highlight_metrics", { metric_ids: ["teams-3", "apps-6"], reason: "x" }, fresh());
  assert.equal(r.ok, false);
});

test("framework layer must be L1–L5", () => {
  assert.equal(checkToolUse("focus_framework_layer", { layer_id: "L9" }, fresh()).ok, false);
  assert.ok(checkToolUse("focus_framework_layer", { layer_id: "L2" }, fresh()).ok);
});

test("brief requires highlights first and stays short and plain", () => {
  assert.equal(checkToolUse("compose_brief", { audience: "PM", brief: "Hi." }, fresh()).ok, false);
  const long = Array.from({ length: 90 }, () => "word").join(" ");
  assert.equal(checkToolUse("compose_brief", { audience: "PM", brief: long }, { highlighted: true }).ok, false);
  const r = checkToolUse("compose_brief", { audience: "**Hiring** manager", brief: "Tchaas shipped 16+ features." }, { highlighted: true });
  assert.ok(r.ok && r.final && r.event.type === "brief" && r.event.audience === "Hiring manager");
});

test("decline ends the run with a redirect", () => {
  const r = checkToolUse("decline", { message: "I can only help with questions about Tchaas." }, fresh());
  assert.ok(r.ok && r.final && r.event.type === "decline");
});

test("unknown tools are rejected", () => {
  assert.equal(checkToolUse("send_email", { to: "x" }, fresh()).ok, false);
});

test("every tool is strict and closed", () => {
  for (const t of TOOLS) {
    assert.equal(t.strict, true, t.name);
    assert.equal((t.input_schema as { additionalProperties?: boolean }).additionalProperties, false, t.name);
  }
});

test("system prompt carries the catalog and the profile", () => {
  const s = tailorSystem("# Profile\n## Work experience\n...");
  for (const id of HIGHLIGHTABLE) assert.ok(s.includes(`- ${id}:`), id);
  assert.ok(s.includes("<profile>") && s.includes("<visitor>"));
});
