"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { BrushTool, MaskDoc } from "./maskDoc";

export type Tool = BrushTool | "pan";

interface Props {
  doc: MaskDoc;
  tool: Tool;
  size: number; // vaizdo px
  hardness: number; // 0..1
  rev: number; // pakeitimų skaitiklis (perpiešimui)
  onStrokeEnd: () => void;
}

export default function MaskCanvas({ doc, tool, size, hardness, rev, onStrokeEnd }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const view = useRef({ z: 1, tx: 0, ty: 0 });
  const [, force] = useState(0);
  const stroking = useRef<{ last: { x: number; y: number } | null } | null>(null);
  const panning = useRef<{ sx: number; sy: number; tx: number; ty: number } | null>(null);
  const space = useRef(false);
  const raf = useRef(0);
  const checker = useRef<CanvasPattern | null>(null);

  const draw = useCallback(() => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const c = canvas.current;
      const w = wrap.current;
      if (!c || !w) return;
      const dpr = window.devicePixelRatio || 1;
      const cw = w.clientWidth;
      const ch = w.clientHeight;
      if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(ch * dpr)) {
        c.width = Math.round(cw * dpr);
        c.height = Math.round(ch * dpr);
      }
      const ctx = c.getContext("2d")!;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#1b1b1e";
      ctx.fillRect(0, 0, c.width, c.height);
      const { z, tx, ty } = view.current;
      if (doc.mode === "result") {
        if (!checker.current) {
          const p = document.createElement("canvas");
          p.width = p.height = 24;
          const pc = p.getContext("2d")!;
          pc.fillStyle = "#d7d9dd";
          pc.fillRect(0, 0, 24, 24);
          pc.fillStyle = "#f2f3f5";
          pc.fillRect(0, 0, 12, 12);
          pc.fillRect(12, 12, 12, 12);
          checker.current = ctx.createPattern(p, "repeat");
        }
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, dpr * tx, dpr * ty);
        ctx.beginPath();
        ctx.rect(0, 0, doc.w * z, doc.h * z);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.beginPath();
        ctx.rect(tx, ty, doc.w * z, doc.h * z);
        ctx.fillStyle = checker.current!;
        ctx.fill();
        ctx.restore();
      }
      ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * tx, dpr * ty);
      ctx.imageSmoothingEnabled = z < 2;
      ctx.drawImage(doc.viewCanvas, 0, 0);
    });
  }, [doc]);

  const fit = useCallback(() => {
    const w = wrap.current;
    if (!w) return;
    const z = Math.min((w.clientWidth - 40) / doc.w, (w.clientHeight - 40) / doc.h);
    view.current = { z, tx: (w.clientWidth - doc.w * z) / 2, ty: (w.clientHeight - doc.h * z) / 2 };
    force((n) => n + 1);
    draw();
  }, [doc, draw]);

  useEffect(() => {
    fit();
    const w = wrap.current;
    if (!w) return;
    const ro = new ResizeObserver(() => draw());
    ro.observe(w);
    return () => ro.disconnect();
  }, [doc, fit, draw]);

  useEffect(() => {
    draw();
  }, [rev, draw]);

  const zoomAt = useCallback(
    (sx: number, sy: number, factor: number) => {
      const v = view.current;
      const nz = Math.min(32, Math.max(0.03, v.z * factor));
      view.current = { z: nz, tx: sx - ((sx - v.tx) * nz) / v.z, ty: sy - ((sy - v.ty) * nz) / v.z };
      force((n) => n + 1);
      draw();
    },
    [draw]
  );

  useEffect(() => {
    const w = wrap.current;
    if (!w) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = w.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0018));
    };
    w.addEventListener("wheel", onWheel, { passive: false });
    const kd = (e: KeyboardEvent) => {
      if (e.code === "Space" && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
        space.current = true;
        e.preventDefault();
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (e.code === "Space") space.current = false;
    };
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    return () => {
      w.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
    };
  }, [zoomAt]);

  const toImg = (e: React.PointerEvent) => {
    const r = wrap.current!.getBoundingClientRect();
    const v = view.current;
    return { x: (e.clientX - r.left - v.tx) / v.z, y: (e.clientY - r.top - v.ty) / v.z, sx: e.clientX - r.left, sy: e.clientY - r.top };
  };

  const moveCursor = (sx: number, sy: number) => {
    const c = cursor.current;
    if (!c) return;
    const d = size * view.current.z;
    c.style.width = c.style.height = `${d}px`;
    c.style.transform = `translate(${sx - d / 2}px, ${sy - d / 2}px)`;
    c.style.display = tool === "pan" ? "none" : "block";
  };

  const onDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    const p = toImg(e);
    if (tool === "pan" || space.current || e.button === 1 || e.button === 2) {
      panning.current = { sx: p.sx, sy: p.sy, tx: view.current.tx, ty: view.current.ty };
      return;
    }
    if (e.button !== 0) return;
    doc.snapshot();
    stroking.current = { last: null };
    doc.stroke(null, p, size / 2, hardness, tool);
    stroking.current.last = { x: p.x, y: p.y };
    draw();
  };
  const onMove = (e: React.PointerEvent) => {
    const p = toImg(e);
    moveCursor(p.sx, p.sy);
    if (panning.current) {
      const pn = panning.current;
      view.current = { ...view.current, tx: pn.tx + (p.sx - pn.sx), ty: pn.ty + (p.sy - pn.sy) };
      draw();
      return;
    }
    if (stroking.current && tool !== "pan") {
      doc.stroke(stroking.current.last, p, size / 2, hardness, tool);
      stroking.current.last = { x: p.x, y: p.y };
      draw();
    }
  };
  const onUp = () => {
    panning.current = null;
    if (stroking.current) {
      stroking.current = null;
      onStrokeEnd();
    }
  };

  const z = view.current.z;
  const btn = "grid h-7 w-7 place-items-center rounded bg-neutral-800/90 text-sm text-neutral-100 hover:bg-neutral-700";
  return (
    <div ref={wrap} className="relative h-full w-full overflow-hidden bg-neutral-950" onContextMenu={(e) => e.preventDefault()}>
      <canvas
        ref={canvas}
        className="absolute inset-0 h-full w-full touch-none"
        style={{ cursor: tool === "pan" ? "grab" : "none" }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={() => cursor.current && (cursor.current.style.display = "none")}
        onPointerEnter={(e) => {
          const p = toImg(e);
          moveCursor(p.sx, p.sy);
        }}
      />
      <div
        ref={cursor}
        className="pointer-events-none absolute left-0 top-0 hidden rounded-full border"
        style={{ borderColor: tool === "keep" ? "#34d399" : tool === "remove" ? "#f87171" : "#fbbf24", boxShadow: "0 0 0 1px rgba(0,0,0,.6)" }}
      />
      <div className="absolute bottom-3 left-3 flex items-center gap-1">
        <button className={btn} onClick={() => zoomAt(wrap.current!.clientWidth / 2, wrap.current!.clientHeight / 2, 1.25)} title="Priartinti">
          +
        </button>
        <button className={btn} onClick={() => zoomAt(wrap.current!.clientWidth / 2, wrap.current!.clientHeight / 2, 0.8)} title="Nutolinti">
          −
        </button>
        <button className="h-7 rounded bg-neutral-800/90 px-2 text-xs text-neutral-100 hover:bg-neutral-700" onClick={fit}>
          Sutalpinti
        </button>
        <button
          className="h-7 rounded bg-neutral-800/90 px-2 text-xs text-neutral-100 hover:bg-neutral-700"
          onClick={() => zoomAt(wrap.current!.clientWidth / 2, wrap.current!.clientHeight / 2, 1 / view.current.z)}
        >
          100%
        </button>
        <span className="rounded bg-neutral-800/90 px-2 py-1 text-xs tabular-nums text-neutral-300">{Math.round(z * 100)}%</span>
      </div>
      <div className="pointer-events-none absolute right-3 top-3 rounded bg-neutral-900/80 px-2 py-1 text-[11px] text-neutral-400">Ratukas – mastelis · tarpas / dešinys mygtukas + tempimas – perstūmimas</div>
    </div>
  );
}
