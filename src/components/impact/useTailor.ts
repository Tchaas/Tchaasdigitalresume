import { useEffect, useRef, useState } from "react";
import type { SetURLSearchParams } from "react-router-dom";
import { METRICS } from "../../data/impact";
import { ROLES } from "../../data/experience";
import { FRAMEWORK_LAYERS } from "../../data/framework";
import { getPersona, matchPersona, type LayerId, type Persona, type PersonaId } from "../../data/personas";
import { TAILOR_ENDPOINT } from "../AskAI";

/**
 * State for "Tailor this view". Three sources feed one view:
 *  - presets replay locally on a timer (no AI call),
 *  - free text goes to the live agent (worker POST /tailor, streamed events),
 *  - a shared link restores the highlights (?view=<preset> or ?hl=…&layer=…).
 * The finished view is written to the URL so it can be shared and so the
 * back button works. The live brief is never put in the URL: a link could
 * otherwise put any words on the page.
 */

export const TRACE_TOOLS = ["read_profile", "highlight_metrics", "focus_framework_layer", "compose_brief"] as const;
export type TraceTool = (typeof TRACE_TOOLS)[number];
export type StepStatus = "done" | "active" | "pending";
export type TraceRow = { tool: TraceTool; note: string; status: StepStatus };

export type TailorView = {
  presetId: PersonaId | null;
  metricIds: string[];
  layer: LayerId | null;
  brief: { label: string; text: string } | null;
  notes: Partial<Record<TraceTool, string>>;
  done: TraceTool[];
  running: boolean;
  /** the URL query that represents this view once finished */
  urlKey: string;
};

const HIGHLIGHTABLE = new Set(METRICS.filter((m) => m.featured).map((m) => m.id));
const LAYERS = new Set<string>(FRAMEWORK_LAYERS.map((l) => l.id));
const STEP_MS = 600;

const profileNote = `${ROLES.length} roles, ${METRICS.length} metrics`;
const layerNote = (id: LayerId) => `${id} · ${FRAMEWORK_LAYERS.find((l) => l.id === id)?.name ?? ""}`;
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const keyFor = (presetId: PersonaId | null, ids: string[], layer: LayerId | null) =>
  presetId ? `view=${presetId}` : `hl=${ids.join(",")}${layer ? `&layer=${layer}` : ""}`;

function presetView(p: Persona, done: TraceTool[] = [...TRACE_TOOLS], running = false): TailorView {
  return {
    presetId: p.id,
    metricIds: p.metricIds,
    layer: p.layer,
    brief: { label: p.chip, text: p.brief },
    notes: {
      read_profile: profileNote,
      highlight_metrics: `${p.metricIds.length} metrics · ${p.chip}`,
      focus_framework_layer: layerNote(p.layer),
      compose_brief: `${words(p.brief)}-word brief`,
    },
    done,
    running,
    urlKey: keyFor(p.id, [], null),
  };
}

/** Rebuild a finished view from the URL, or null. */
function viewFromUrl(params: URLSearchParams): TailorView | null {
  if (params.get("role")) return null;
  const preset = getPersona(params.get("view"));
  if (preset) return presetView(preset);
  const ids = (params.get("hl") ?? "").split(",").filter((id) => HIGHLIGHTABLE.has(id)).slice(0, 6);
  if (ids.length < 2) return null;
  const layer = LAYERS.has(params.get("layer") ?? "") ? (params.get("layer") as LayerId) : null;
  return {
    presetId: null,
    metricIds: ids,
    layer,
    brief: {
      label: "Shared view",
      text: "These highlights were picked by the agent for someone else. Describe yourself above to tailor the page for you.",
    },
    notes: {
      read_profile: profileNote,
      highlight_metrics: `${ids.length} metrics`,
      ...(layer ? { focus_framework_layer: layerNote(layer) } : {}),
    },
    done: layer ? ["read_profile", "highlight_metrics", "focus_framework_layer"] : ["read_profile", "highlight_metrics"],
    running: false,
    urlKey: keyFor(null, ids, layer),
  };
}

const urlKeyOf = (params: URLSearchParams) => {
  if (params.get("view")) return `view=${params.get("view")}`;
  if (params.get("hl")) return `hl=${params.get("hl")}${params.get("layer") ? `&layer=${params.get("layer")}` : ""}`;
  return "";
};

/** Read Server-Sent Events from a fetch response body. */
export async function* readEvents(res: Response): AsyncGenerator<Record<string, unknown>> {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let cut;
    while ((cut = buf.indexOf("\n\n")) >= 0) {
      const chunk = buf.slice(0, cut);
      buf = buf.slice(cut + 2);
      const data = chunk
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trim())
        .join("");
      if (data) {
        try {
          yield JSON.parse(data);
        } catch {
          /* ignore a malformed event */
        }
      }
    }
  }
}

