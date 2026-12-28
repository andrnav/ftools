"use client";
import { useRef } from "react";
import { useStore } from "@/lib/collage/store";
import { Button, Check, ColorField, NumField, Row, Section, Seg, Slider } from "@/components/ui";
import { DEFAULT_ADJUST, DEFAULT_CROP, isDefaultAdjust, type Adjustments, type CollageItem } from "@/lib/collage/types";
import { effectiveDpi } from "@/lib/collage/geometry";
import { FILTER_LABELS } from "@/lib/collage/adjust";
import { ACCEPT_ATTR } from "@/lib/images/import";

export default function PhotoTab() {
  const project = useStore((s) => s.project)!;
  const selection = useStore((s) => s.selection);
  const ui = useStore((s) => s.ui);
  const mutate = useStore((s) => s.mutate);
  const setUi = useStore((s) => s.setUi);
  const removeItems = useStore((s) => s.removeItems);
  const replaceFromFile = useStore((s) => s.replaceItemFromFile);
  const notify = useStore((s) => s.notify);
  const fileRef = useRef<HTMLInputElement>(null);

  const id = selection[selection.length - 1];
  const item = project.items.find((i) => i.id === id);
  if (!item) {
    return (
      <div className="p-4 text-sm leading-relaxed text-neutral-400">
        <p className="font-medium text-neutral-200">Nuotrauka nepasirinkta.</p>
        <p className="mt-2">Spustelėkite nuotrauką darbo lange arba sluoksnių sąraše. Dukart spustelėjus įjungiamas kadravimo režimas: tempkite vaizdą langelio viduje, ratukas keičia mastelį.</p>
      </div>
    );
  }
  const asset = project.assets.find((a) => a.id === item.assetId);
  const dpiEff = asset ? effectiveDpi(asset.width, asset.height, item, project.page) : 0;
  const lowRes = dpiEff < project.page.dpi * 0.6;
  const upd = (fn: (it: CollageItem) => void, key?: string) =>
    mutate((p) => {
      const t = p.items.find((i) => i.id === id);
      if (t) fn(t);
    }, key ? { key: `${key}-${id}` } : undefined);
  const adj = item.adjust;
  const setAdj = (patch: Partial<Adjustments>, key: string) => upd((t) => void Object.assign(t.adjust, patch), "adj-" + key);
  const others = project.items.filter((i) => i.id !== id);

  const cropSliderFmt = (v: number) => `${Math.round(v * 100)}%`;

  return (
    <div>
      <div className="space-y-2 border-b border-neutral-700/60 p-3">
        <div className="truncate text-sm font-medium text-neutral-100" title={asset?.name}>
          {asset?.name ?? "Nuotrauka"}
        </div>
        <div className="text-[11px] text-neutral-400">
          {asset && `${asset.width} × ${asset.height} px`} · efektyvi raiška: <b className={lowRes ? "text-red-400" : "text-emerald-400"}>{Math.round(dpiEff)} DPI</b>
        </div>
        {lowRes && (
          <div className="rounded-md bg-red-500/10 px-2 py-1.5 text-[11px] leading-relaxed text-red-300">
            Per maža raiška {project.page.dpi} DPI spaudai. Nuotrauka nebus dirbtinai „pagerinta“ – naudokite mažesnį langelį arba didesnį failą.
          </div>
        )}
        <div className="flex flex-wrap gap-1.5">
          <Button variant={ui.cropMode ? "active" : "subtle"} onClick={() => setUi({ cropMode: !ui.cropMode })}>
            ✂ Kadruoti
          </Button>
          <Button onClick={() => upd((t) => void (t.crop.rot = (((t.crop.rot + 1) % 4) as 0 | 1 | 2 | 3)))}>↻ Pasukti</Button>
          <Button variant={item.locked ? "active" : "subtle"} onClick={() => upd((t) => void (t.locked = !t.locked))}>
            {item.locked ? "🔒 Užrakinta" : "🔓 Užrakinti"}
          </Button>
          <Button variant={ui.swapMode ? "active" : "subtle"} onClick={() => setUi({ swapMode: !ui.swapMode })} disabled={others.length === 0} title="Spustelėkite kitą nuotrauką darbo lange">
            ⇄ Sukeisti
          </Button>
          <Button onClick={() => fileRef.current?.click()}>Pakeisti failą</Button>
          <Button variant="danger" onClick={() => removeItems([id])}>
            Pašalinti
          </Button>
          <input ref={fileRef} type="file" accept={ACCEPT_ATTR} className="hidden" onChange={(e) => e.target.files?.[0] && replaceFromFile(id, e.target.files[0])} />
        </div>
        {ui.swapMode && <div className="text-[11px] text-cyan-300">Spustelėkite nuotrauką, su kuria norite sukeisti vietomis.</div>}
      </div>

      <Section title="Kadravimas langelyje">
        <Slider label="Mastelis" value={item.crop.zoom} min={1} max={10} step={0.01} onChange={(v) => upd((t) => void (t.crop.zoom = v), "zoom")} format={(v) => `${Math.round(v * 100)}%`} />
        <Slider label="Pozicija horizontaliai" value={item.crop.px} min={0} max={1} step={0.005} onChange={(v) => upd((t) => void (t.crop.px = v), "px")} format={cropSliderFmt} />
        <Slider label="Pozicija vertikaliai" value={item.crop.py} min={0} max={1} step={0.005} onChange={(v) => upd((t) => void (t.crop.py = v), "py")} format={cropSliderFmt} />
        <div className="flex gap-1.5">
          <Button onClick={() => upd((t) => void (t.crop = { ...DEFAULT_CROP, rot: t.crop.rot }))}>Atstatyti kadrą</Button>
          <Button onClick={() => upd((t) => void (t.crop.rot = (((t.crop.rot + 3) % 4) as 0 | 1 | 2 | 3)))}>↺ Pasukti</Button>
        </div>
      </Section>

      <Section title="Apvadas" defaultOpen={false}>
        <Check
          checked={!!item.border}
          onChange={(v) => upd((t) => void (t.border = v ? { mm: project.page.borderMm || 2, color: project.page.borderColor } : null))}
          label="Individualus apvadas šiai nuotraukai"
        />
        {item.border && (
          <>
            <Row label="Storis">
              <NumField valueMm={item.border.mm} unit={ui.unit} max={50} onChange={(v) => upd((t) => t.border && void (t.border.mm = v), "bw")} />
            </Row>
            <Row label="Spalva">
              <ColorField value={item.border.color} onChange={(c) => upd((t) => t.border && void (t.border.color = c), "bc")} swatches={["#ffffff", "#000000"]} />
            </Row>
          </>
        )}
      </Section>

      <Section title="Spalvų korekcijos" right={isDefaultAdjust(adj) ? null : <span className="text-[10px] text-amber-400">pakeista</span>}>
        <p className="text-[11px] text-neutral-500">Taikoma tik šiai nuotraukai. Originalus failas nekeičiamas.</p>
        <Slider label="Ryškumas (Brightness)" value={adj.brightness} min={-100} max={100} onChange={(v) => setAdj({ brightness: v }, "br")} />
        <Slider label="Kontrastas (Contrast)" value={adj.contrast} min={-100} max={100} onChange={(v) => setAdj({ contrast: v }, "co")} />
        <Slider label="Sodrumas (Saturation)" value={adj.saturation} min={-100} max={100} onChange={(v) => setAdj({ saturation: v }, "sa")} />
        <Slider label="Ekspozicija (Exposure)" value={adj.exposure} min={-100} max={100} onChange={(v) => setAdj({ exposure: v }, "ex")} />
        <Slider label="Temperatūra (Temperature)" value={adj.temperature} min={-100} max={100} onChange={(v) => setAdj({ temperature: v }, "te")} />
        <Slider label="Atspalvis (Tint)" value={adj.tint} min={-100} max={100} onChange={(v) => setAdj({ tint: v }, "ti")} />
        <Slider label="Ryškinimas (Sharpen)" value={adj.sharpen} min={0} max={100} onChange={(v) => setAdj({ sharpen: v }, "sh")} />
        <div className="flex items-center justify-between text-xs text-neutral-300">
          <span>Spalvos</span>
          <Seg
            value={adj.mono}
            onChange={(m) => setAdj({ mono: m }, "mono")}
            options={[
              { value: "none", label: "Spalvota" },
              { value: "grayscale", label: "Grayscale" },
              { value: "bw", label: "B&W" },
            ]}
          />
        </div>
        <div className="space-y-1.5">
          <div className="text-xs text-neutral-300">Filtrai</div>
          <div className="grid grid-cols-3 gap-1">
            {(Object.keys(FILTER_LABELS) as (keyof typeof FILTER_LABELS)[]).map((f) => (
              <Button key={f} size="xs" variant={adj.filter === f ? "active" : "subtle"} onClick={() => setAdj({ filter: f }, "flt")}>
                {FILTER_LABELS[f]}
              </Button>
            ))}
          </div>
          {adj.filter !== "none" && <Slider label="Filtro stiprumas" value={adj.filterStrength} min={0} max={100} onChange={(v) => setAdj({ filterStrength: v }, "fs")} format={(v) => `${v}%`} />}
        </div>
        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <Button onClick={() => upd((t) => void (t.adjust = { ...DEFAULT_ADJUST }))} disabled={isDefaultAdjust(adj)}>
            Atstatyti pradinius
          </Button>
          <Button
            onPointerDown={() => setUi({ compareId: id })}
            onPointerUp={() => setUi({ compareId: null })}
            onPointerLeave={() => ui.compareId && setUi({ compareId: null })}
            disabled={isDefaultAdjust(adj)}
            title="Laikykite nuspaudę, kad pamatytumėte originalą"
          >
            👁 Palyginti (laikyti)
          </Button>
          <Button
            onClick={() => {
              setUi({ adjustClipboard: { ...adj } });
              notify("Korekcijos nukopijuotos");
            }}
          >
            Kopijuoti korekcijas
          </Button>
          <Button
            disabled={!ui.adjustClipboard}
            onClick={() => ui.adjustClipboard && upd((t) => void (t.adjust = { ...ui.adjustClipboard! }))}
          >
            Įklijuoti čia
          </Button>
        </div>
        <label className="flex items-center justify-between gap-2 text-xs text-neutral-300">
          <span>Taikyti kitai nuotraukai</span>
          <select
            value=""
            onChange={(e) => {
              const target = e.target.value;
              if (!target) return;
              mutate((p) => {
                const t = p.items.find((i) => i.id === target);
                if (t) t.adjust = { ...adj };
              });
              notify("Korekcijos pritaikytos");
            }}
            className="w-40 rounded-md border border-neutral-600 bg-neutral-900 px-2 py-1 text-xs text-neutral-100"
          >
            <option value="">Pasirinkite…</option>
            {others.map((o) => (
              <option key={o.id} value={o.id}>
                {project.items.indexOf(o) + 1}. {project.assets.find((a) => a.id === o.assetId)?.name.slice(0, 22)}
              </option>
            ))}
          </select>
        </label>
        <Button
          disabled={others.length === 0}
          onClick={() => {
            mutate((p) => {
              for (const t of p.items) if (t.id !== id) t.adjust = { ...adj };
            });
            notify("Korekcijos pritaikytos visoms nuotraukoms");
          }}
        >
          Taikyti visoms kitoms
        </Button>
      </Section>
    </div>
  );
}
