"use client";
import { useStore } from "@/lib/collage/store";
import { Button } from "@/components/ui";
import { clamp } from "@/lib/units";

type AlignKind = "left" | "hcenter" | "right" | "top" | "vmiddle" | "bottom" | "disth" | "distv";

function align(kind: AlignKind) {
  const st = useStore.getState();
  const ids = st.selection;
  if (!ids.length) return;
  st.mutate((p) => {
    const items = p.items.filter((i) => ids.includes(i.id) && !i.locked);
    if (!items.length) return;
    const multi = items.length > 1;
    const B = multi
      ? {
          x0: Math.min(...items.map((i) => i.slot.x)),
          y0: Math.min(...items.map((i) => i.slot.y)),
          x1: Math.max(...items.map((i) => i.slot.x + i.slot.w)),
          y1: Math.max(...items.map((i) => i.slot.y + i.slot.h)),
        }
      : { x0: 0, y0: 0, x1: 1, y1: 1 };
    if (kind === "disth" || kind === "distv") {
      if (items.length < 3) return;
      const h = kind === "disth";
      const sorted = [...items].sort((a, b) => (h ? a.slot.x - b.slot.x : a.slot.y - b.slot.y));
      const total = h ? B.x1 - B.x0 : B.y1 - B.y0;
      const sizes = sorted.reduce((s, i) => s + (h ? i.slot.w : i.slot.h), 0);
      const gap = (total - sizes) / (sorted.length - 1);
      let pos = h ? B.x0 : B.y0;
      for (const it of sorted) {
        if (h) {
          it.slot.x = pos;
          pos += it.slot.w + gap;
        } else {
          it.slot.y = pos;
          pos += it.slot.h + gap;
        }
      }
      return;
    }
    for (const it of items) {
      const s = it.slot;
      if (kind === "left") s.x = B.x0;
      if (kind === "right") s.x = B.x1 - s.w;
      if (kind === "hcenter") s.x = (B.x0 + B.x1) / 2 - s.w / 2;
      if (kind === "top") s.y = B.y0;
      if (kind === "bottom") s.y = B.y1 - s.h;
      if (kind === "vmiddle") s.y = (B.y0 + B.y1) / 2 - s.h / 2;
      s.x = clamp(s.x, 0, 1 - s.w);
      s.y = clamp(s.y, 0, 1 - s.h);
    }
  });
}

const ALIGN: { k: AlignKind; t: string; g: string }[] = [
  { k: "left", t: "Lygiuoti kairėje", g: "⇤" },
  { k: "hcenter", t: "Centruoti horizontaliai", g: "↔" },
  { k: "right", t: "Lygiuoti dešinėje", g: "⇥" },
  { k: "top", t: "Lygiuoti viršuje", g: "⤒" },
  { k: "vmiddle", t: "Centruoti vertikaliai", g: "↕" },
  { k: "bottom", t: "Lygiuoti apačioje", g: "⤓" },
  { k: "disth", t: "Paskirstyti horizontaliai (3+)", g: "⋯" },
  { k: "distv", t: "Paskirstyti vertikaliai (3+)", g: "⋮" },
];

export default function TopBar() {
  const project = useStore((s) => s.project)!;
  const ui = useStore((s) => s.ui);
  const setUi = useStore((s) => s.setUi);
  const past = useStore((s) => s.past.length);
  const future = useStore((s) => s.future.length);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const mutate = useStore((s) => s.mutate);
  const closeProject = useStore((s) => s.closeProject);
  const saveNow = useStore((s) => s.saveNow);
  const saveState = useStore((s) => s.saveState);
  const selCount = useStore((s) => s.selection.length);

  return (
    <div className="flex h-11 shrink-0 items-center gap-2 border-b border-neutral-800 bg-neutral-900 px-3">
      <Button variant="ghost" onClick={() => closeProject()} title="Grįžti į projektų sąrašą">
        ← Projektai
      </Button>
      <input
        value={project.name}
        onChange={(e) => mutate((p) => void (p.name = e.target.value), { noHistory: true })}
        className="w-44 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-medium text-neutral-100 outline-none hover:border-neutral-700 focus:border-amber-500"
      />
      <div className="mx-1 h-5 w-px bg-neutral-700" />
      <Button variant="ghost" onClick={undo} disabled={!past} title="Atšaukti (Ctrl+Z)">
        ↶ Atšaukti
      </Button>
      <Button variant="ghost" onClick={redo} disabled={!future} title="Grąžinti (Ctrl+Shift+Z)">
        ↷ Grąžinti
      </Button>
      <div className="mx-1 h-5 w-px bg-neutral-700" />
      <Button variant="ghost" onClick={() => setUi({ zoom: clamp(ui.zoom / 1.25, 0.2, 5) })} title="Nutolinti">
        −
      </Button>
      <span className="w-12 text-center text-xs tabular-nums text-neutral-300">{Math.round(ui.zoom * 100)}%</span>
      <Button variant="ghost" onClick={() => setUi({ zoom: clamp(ui.zoom * 1.25, 0.2, 5) })} title="Priartinti">
        +
      </Button>
      <Button variant="subtle" onClick={() => setUi({ zoom: 1 })} title="Sutalpinti ekrane">
        Sutalpinti
      </Button>
      <div className="mx-1 h-5 w-px bg-neutral-700" />
      <Button variant={ui.showGrid ? "active" : "ghost"} onClick={() => setUi({ showGrid: !ui.showGrid })} title="Tinklelis">
        ▦ Tinklelis
      </Button>
      <Button variant={ui.snap ? "active" : "ghost"} onClick={() => setUi({ snap: !ui.snap })} title="Pritraukimas prie kraštų ir centrų">
        ⌖ Pritraukti
      </Button>
      <Button variant={ui.showGuides ? "active" : "ghost"} onClick={() => setUi({ showGuides: !ui.showGuides })} title="Paraščių ir centro kreipiamosios">
        ┼ Kreipiamosios
      </Button>
      <div className="mx-1 h-5 w-px bg-neutral-700" />
      <div className="flex gap-0.5">
        {ALIGN.map((a) => (
          <Button key={a.k} variant="ghost" size="sm" disabled={selCount === 0} onClick={() => align(a.k)} title={a.t} className="w-7 !px-0 text-sm">
            {a.g}
          </Button>
        ))}
      </div>
      <div className="ml-auto flex items-center gap-2">
        <span className="text-[11px] text-neutral-500">{saveState === "saving" ? "Saugoma…" : saveState === "saved" ? "Išsaugota ✓" : ""}</span>
        <Button variant="subtle" onClick={() => saveNow()}>
          Išsaugoti
        </Button>
        <Button variant="primary" onClick={() => setUi({ rightTab: "export" })}>
          Eksportuoti
        </Button>
      </div>
    </div>
  );
}
