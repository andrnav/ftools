"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/lib/collage/store";
import { renderCollage } from "@/lib/collage/render";
import { previewAssets } from "@/lib/collage/export";
import { cellRectMm, contentRect, coverLayout, effectiveDpi, itemBorderMm } from "@/lib/collage/geometry";
import type { CollageItem, Rect } from "@/lib/collage/types";
import { assetRegistry } from "@/lib/images/import";
import { clamp } from "@/lib/units";

type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
const CURSORS: Record<Handle, string> = { nw: "nwse-resize", se: "nwse-resize", ne: "nesw-resize", sw: "nesw-resize", n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize" };

type Drag =
  | { type: "move"; startX: number; startY: number; items: { id: string; slot: Rect }[]; started: boolean }
  | { type: "resize"; handle: Handle; startX: number; startY: number; id: string; slot: Rect; started: boolean }
  | { type: "pan"; startX: number; startY: number; id: string; px: number; py: number; started: boolean };

function snapVal(v: number, targets: number[], thr: number): { v: number; hit: number | null } {
  let best: number | null = null;
  let bd = thr;
  for (const t of targets) {
    const d = Math.abs(t - v);
    if (d < bd) {
      bd = d;
      best = t;
    }
  }
  return best === null ? { v, hit: null } : { v: best, hit: best };
}

export default function CanvasStage() {
  const realProject = useStore((s) => s.project)!;
  const previewSlots = useStore((s) => s.previewSlots);
  const project = useMemo(() => {
    if (!previewSlots || previewSlots.length !== realProject.items.length) return realProject;
    return {
      ...realProject,
      items: realProject.items.map((it, i) => ({ ...it, slot: previewSlots[i], crop: { zoom: 1, px: 0.5, py: 0.5, rot: it.crop.rot } })),
    };
  }, [realProject, previewSlots]);
  const selection = useStore((s) => s.selection);
  const ui = useStore((s) => s.ui);
  const assetsVersion = useStore((s) => s.assetsVersion);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState({ w: 900, h: 600 });
  const [guides, setGuides] = useState<{ x: number[]; y: number[] }>({ x: [], y: [] });
  const [hover, setHover] = useState<string | null>(null);
  const [cursor, setCursor] = useState("default");
  const drag = useRef<Drag | null>(null);

  const { widthMm: W, heightMm: H } = project.page;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setBox({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const pad = 48;
  const fit = Math.max(0.05, Math.min((box.w - pad) / W, (box.h - pad) / H));
  const viewScale = fit * ui.zoom;
  const cssW = W * viewScale;
  const cssH = H * viewScale;
  const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  let k = viewScale * dpr;
  if (W * k * H * k > 14e6) k *= Math.sqrt(14e6 / (W * k * H * k));
  const pxW = Math.max(1, Math.round(W * k));
  const pxH = Math.max(1, Math.round(H * k));

  const content = useMemo(() => contentRect(project.page), [project.page]);

  // ---------- pagrindinis piešimas ----------
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    if (c.width !== pxW) c.width = pxW;
    if (c.height !== pxH) c.height = pxH;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, pxW, pxH);
    renderCollage(ctx, project, { pxPerMm: k, useCache: true, bypassAdjustId: ui.compareId }, previewAssets);
  }, [project, pxW, pxH, k, ui.compareId, assetsVersion]);

  // ---------- overlay ----------
  useEffect(() => {
    const c = overlayRef.current;
    if (!c) return;
    if (c.width !== pxW) c.width = pxW;
    if (c.height !== pxH) c.height = pxH;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, pxW, pxH);
    const m = (v: number) => v * k;
    const lw = Math.max(1, dpr);

    if (ui.showGrid) {
      ctx.strokeStyle = "rgba(56,130,246,0.28)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = ui.gridMm; x < W; x += ui.gridMm) {
        ctx.moveTo(Math.round(m(x)) + 0.5, 0);
        ctx.lineTo(Math.round(m(x)) + 0.5, pxH);
      }
      for (let y = ui.gridMm; y < H; y += ui.gridMm) {
        ctx.moveTo(0, Math.round(m(y)) + 0.5);
        ctx.lineTo(pxW, Math.round(m(y)) + 0.5);
      }
      ctx.stroke();
    }
    if (ui.showGuides) {
      ctx.save();
      ctx.setLineDash([6 * dpr, 4 * dpr]);
      ctx.strokeStyle = "rgba(14,165,233,0.85)";
      ctx.lineWidth = lw;
      ctx.strokeRect(m(content.x), m(content.y), m(content.w), m(content.h));
      ctx.strokeStyle = "rgba(14,165,233,0.35)";
      ctx.beginPath();
      ctx.moveTo(m(W / 2), 0);
      ctx.lineTo(m(W / 2), pxH);
      ctx.moveTo(0, m(H / 2));
      ctx.lineTo(pxW, m(H / 2));
      ctx.stroke();
      ctx.restore();
    }

    // mažos raiškos įspėjimai
    for (const it of project.items) {
      if (it.hidden) continue;
      const a = project.assets.find((x) => x.id === it.assetId);
      if (!a) continue;
      const dpiEff = effectiveDpi(a.width, a.height, it, project.page);
      if (dpiEff < project.page.dpi * 0.6) {
        const r = cellRectMm(it.slot, project.page);
        const s = 16 * dpr;
        const x = m(r.x + r.w) - s - 4 * dpr;
        const y = m(r.y) + 4 * dpr;
        ctx.fillStyle = "rgba(220,38,38,0.95)";
        ctx.beginPath();
        ctx.roundRect(x, y, s, s, 3 * dpr);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.font = `bold ${11 * dpr}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("!", x + s / 2, y + s / 2 + dpr * 0.5);
      }
    }

    // užrakinti
    for (const it of project.items) {
      if (!it.locked || it.hidden) continue;
      const r = cellRectMm(it.slot, project.page);
      const s = 16 * dpr;
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.beginPath();
      ctx.roundRect(m(r.x) + 4 * dpr, m(r.y) + 4 * dpr, s, s, 3 * dpr);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = `${10 * dpr}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("🔒", m(r.x) + 4 * dpr + s / 2, m(r.y) + 4 * dpr + s / 2 + dpr * 0.5);
    }

    if (ui.swapMode) {
      ctx.save();
      ctx.setLineDash([5 * dpr, 4 * dpr]);
      ctx.strokeStyle = "#22d3ee";
      ctx.lineWidth = 2 * dpr;
      for (const it of project.items) {
        if (selection.includes(it.id)) continue;
        const r = cellRectMm(it.slot, project.page);
        ctx.strokeRect(m(r.x), m(r.y), m(r.w), m(r.h));
      }
      ctx.restore();
    }

    if (hover && !selection.includes(hover)) {
      const it = project.items.find((i) => i.id === hover);
      if (it) {
        const r = cellRectMm(it.slot, project.page);
        ctx.strokeStyle = "rgba(251,191,36,0.8)";
        ctx.lineWidth = lw;
        ctx.strokeRect(m(r.x), m(r.y), m(r.w), m(r.h));
      }
    }

    // kadravimo režimas: rodome visą nuotrauką ištemptą už langelio ribų
    if (ui.cropMode && selection.length === 1) {
      const it = project.items.find((i) => i.id === selection[0]);
      const a = it && project.assets.find((x) => x.id === it.assetId);
      const rt = it && assetRegistry.get(it.assetId);
      if (it && a && rt) {
        const cell = cellRectMm(it.slot, project.page);
        const bm = itemBorderMm(it, project.page);
        const inner = { x: cell.x + bm, y: cell.y + bm, w: Math.max(1, cell.w - bm * 2), h: Math.max(1, cell.h - bm * 2) };
        const L = coverLayout(a.width, a.height, inner, it.crop);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, pxW, pxH);
        ctx.rect(m(inner.x), m(inner.y), m(inner.w), m(inner.h));
        ctx.clip("evenodd");
        ctx.globalAlpha = 0.4;
        ctx.translate(m(L.dx + L.dw / 2), m(L.dy + L.dh / 2));
        ctx.rotate((it.crop.rot * Math.PI) / 2);
        const w = L.odd ? L.dh : L.dw;
        const h = L.odd ? L.dw : L.dh;
        ctx.drawImage(rt.proxy, -m(w) / 2, -m(h) / 2, m(w), m(h));
        ctx.restore();
        ctx.save();
        ctx.strokeStyle = "#fbbf24";
        ctx.lineWidth = 2 * dpr;
        ctx.setLineDash([8 * dpr, 5 * dpr]);
        ctx.strokeRect(m(inner.x), m(inner.y), m(inner.w), m(inner.h));
        ctx.restore();
      }
    }

    // pažymėjimai
    for (const id of selection) {
      const it = project.items.find((i) => i.id === id);
      if (!it) continue;
      const r = cellRectMm(it.slot, project.page);
      ctx.strokeStyle = it.locked ? "#ef4444" : "#f59e0b";
      ctx.lineWidth = 2 * dpr;
      ctx.setLineDash([]);
      ctx.strokeRect(m(r.x), m(r.y), m(r.w), m(r.h));
      if (selection.length === 1 && !it.locked && !ui.cropMode) {
        const hs = 4 * dpr;
        for (const [, p] of handlePoints(r)) {
          ctx.fillStyle = "#fff";
          ctx.strokeStyle = "#f59e0b";
          ctx.lineWidth = 1.5 * dpr;
          ctx.fillRect(m(p.x) - hs, m(p.y) - hs, hs * 2, hs * 2);
          ctx.strokeRect(m(p.x) - hs, m(p.y) - hs, hs * 2, hs * 2);
        }
      }
    }

    // išmanieji kreipiamieji
    ctx.strokeStyle = "#ec4899";
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (const gx of guides.x) {
      const X = m(content.x + gx * content.w);
      ctx.moveTo(X, 0);
      ctx.lineTo(X, pxH);
    }
    for (const gy of guides.y) {
      const Y = m(content.y + gy * content.h);
      ctx.moveTo(0, Y);
      ctx.lineTo(pxW, Y);
    }
    ctx.stroke();
  }, [project, selection, ui, guides, hover, pxW, pxH, k, dpr, content, W, H, assetsVersion]);

  // ---------- pagalbinės ----------
  const toMm = useCallback(
    (e: { clientX: number; clientY: number }) => {
      const r = canvasRef.current!.getBoundingClientRect();
      return { x: (e.clientX - r.left) / viewScale, y: (e.clientY - r.top) / viewScale };
    },
    [viewScale]
  );

  const hitItem = (mm: { x: number; y: number }): CollageItem | null => {
    const p = useStore.getState().project!;
    for (let i = p.items.length - 1; i >= 0; i--) {
      const it = p.items[i];
      if (it.hidden) continue;
      const r = cellRectMm(it.slot, p.page);
      if (mm.x >= r.x && mm.x <= r.x + r.w && mm.y >= r.y && mm.y <= r.y + r.h) return it;
    }
    return null;
  };

  const hitHandle = (mm: { x: number; y: number }): { item: CollageItem; handle: Handle } | null => {
    const st = useStore.getState();
    if (st.selection.length !== 1 || st.ui.cropMode) return null;
    const it = st.project!.items.find((i) => i.id === st.selection[0]);
    if (!it || it.locked) return null;
    const r = cellRectMm(it.slot, st.project!.page);
    const tol = 9 / viewScale;
    for (const [h, p] of handlePoints(r)) {
      if (Math.abs(mm.x - p.x) <= tol && Math.abs(mm.y - p.y) <= tol) return { item: it, handle: h };
    }
    return null;
  };

  const snapTargets = (exclude: string[]) => {
    const st = useStore.getState();
    const p = st.project!;
    const c = contentRect(p.page);
    const xs = [0, 0.5, 1];
    const ys = [0, 0.5, 1];
    for (const it of p.items) {
      if (exclude.includes(it.id)) continue;
      xs.push(it.slot.x, it.slot.x + it.slot.w);
      ys.push(it.slot.y, it.slot.y + it.slot.h);
    }
    if (st.ui.showGrid) {
      for (let x = st.ui.gridMm; x < p.page.widthMm; x += st.ui.gridMm) {
        const n = (x - c.x) / c.w;
        if (n > 0 && n < 1) xs.push(n);
      }
      for (let y = st.ui.gridMm; y < p.page.heightMm; y += st.ui.gridMm) {
        const n = (y - c.y) / c.h;
        if (n > 0 && n < 1) ys.push(n);
      }
    }
    return { xs, ys, c };
  };

  // ---------- pelė ----------
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const st = useStore.getState();
    const mm = toMm(e);
    (e.target as Element).setPointerCapture(e.pointerId);

    if (st.ui.swapMode && st.selection.length === 1) {
      const target = hitItem(mm);
      if (target && target.id !== st.selection[0]) {
        const a = st.selection[0];
        st.mutate((d) => {
          const A = d.items.find((i) => i.id === a)!;
          const B = d.items.find((i) => i.id === target.id)!;
          const keys = ["assetId", "crop", "adjust", "border"] as const;
          for (const key of keys) {
            const tmp = A[key];
            // @ts-expect-error generic swap
            A[key] = B[key];
            // @ts-expect-error generic swap
            B[key] = tmp;
          }
        });
        st.setUi({ swapMode: false });
        st.notify("Nuotraukos sukeistos vietomis");
      } else {
        st.setUi({ swapMode: false });
      }
      return;
    }

    const hh = hitHandle(mm);
    if (hh) {
      drag.current = { type: "resize", handle: hh.handle, startX: mm.x, startY: mm.y, id: hh.item.id, slot: { ...hh.item.slot }, started: false };
      return;
    }
    const it = hitItem(mm);
    if (!it) {
      if (!e.shiftKey) st.setSelection([]);
      return;
    }
    if (e.shiftKey) {
      st.setSelection(st.selection.includes(it.id) ? st.selection.filter((i) => i !== it.id) : [...st.selection, it.id]);
      return;
    }
    let sel = st.selection;
    if (!sel.includes(it.id)) {
      sel = [it.id];
      st.setSelection(sel);
    }
    if (st.ui.cropMode && sel.length === 1) {
      drag.current = { type: "pan", startX: mm.x, startY: mm.y, id: it.id, px: it.crop.px, py: it.crop.py, started: false };
      return;
    }
    const movable = st.project!.items.filter((i) => sel.includes(i.id) && !i.locked);
    if (movable.length) {
      drag.current = { type: "move", startX: mm.x, startY: mm.y, items: movable.map((i) => ({ id: i.id, slot: { ...i.slot } })), started: false };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const mm = toMm(e);
    const d = drag.current;
    const st = useStore.getState();
    if (!d) {
      const hh = hitHandle(mm);
      if (hh) {
        setCursor(CURSORS[hh.handle]);
        setHover(null);
        return;
      }
      const it = hitItem(mm);
      setHover(it ? it.id : null);
      setCursor(st.ui.swapMode ? "pointer" : it ? (st.ui.cropMode && st.selection.includes(it.id) ? "grab" : it.locked ? "not-allowed" : "move") : "default");
      return;
    }
    const dxMm = mm.x - d.startX;
    const dyMm = mm.y - d.startY;
    if (!d.started) {
      if (Math.hypot(dxMm, dyMm) * viewScale < 3) return;
      d.started = true;
      st.checkpoint();
    }
    const c = contentRect(st.project!.page);
    const thr = 7 / viewScale;
    const doSnap = st.ui.snap && !e.altKey;

    if (d.type === "pan") {
      const it = st.project!.items.find((i) => i.id === d.id);
      const a = it && st.project!.assets.find((x) => x.id === it.assetId);
      if (!it || !a) return;
      const cell = cellRectMm(it.slot, st.project!.page);
      const bm = itemBorderMm(it, st.project!.page);
      const inner = { x: 0, y: 0, w: Math.max(1, cell.w - bm * 2), h: Math.max(1, cell.h - bm * 2) };
      const L = coverLayout(a.width, a.height, inner, { ...it.crop, px: d.px, py: d.py });
      const ex = inner.w - L.dw;
      const ey = inner.h - L.dh;
      st.mutate(
        (p) => {
          const t = p.items.find((i) => i.id === d.id)!;
          if (Math.abs(ex) > 1e-6) t.crop.px = clamp(d.px + dxMm / ex, 0, 1);
          if (Math.abs(ey) > 1e-6) t.crop.py = clamp(d.py + dyMm / ey, 0, 1);
        },
        { noHistory: true }
      );
      return;
    }

    const { xs, ys } = snapTargets(d.type === "move" ? d.items.map((i) => i.id) : [d.id]);
    const gx: number[] = [];
    const gy: number[] = [];

    if (d.type === "move") {
      let b = { x0: 1, y0: 1, x1: 0, y1: 0 };
      for (const i of d.items) {
        b = { x0: Math.min(b.x0, i.slot.x), y0: Math.min(b.y0, i.slot.y), x1: Math.max(b.x1, i.slot.x + i.slot.w), y1: Math.max(b.y1, i.slot.y + i.slot.h) };
      }
      let dx = dxMm / c.w;
      let dy = dyMm / c.h;
      dx = clamp(dx, -b.x0, 1 - b.x1);
      dy = clamp(dy, -b.y0, 1 - b.y1);
      if (doSnap) {
        const tx = thr / c.w;
        const ty = thr / c.h;
        let bestX: { delta: number; line: number } | null = null;
        for (const edge of [b.x0 + dx, (b.x0 + b.x1) / 2 + dx, b.x1 + dx]) {
          const r = snapVal(edge, xs, tx);
          if (r.hit !== null && (!bestX || Math.abs(r.hit - edge) < Math.abs(bestX.delta))) bestX = { delta: r.hit - edge, line: r.hit };
        }
        let bestY: { delta: number; line: number } | null = null;
        for (const edge of [b.y0 + dy, (b.y0 + b.y1) / 2 + dy, b.y1 + dy]) {
          const r = snapVal(edge, ys, ty);
          if (r.hit !== null && (!bestY || Math.abs(r.hit - edge) < Math.abs(bestY.delta))) bestY = { delta: r.hit - edge, line: r.hit };
        }
        if (bestX) {
          dx += bestX.delta;
          gx.push(bestX.line);
        }
        if (bestY) {
          dy += bestY.delta;
          gy.push(bestY.line);
        }
        dx = clamp(dx, -b.x0, 1 - b.x1);
        dy = clamp(dy, -b.y0, 1 - b.y1);
      }
      st.mutate(
        (p) => {
          for (const i of d.items) {
            const t = p.items.find((x) => x.id === i.id)!;
            t.slot.x = i.slot.x + dx;
            t.slot.y = i.slot.y + dy;
          }
        },
        { noHistory: true }
      );
    } else {
      const s0 = d.slot;
      let x0 = s0.x;
      let y0 = s0.y;
      let x1 = s0.x + s0.w;
      let y1 = s0.y + s0.h;
      const dxn = dxMm / c.w;
      const dyn = dyMm / c.h;
      const tx = thr / c.w;
      const ty = thr / c.h;
      if (d.handle.includes("w")) {
        x0 = clamp(x0 + dxn, 0, x1 - 10 / c.w);
        if (doSnap) {
          const r = snapVal(x0, xs, tx);
          if (r.hit !== null) {
            x0 = r.v;
            gx.push(r.hit);
          }
        }
      }
      if (d.handle.includes("e")) {
        x1 = clamp(x1 + dxn, x0 + 10 / c.w, 1);
        if (doSnap) {
          const r = snapVal(x1, xs, tx);
          if (r.hit !== null) {
            x1 = r.v;
            gx.push(r.hit);
          }
        }
      }
      if (d.handle.includes("n")) {
        y0 = clamp(y0 + dyn, 0, y1 - 10 / c.h);
        if (doSnap) {
          const r = snapVal(y0, ys, ty);
          if (r.hit !== null) {
            y0 = r.v;
            gy.push(r.hit);
          }
        }
      }
      if (d.handle.includes("s")) {
        y1 = clamp(y1 + dyn, y0 + 10 / c.h, 1);
        if (doSnap) {
          const r = snapVal(y1, ys, ty);
          if (r.hit !== null) {
            y1 = r.v;
            gy.push(r.hit);
          }
        }
      }
      st.mutate(
        (p) => {
          const t = p.items.find((x) => x.id === d.id)!;
          t.slot = { x: x0, y: y0, w: Math.max(0.005, x1 - x0), h: Math.max(0.005, y1 - y0) };
        },
        { noHistory: true }
      );
    }
    setGuides({ x: gx, y: gy });
  };

  const onPointerUp = () => {
    drag.current = null;
    setGuides({ x: [], y: [] });
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const st = useStore.getState();
    const it = hitItem(toMm(e));
    if (!it) return;
    st.setSelection([it.id]);
    st.setUi({ cropMode: !st.ui.cropMode || st.selection[0] !== it.id, rightTab: "photo" });
  };

  // ratukas: Ctrl = zoom, kadravimo režime – nuotraukos mastelis
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const st = useStore.getState();
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        st.setUi({ zoom: clamp(st.ui.zoom * Math.exp(-e.deltaY * 0.002), 0.2, 5) });
        return;
      }
      if (st.ui.cropMode && st.selection.length === 1) {
        e.preventDefault();
        const id = st.selection[0];
        st.mutate(
          (p) => {
            const t = p.items.find((i) => i.id === id);
            if (t) t.crop.zoom = clamp(t.crop.zoom * Math.exp(-e.deltaY * 0.0015), 1, 10);
          },
          { key: "crop-zoom-" + id }
        );
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // nuotraukų nuvilkimas iš bibliotekos ant koliažo
  const onDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes("application/x-asset")) e.preventDefault();
  };
  const onDrop = (e: React.DragEvent) => {
    const assetId = e.dataTransfer.getData("application/x-asset");
    if (!assetId) return;
    e.preventDefault();
    e.stopPropagation();
    const st = useStore.getState();
    const it = hitItem(toMm(e));
    if (it) {
      st.mutate((p) => {
        const t = p.items.find((i) => i.id === it.id)!;
        t.assetId = assetId;
        t.crop = { zoom: 1, px: 0.5, py: 0.5, rot: 0 };
      });
      st.setSelection([it.id]);
    } else {
      st.addItem(assetId);
    }
  };

  return (
    <div ref={wrapRef} className="relative flex min-h-0 flex-1 overflow-auto bg-neutral-950" style={{ backgroundImage: "radial-gradient(#1c1c1f 1px, transparent 1px)", backgroundSize: "18px 18px" }}>
      <div style={{ width: cssW + pad, height: cssH + pad, padding: pad / 2 }} className="m-auto shrink-0">
        <div className="relative shadow-2xl shadow-black/70" style={{ width: cssW, height: cssH }} onDragOver={onDragOver} onDrop={onDrop}>
          <div className="absolute inset-0 checker" />
          <canvas ref={canvasRef} className="absolute inset-0" style={{ width: cssW, height: cssH }} />
          <canvas
            ref={overlayRef}
            className="absolute inset-0 touch-none"
            style={{ width: cssW, height: cssH, cursor }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={() => !drag.current && setHover(null)}
            onDoubleClick={onDoubleClick}
          />
        </div>
      </div>
    </div>
  );
}

function handlePoints(r: Rect): [Handle, { x: number; y: number }][] {
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  return [
    ["nw", { x: r.x, y: r.y }],
    ["n", { x: cx, y: r.y }],
    ["ne", { x: r.x + r.w, y: r.y }],
    ["e", { x: r.x + r.w, y: cy }],
    ["se", { x: r.x + r.w, y: r.y + r.h }],
    ["s", { x: cx, y: r.y + r.h }],
    ["sw", { x: r.x, y: r.y + r.h }],
    ["w", { x: r.x, y: cy }],
  ];
}
