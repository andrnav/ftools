"use client";
import { useRef } from "react";
import { useStore } from "@/lib/collage/store";
import { Button } from "@/components/ui";
import { ACCEPT_ATTR, assetRegistry } from "@/lib/images/import";
import { fmtBytes } from "@/lib/units";

export default function LeftPanel() {
  const project = useStore((s) => s.project)!;
  const ui = useStore((s) => s.ui);
  const setUi = useStore((s) => s.setUi);
  const selection = useStore((s) => s.selection);
  const setSelection = useStore((s) => s.setSelection);
  const addFiles = useStore((s) => s.addFiles);
  const addItem = useStore((s) => s.addItem);
  const addAllUnused = useStore((s) => s.addAllUnused);
  const removeAsset = useStore((s) => s.removeAsset);
  const moveAsset = useStore((s) => s.moveAsset);
  const moveItem = useStore((s) => s.moveItem);
  const removeItems = useStore((s) => s.removeItems);
  const mutate = useStore((s) => s.mutate);
  useStore((s) => s.assetsVersion);
  const fileRef = useRef<HTMLInputElement>(null);

  const photos = project.assets.filter((a) => a.kind === "photo");
  const usedIds = new Set(project.items.map((i) => i.assetId));
  const unused = photos.filter((a) => !usedIds.has(a.id)).length;

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-neutral-800 bg-neutral-900">
      <div className="flex border-b border-neutral-800 text-xs">
        {(["library", "layers"] as const).map((t) => (
          <button key={t} onClick={() => setUi({ leftTab: t })} className={`flex-1 px-3 py-2.5 font-medium ${ui.leftTab === t ? "border-b-2 border-amber-500 text-white" : "text-neutral-400 hover:text-neutral-200"}`}>
            {t === "library" ? `Biblioteka (${photos.length})` : `Sluoksniai (${project.items.length})`}
          </button>
        ))}
      </div>

      {ui.leftTab === "library" ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="space-y-2 border-b border-neutral-800 p-3">
            <input
              ref={fileRef}
              type="file"
              multiple
              accept={ACCEPT_ATTR}
              className="hidden"
              onChange={(e) => {
                if (e.target.files) addFiles(Array.from(e.target.files));
                e.target.value = "";
              }}
            />
            <Button variant="primary" className="w-full" onClick={() => fileRef.current?.click()}>
              + Įkelti nuotraukas
            </Button>
            <p className="text-[11px] leading-relaxed text-neutral-500">JPG, PNG, TIFF, HEIC. Galima nutempti failus bet kur į langą. Įkelta: <b className="text-neutral-300">{photos.length}</b></p>
            {unused > 0 && project.items.length > 0 && (
              <Button className="w-full" onClick={addAllUnused}>
                Pridėti {unused} nenaudojamas į koliažą
              </Button>
            )}
          </div>
          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2">
            {photos.length === 0 && <div className="grid h-40 place-items-center rounded-lg border border-dashed border-neutral-700 p-4 text-center text-xs text-neutral-500">Nutempkite nuotraukas čia arba spauskite „Įkelti“</div>}
            {photos.map((a, i) => {
              const rt = assetRegistry.get(a.id);
              const inUse = usedIds.has(a.id);
              return (
                <div
                  key={a.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("application/x-asset", a.id);
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  className="group flex items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-800/50 p-1.5 hover:border-neutral-600"
                  title="Nutempkite ant koliažo langelio, kad pakeistumėte nuotrauką"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {rt ? <img src={rt.thumbUrl} alt="" className="h-12 w-12 shrink-0 rounded object-cover" draggable={false} /> : <div className="h-12 w-12 rounded bg-neutral-700" />}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs text-neutral-100" title={a.name}>
                      {a.name}
                    </div>
                    <div className="text-[10px] text-neutral-500">
                      {a.width}×{a.height} · {fmtBytes(a.size)}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1">
                      <button className="rounded bg-neutral-700 px-1.5 text-[10px] text-neutral-200 hover:bg-amber-500 hover:text-black" onClick={() => addItem(a.id)} title="Pridėti į koliažą">
                        {inUse ? "+ dar kartą" : "+ į koliažą"}
                      </button>
                      {inUse && <span className="text-[10px] text-emerald-400">✓ koliaže</span>}
                    </div>
                  </div>
                  <div className="flex flex-col gap-0.5 opacity-60 group-hover:opacity-100">
                    <button disabled={i === 0} onClick={() => moveAsset(a.id, -1)} className="px-1 text-[10px] text-neutral-300 hover:text-white disabled:opacity-20" title="Aukščiau">
                      ▲
                    </button>
                    <button disabled={i === photos.length - 1} onClick={() => moveAsset(a.id, 1)} className="px-1 text-[10px] text-neutral-300 hover:text-white disabled:opacity-20" title="Žemiau">
                      ▼
                    </button>
                    <button
                      onClick={() => {
                        if (!inUse || confirm("Nuotrauka naudojama koliaže. Pašalinti iš bibliotekos ir koliažo?")) removeAsset(a.id);
                      }}
                      className="px-1 text-[11px] text-red-400 hover:text-red-300"
                      title="Pašalinti"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
          {project.items.length === 0 && <p className="p-3 text-xs text-neutral-500">Koliaže nuotraukų dar nėra.</p>}
          {project.items.map((it, i) => {
            const a = project.assets.find((x) => x.id === it.assetId);
            const rt = assetRegistry.get(it.assetId);
            const sel = selection.includes(it.id);
            return (
              <div
                key={it.id}
                onClick={(e) => setSelection(e.shiftKey ? (sel ? selection.filter((x) => x !== it.id) : [...selection, it.id]) : [it.id])}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border p-1.5 ${sel ? "border-amber-500 bg-amber-500/10" : "border-neutral-800 bg-neutral-800/40 hover:border-neutral-600"}`}
              >
                <span className="w-4 text-center text-[10px] text-neutral-500">{i + 1}</span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {rt ? <img src={rt.thumbUrl} alt="" className={`h-9 w-9 shrink-0 rounded object-cover ${it.hidden ? "opacity-30" : ""}`} /> : <div className="h-9 w-9 rounded bg-neutral-700" />}
                <div className="min-w-0 flex-1 truncate text-xs text-neutral-200">{a?.name ?? "—"}</div>
                <div className="flex items-center" onClick={(e) => e.stopPropagation()}>
                  <button className="px-1 text-xs" title={it.hidden ? "Rodyti" : "Slėpti"} onClick={() => mutate((p) => void (p.items.find((x) => x.id === it.id)!.hidden = !it.hidden))}>
                    {it.hidden ? "🚫" : "👁"}
                  </button>
                  <button className="px-1 text-xs" title={it.locked ? "Atrakinti" : "Užrakinti"} onClick={() => mutate((p) => void (p.items.find((x) => x.id === it.id)!.locked = !it.locked))}>
                    {it.locked ? "🔒" : "🔓"}
                  </button>
                  <div className="flex flex-col">
                    <button disabled={i === 0} className="text-[9px] leading-3 text-neutral-400 hover:text-white disabled:opacity-20" onClick={() => moveItem(it.id, -1)} title="Eilėje / sluoksnyje aukščiau">
                      ▲
                    </button>
                    <button disabled={i === project.items.length - 1} className="text-[9px] leading-3 text-neutral-400 hover:text-white disabled:opacity-20" onClick={() => moveItem(it.id, 1)} title="Eilėje / sluoksnyje žemiau">
                      ▼
                    </button>
                  </div>
                  <button className="px-1 text-[11px] text-red-400 hover:text-red-300" title="Pašalinti iš koliažo" onClick={() => removeItems([it.id])}>
                    ✕
                  </button>
                </div>
              </div>
            );
          })}
          <p className="px-1 pt-2 text-[10px] leading-relaxed text-neutral-500">Eilės tvarka nustato, kuri nuotrauka kuriam langeliui bus priskirta taikant naują išdėstymą, ir sluoksnių tvarką (viršutinis – apačioje).</p>
        </div>
      )}
    </aside>
  );
}