export function useTailor({
  params,
  setParams,
  reduceMotion,
  onStart,
}: {
  params: URLSearchParams;
  setParams: SetURLSearchParams;
  reduceMotion: boolean;
  /** called when a run starts (close open panels, etc.) */
  onStart?: () => void;
}) {
  const [local, setLocal] = useState<TailorView | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const timers = useRef<number[]>([]);
  const abort = useRef<AbortController | null>(null);

  const stopAll = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    abort.current?.abort();
    abort.current = null;
  };
  useEffect(() => stopAll, []);

  // A run in progress, or a finished run whose URL still matches, wins;
  // otherwise the URL decides (shared links, back/forward).
  const view = local && (local.running || local.urlKey === urlKeyOf(params)) ? local : viewFromUrl(params);

  const finish = (v: TailorView) => {
    const done = { ...v, running: false, done: [...TRACE_TOOLS].filter((t) => t in v.notes) };
    setLocal(done);
    const next: Record<string, string> = {};
    for (const part of done.urlKey.split("&")) {
      const [k, val] = part.split("=");
      if (k && val) next[k] = val;
    }
    setParams(next, { replace: true });
  };

  const pick = (p: Persona) => {
    stopAll();
    setNotice(null);
    onStart?.();
    if (reduceMotion) return finish(presetView(p));
    setParams({}, { replace: true });
    setLocal(presetView(p, [], true));
    TRACE_TOOLS.forEach((_, i) => {
      timers.current.push(
        window.setTimeout(() => {
          const done = TRACE_TOOLS.slice(0, i + 1) as TraceTool[];
          if (i < TRACE_TOOLS.length - 1) setLocal(presetView(p, done, true));
          else finish(presetView(p));
        }, (i + 1) * STEP_MS),
      );
    });
  };

  /** Closest preset by keywords; used offline and as the fallback. */
  const fallback = (text: string, why: string | null) => {
    const p = matchPersona(text);
    if (p) {
      pick(p);
      if (why) setNotice(`${why} Here's the closest preset instead.`);
    } else {
      setLocal(null);
      setNotice(
        why
          ? `${why} Pick the nearest option below.`
          : "No close match yet. Pick the nearest option below, or mention architecture, AI, product, or logistics.",
      );
    }
  };

  const describe = async (text: string) => {
    const t = text.trim();
    if (!t) return setNotice("Describe your role, or pick an option below.");
    if (!TAILOR_ENDPOINT) return fallback(t, null);

    stopAll();
    setNotice(null);
    onStart?.();
    setParams({}, { replace: true });
    let v: TailorView = {
      presetId: null,
      metricIds: [],
      layer: null,
      brief: null,
      notes: { read_profile: profileNote },
      done: ["read_profile"],
      running: true,
      urlKey: "",
    };
    setLocal(v);

    const ctrl = new AbortController();
    abort.current = ctrl;
    const timeout = window.setTimeout(() => ctrl.abort(), 25000);
    let declined = false;
    try {
      const res = await fetch(TAILOR_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: t.slice(0, 500) }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) throw new Error(res.status === 429 ? "busy" : `HTTP ${res.status}`);

      let finished = false;
      for await (const e of readEvents(res)) {
        if (ctrl.signal.aborted) return;
        if (e.type === "highlight" && Array.isArray(e.metricIds)) {
          const ids = (e.metricIds as unknown[]).filter((x): x is string => typeof x === "string" && HIGHLIGHTABLE.has(x));
          if (ids.length < 2) continue;
          v = {
            ...v,
            metricIds: ids,
            notes: { ...v.notes, highlight_metrics: `${ids.length} metrics${e.reason ? ` · ${String(e.reason)}` : ""}` },
            done: [...v.done, "highlight_metrics"],
          };
        } else if (e.type === "layer" && LAYERS.has(String(e.layerId))) {
          const layer = e.layerId as LayerId;
          v = { ...v, layer, notes: { ...v.notes, focus_framework_layer: layerNote(layer) }, done: [...v.done, "focus_framework_layer"] };
        } else if (e.type === "brief" && typeof e.text === "string" && typeof e.audience === "string") {
          v = {
            ...v,
            brief: { label: e.audience, text: e.text },
            notes: { ...v.notes, compose_brief: `${words(e.text)}-word brief` },
            done: [...v.done, "compose_brief"],
          };
        } else if (e.type === "decline") {
          declined = true;
          setLocal(null);
          setNotice(typeof e.message === "string" ? e.message : "Try describing the role you're hiring for.");
          return;
        } else if (e.type === "done") {
          finished = true;
        } else if (e.type === "error") {
          throw new Error(String(e.message ?? "agent error"));
        }
        setLocal({ ...v });
      }
      if (!finished || v.metricIds.length < 2) throw new Error("incomplete");
      finish({ ...v, urlKey: keyFor(null, v.metricIds, v.layer) });
    } catch (err) {
      if (ctrl.signal.aborted && abort.current !== ctrl) return; // replaced by a newer run
      if (declined) return;
      const busy = err instanceof Error && err.message === "busy";
      fallback(t, busy ? "The live agent is busy right now." : "The live agent isn't available right now.");
    } finally {
      window.clearTimeout(timeout);
      if (abort.current === ctrl) abort.current = null;
    }
  };

  const reset = () => {
    stopAll();
    setLocal(null);
    setNotice(null);
    setParams({}, { replace: true });
  };

  /** A role filter was chosen: drop any tailoring. */
  const clear = () => {
    stopAll();
    setLocal(null);
    setNotice(null);
  };

  const phase: "idle" | "running" | "done" = !view ? "idle" : view.running ? "running" : "done";
  const firstPending = view ? TRACE_TOOLS.find((t) => !view.done.includes(t)) : undefined;
  const steps: TraceRow[] = TRACE_TOOLS.map((tool) => ({
    tool,
    note: view?.notes[tool] ?? "",
    status: !view
      ? "pending"
      : view.done.includes(tool)
        ? "done"
        : view.running && tool === firstPending
          ? "active"
          : "pending",
  }));

  const highlighted = view && view.done.includes("highlight_metrics") ? new Set(view.metricIds) : null;
  const focusLayer = view && view.done.includes("focus_framework_layer") ? view.layer : null;

  return { view, phase, steps, notice, highlighted, focusLayer, pick, describe, reset, clear };
}
