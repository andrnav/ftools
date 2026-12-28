"use client";
import { useEffect, useState } from "react";
import { useStore, type RightTab } from "@/lib/collage/store";
import TopBar from "./TopBar";
import LeftPanel from "./LeftPanel";
import CanvasStage from "./CanvasStage";
import LayoutTab from "./LayoutTab";
import PageTab from "./PageTab";
import BackgroundTab from "./BackgroundTab";
import PhotoTab from "./PhotoTab";
import ExportTab from "./ExportTab";
import { clamp } from "@/lib/units";

const TABS: { id: RightTab; label: string }[] = [
  { id: "layout", label: "Išdėstymas" },
  { id: "photo", label: "Nuotrauka" },
  { id: "page", label: "Puslapis" },
  { id: "background", label: "Fonas" },
  { id: "export", label: "Eksportas" },
];

export default function Editor() {
  const tab = useStore((s) => s.ui.rightTab);
  const setUi = useStore((s) => s.setUi);
  const notice = useStore((s) => s.ui.notice);
  const busy = useStore((s) => s.ui.busy);
  const addFiles = useStore((s) => s.addFiles);
  const [dropping, setDropping] = useState(false);

  // klaviatūros trumpiniai
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) {
        if (!(t as HTMLInputElement).type || (t as HTMLInputElement).type !== "range") return;
      }
      const st = useStore.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) st.redo();
        else st.undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        st.redo();
      } else if (mod && e.key.toLowerCase() === "a") {
        e.preventDefault();
        st.setSelection(st.project?.items.map((i) => i.id) ?? []);
      } else if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        st.saveNow();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        const ids = st.selection.filter((id) => !st.project?.items.find((i) => i.id === id)?.locked);
        if (ids.length) {
          e.preventDefault();
          st.removeItems(ids);
        }
      } else if (e.key === "Escape") {
        if (st.ui.cropMode || st.ui.swapMode) st.setUi({ cropMode: false, swapMode: false });
        else st.setSelection([]);
      } else if (e.key.startsWith("Arrow") && st.selection.length) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1; // mm
        const p = st.project!;
        const inset = p.page.frameMm + p.page.marginMm;
        const cw = p.page.widthMm - inset * 2;
        const ch = p.page.heightMm - inset * 2;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        st.mutate(
          (d) => {
            for (const it of d.items) {
              if (!st.selection.includes(it.id) || it.locked) continue;
              it.slot.x = clamp(it.slot.x + dx / cw, 0, 1 - it.slot.w);
              it.slot.y = clamp(it.slot.y + dy / ch, 0, 1 - it.slot.h);
            }
          },
          { key: "nudge" }
        );
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // pasirinkus nuotrauką – pereiname į jos nustatymus
  const selCount = useStore((s) => s.selection.length);
  useEffect(() => {
    if (selCount > 0 && useStore.getState().ui.rightTab === "layout") setUi({ rightTab: "photo" });
  }, [selCount, setUi]);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDropping(false);
    if (e.dataTransfer.files.length) addFiles(Array.from(e.dataTransfer.files));
  };

  return (
    <div
      className="relative flex h-full min-h-0 flex-col"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDropping(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDropping(false);
      }}
      onDrop={onDrop}
    >
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <LeftPanel />
        <CanvasStage />
        <aside className="flex w-80 shrink-0 flex-col border-l border-neutral-800 bg-neutral-900">
          <div className="flex border-b border-neutral-800 text-[11px]">
            {TABS.map((t) => (
              <button key={t.id} onClick={() => setUi({ rightTab: t.id })} className={`flex-1 px-1 py-2.5 font-medium ${tab === t.id ? "border-b-2 border-amber-500 text-white" : "text-neutral-400 hover:text-neutral-200"}`}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {tab === "layout" && <LayoutTab />}
            {tab === "photo" && <PhotoTab />}
            {tab === "page" && <PageTab />}
            {tab === "background" && <BackgroundTab />}
            {tab === "export" && <ExportTab />}
          </div>
        </aside>
      </div>
      {dropping && (
        <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center border-4 border-dashed border-amber-500/70 bg-black/60 text-lg font-medium text-amber-300">
          Paleiskite nuotraukas čia (JPG, PNG, TIFF, HEIC)
        </div>
      )}
      {busy && <div className="absolute bottom-4 left-1/2 z-40 -translate-x-1/2 rounded-lg bg-neutral-800 px-4 py-2 text-sm text-neutral-100 shadow-xl ring-1 ring-neutral-600">⏳ {busy}</div>}
      {notice && !busy && <div className="absolute bottom-4 left-1/2 z-40 -translate-x-1/2 rounded-lg bg-neutral-800 px-4 py-2 text-sm text-amber-200 shadow-xl ring-1 ring-amber-500/50">{notice}</div>}
    </div>
  );
}
