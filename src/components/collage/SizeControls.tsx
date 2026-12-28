"use client";
import type { PageSettings } from "@/lib/collage/types";
import { NumField, Seg } from "@/components/ui";
import { SIZE_PRESETS, mmToPx } from "@/lib/units";
import { useStore } from "@/lib/collage/store";

type SizeKeys = Pick<PageSettings, "widthMm" | "heightMm" | "dpi">;

export default function SizeControls({ page, onChange }: { page: SizeKeys; onChange: (p: Partial<SizeKeys>) => void }) {
  const unit = useStore((s) => s.ui.unit);
  const setUi = useStore((s) => s.setUi);
  const { widthMm: w, heightMm: h } = page;
  const orient = Math.abs(w - h) < 0.01 ? "square" : w > h ? "landscape" : "portrait";
  const presetIdx = SIZE_PRESETS.findIndex((p) => (Math.abs(p.w - Math.min(w, h)) < 0.5 && Math.abs(p.h - Math.max(w, h)) < 0.5));

  const setOrient = (o: string) => {
    const lo = Math.min(w, h);
    const hi = Math.max(w, h);
    if (o === "square") onChange({ widthMm: lo, heightMm: lo });
    else if (o === "landscape") onChange({ widthMm: hi, heightMm: lo === hi ? hi * 0.75 : lo });
    else onChange({ widthMm: lo === hi ? hi * 0.75 : lo, heightMm: hi });
  };
  const applyPreset = (idx: number) => {
    const p = SIZE_PRESETS[idx];
    if (!p) return;
    if (p.w === p.h) return onChange({ widthMm: p.w, heightMm: p.h });
    if (orient === "landscape") onChange({ widthMm: p.h, heightMm: p.w });
    else onChange({ widthMm: p.w, heightMm: p.h });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-neutral-300">
        <span>Matavimo vienetai</span>
        <Seg value={unit} onChange={(u) => setUi({ unit: u })} options={[{ value: "cm", label: "cm" }, { value: "mm", label: "mm" }]} />
      </div>
      <label className="flex items-center justify-between gap-2 text-xs text-neutral-300">
        <span>Formatas</span>
        <select
          value={presetIdx}
          onChange={(e) => applyPreset(parseInt(e.target.value))}
          className="w-44 rounded-md border border-neutral-600 bg-neutral-900 px-2 py-1 text-xs text-neutral-100 outline-none focus:border-amber-500"
        >
          <option value={-1}>Individualus</option>
          {SIZE_PRESETS.map((p, i) => (
            <option key={p.label} value={i}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <div className="flex items-center justify-between text-xs text-neutral-300">
        <span>Orientacija</span>
        <Seg
          value={orient}
          onChange={setOrient}
          options={[
            { value: "landscape", label: "Horizontalus" },
            { value: "portrait", label: "Vertikalus" },
            { value: "square", label: "Kvadratas" },
          ]}
        />
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-neutral-300">
        <span>Plotis</span>
        <NumField valueMm={w} unit={unit} min={20} max={3000} onChange={(v) => onChange({ widthMm: v })} />
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-neutral-300">
        <span>Aukštis</span>
        <NumField valueMm={h} unit={unit} min={20} max={3000} onChange={(v) => onChange({ heightMm: v })} />
      </div>
      <div className="flex items-center justify-between text-xs text-neutral-300">
        <span>DPI</span>
        <Seg value={page.dpi} onChange={(d) => onChange({ dpi: d })} options={[150, 200, 300].map((d) => ({ value: d, label: String(d) }))} />
      </div>
      <div className="rounded-md bg-neutral-900/70 px-2.5 py-2 text-[11px] leading-relaxed text-neutral-400">
        Galutinė raiška: <b className="text-neutral-200">{mmToPx(w, page.dpi)} × {mmToPx(h, page.dpi)} px</b> ({((mmToPx(w, page.dpi) * mmToPx(h, page.dpi)) / 1e6).toFixed(1)} MP) @ {page.dpi} DPI
      </div>
    </div>
  );
}
