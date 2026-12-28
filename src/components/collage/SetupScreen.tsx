"use client";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/collage/store";
import { DEFAULT_PAGE, type PageSettings } from "@/lib/collage/types";
import SizeControls from "./SizeControls";
import { Button, NumField } from "@/components/ui";
import { fmtUnit } from "@/lib/units";

export default function SetupScreen() {
  const createProject = useStore((s) => s.createProject);
  const openProject = useStore((s) => s.openProject);
  const deleteProject = useStore((s) => s.deleteProject);
  const refreshRecent = useStore((s) => s.refreshRecent);
  const recent = useStore((s) => s.recent);
  const unit = useStore((s) => s.ui.unit);
  const busy = useStore((s) => s.ui.busy);
  const [name, setName] = useState("Naujas koliažas");
  const [page, setPage] = useState<PageSettings>({ ...DEFAULT_PAGE, marginMm: 20, gapMm: 5 });

  useEffect(() => {
    refreshRecent();
  }, [refreshRecent]);

  const maxBox = 260;
  const ar = page.widthMm / page.heightMm;
  const bw = ar >= 1 ? maxBox : maxBox * ar;
  const bh = ar >= 1 ? maxBox / ar : maxBox;
  const m = (page.marginMm / Math.max(page.widthMm, page.heightMm)) * maxBox;

  return (
    <div className="mx-auto grid max-w-5xl gap-8 p-8 md:grid-cols-[360px_1fr]">
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-semibold text-white">Naujas koliažas</h1>
          <p className="mt-1 text-sm text-neutral-400">Pirmiausia nustatykite galutinį fizinį dydį. Matmenis galėsite keisti ir vėliau.</p>
        </div>
        <label className="block space-y-1 text-xs text-neutral-300">
          <span>Projekto pavadinimas</span>
          <input value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-md border border-neutral-600 bg-neutral-900 px-2.5 py-1.5 text-sm text-neutral-100 outline-none focus:border-amber-500" />
        </label>
        <SizeControls page={page} onChange={(p) => setPage((s) => ({ ...s, ...p }))} />
        <div className="flex items-center justify-between text-xs text-neutral-300">
          <span>Išorinė paraštė</span>
          <NumField valueMm={page.marginMm} unit={unit} max={200} onChange={(v) => setPage((s) => ({ ...s, marginMm: v }))} />
        </div>
        <div className="flex items-center justify-between text-xs text-neutral-300">
          <span>Tarpai tarp nuotraukų</span>
          <NumField valueMm={page.gapMm} unit={unit} max={100} onChange={(v) => setPage((s) => ({ ...s, gapMm: v }))} />
        </div>
        <Button variant="primary" size="md" className="w-full" disabled={!!busy} onClick={() => createProject(name, page)}>
          Pradėti kurti koliažą →
        </Button>
      </div>

      <div className="space-y-8">
        <div className="flex flex-col items-center justify-center rounded-xl border border-neutral-800 bg-neutral-950/60 p-8">
          <div className="relative bg-white shadow-2xl shadow-black/60" style={{ width: bw, height: bh }}>
            <div className="absolute border border-dashed border-sky-500/70" style={{ inset: Math.min(m, bw / 3) }} />
          </div>
          <div className="mt-4 text-sm text-neutral-300">
            {fmtUnit(page.widthMm, unit)} × {fmtUnit(page.heightMm, unit)}
          </div>
        </div>

        <div>
          <h2 className="mb-3 text-sm font-semibold text-neutral-200">Neseniai išsaugoti projektai</h2>
          {recent.length === 0 ? (
            <p className="text-sm text-neutral-500">Kol kas projektų nėra. Projektai automatiškai išsaugomi šio įrenginio naršyklėje (IndexedDB).</p>
          ) : (
            <ul className="space-y-2">
              {recent.slice(0, 8).map((p) => (
                <li key={p.id} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950/50 px-3 py-2">
                  <div>
                    <div className="text-sm text-neutral-100">{p.name}</div>
                    <div className="text-[11px] text-neutral-500">
                      {fmtUnit(p.page.widthMm, unit)} × {fmtUnit(p.page.heightMm, unit)} · {p.items.length} nuotr. · {new Date(p.updatedAt).toLocaleString("lt-LT")}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <Button variant="subtle" onClick={() => openProject(p.id)}>
                      Atidaryti
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        if (confirm(`Ištrinti projektą „${p.name}“?`)) deleteProject(p.id);
                      }}
                    >
                      Ištrinti
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
