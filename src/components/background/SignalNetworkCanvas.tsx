/**
 * Signal network: nodes stand in for skills and roles, and pulses travel edge
 * to edge (about 1 in 8 turns brass for "value realized"). The 3D version of
 * the site's signal motif.
 *
 * Loaded lazily by SignalBackground.tsx so three.js never blocks first paint.
 * It yields to the page: draws at most 30 frames a second, pauses while the
 * visitor is scrolling (resuming 200 ms after they stop), pauses when off
 * screen or in a hidden tab, caps pixel ratio at 1.5, and draws a single
 * still frame for reduced-motion visitors.
 */
import { useEffect, useRef } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Fog,
  Group,
  LineBasicMaterial,
  LineSegments,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";

const INK = 0x08090c;
const SIGNAL = new Color(0x5b6cff);
const SIGNAL_400 = new Color(0x8a96ff);
const PALE = new Color(0xc2c8ff);
const BRASS = new Color(0xe4b65c);

function dotTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.35, "rgba(255,255,255,.55)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

// Small seeded RNG so the network looks the same on every visit.
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

export default function SignalNetworkCanvas({
  still = false,
  intensity = 0.7,
  onReady,
}: {
  /** reduced motion: draw one frame, no loop */
  still?: boolean;
  /** 0.2–1: line, node and pulse brightness */
  intensity?: number;
  onReady?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power" });
    } catch {
      return; // no WebGL: the section's CSS background shows instead
    }
    renderer.setClearColor(INK, 1);

    const rand = rng(20150601);
    const small = host.clientWidth < 700;
    const scene = new Scene();
    scene.fog = new Fog(INK, 70, 150);
    const camera = new PerspectiveCamera(55, 1, 0.1, 400);
    const grp = new Group();
    scene.add(grp);
    const tex = dotTexture();

    // nodes
    const N = small ? 90 : 160;
    const P: Vector3[] = [];
    for (let i = 0; i < N; i++) P.push(new Vector3((rand() - 0.5) * 140, (rand() - 0.5) * 72, (rand() - 0.5) * 68));
    const nodeGeo = new BufferGeometry().setFromPoints(P);
    const nodeMat = new PointsMaterial({ size: 1.7, map: tex, color: SIGNAL_400, transparent: true, depthWrite: false });
    grp.add(new Points(nodeGeo, nodeMat));

    // edges: each node to up to 3 near neighbours
    const adj: number[][] = P.map(() => []);
    const edges: number[] = [];
    P.forEach((p, i) => {
      P.map((q, j) => [j, p.distanceTo(q)] as const)
        .filter(([j, d]) => j !== i && d < 22)
        .sort((a, b) => a[1] - b[1])
        .slice(0, 3)
        .forEach(([j]) => {
          if (!adj[i].includes(j)) {
            adj[i].push(j);
            adj[j].push(i);
            edges.push(i, j);
          }
        });
    });
    const lp = new Float32Array(edges.length * 3);
    edges.forEach((ix, k) => P[ix].toArray(lp, k * 3));
    const lineGeo = new BufferGeometry();
    lineGeo.setAttribute("position", new BufferAttribute(lp, 3));
    const lineMat = new LineBasicMaterial({ color: SIGNAL, transparent: true, depthWrite: false });
    grp.add(new LineSegments(lineGeo, lineMat));

    // pulses travel along edges and hop to a neighbour at each node
    const M = small ? 18 : 34;
    type Pulse = { a: number; b: number; t: number; v: number; brass: boolean };
    const pick = (from?: number): Pulse => {
      const a = from ?? Math.floor(rand() * N);
      const nb = adj[a];
      const b = nb.length ? nb[Math.floor(rand() * nb.length)] : a;
      return { a, b, t: 0, v: 0.35 + rand() * 0.35, brass: rand() < 0.125 };
    };
    const pulses: Pulse[] = Array.from({ length: M }, () => ({ ...pick(), t: rand() }));
    const pp = new Float32Array(M * 3);
    const pc = new Float32Array(M * 3);
    const pGeo = new BufferGeometry();
    pGeo.setAttribute("position", new BufferAttribute(pp, 3));
    pGeo.setAttribute("color", new BufferAttribute(pc, 3));
    const pMat = new PointsMaterial({
      size: 4.2,
      map: tex,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    grp.add(new Points(pGeo, pMat));

    lineMat.opacity = 0.08 + 0.22 * intensity;
    nodeMat.opacity = 0.4 + 0.5 * intensity;
    pMat.opacity = 0.5 + 0.5 * intensity;

    // sizing follows the host section, not the window
    const resize = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.position.z = w < 700 ? 120 : 92;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(() => {
      resize();
      if (still) draw(0);
    });
    ro.observe(host);
    resize();

    let mx = 0, my = 0, tx = 0, ty = 0, t = 0;
    const onPointer = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width) * 2 - 1;
      ty = ((e.clientY - r.top) / r.height) * 2 - 1;
    };
    window.addEventListener("pointermove", onPointer, { passive: true });

    const tmp = new Vector3();
    const draw = (dt: number) => {
      t += dt;
      mx += (tx - mx) * Math.min(1, dt * 2);
      my += (ty - my) * Math.min(1, dt * 2);
      grp.rotation.y += dt * 0.035;
      grp.rotation.x = Math.sin(t * 0.07) * 0.08;
      pulses.forEach((p, i) => {
        p.t += dt * p.v * (12 / Math.max(P[p.a].distanceTo(P[p.b]), 4));
        if (p.t >= 1) Object.assign(p, pick(p.b));
        tmp.lerpVectors(P[p.a], P[p.b], p.t).toArray(pp, i * 3);
        (p.brass ? BRASS : PALE).toArray(pc, i * 3);
      });
      pGeo.attributes.position.needsUpdate = true;
      pGeo.attributes.color.needsUpdate = true;
      camera.position.x = mx * 6;
      camera.position.y = -my * 4;
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
    };

    // Run only while on screen, the tab is visible and the visitor isn't
    // scrolling; at most ~30 fps. Scrolling always wins over the background.
    const FRAME_MS = 1000 / 30;
    let raf = 0;
    let last = 0;
    let visible = true;
    let scrolling = false;
    let scrollTimer = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (last && now - last < FRAME_MS - 2) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      draw(dt);
    };
    const start = () => {
      if (still || raf || !visible || document.hidden || scrolling) return;
      last = 0;
      raf = requestAnimationFrame(loop);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
      else stop();
    });
    io.observe(host);
    const onVis = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVis);
    const onScroll = () => {
      if (!scrolling) {
        scrolling = true;
        stop();
      }
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        scrolling = false;
        start();
      }, 200);
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    draw(0);
    onReady?.();
    start();

    return () => {
      stop();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(scrollTimer);
      window.removeEventListener("pointermove", onPointer);
      [nodeGeo, nodeMat, lineGeo, lineMat, pGeo, pMat, tex].forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [still, intensity, onReady]);

  return <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 block h-full w-full" />;
}
