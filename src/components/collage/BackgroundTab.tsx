"use client";
import { useMemo, useRef } from "react";
import { useStore } from "@/lib/collage/store";
import { Button, Check, ColorField, Row, Section, Seg, Slider } from "@/components/ui";
import { analyzeColors, suggestPalettes } from "@/lib/collage/colors";
import { assetRegistry, ACCEPT_ATTR } from "@/lib/images/import";

const SW = ["#ffffff", "#000000", "#808080", "#f3efe6", "#1f2937"];

export default function BackgroundTab() {
  const project = useStore((s) => s.project)!;
  const assetsVersion = useStore((s) => s.assetsVersion);
  const mutate = useStore((s) => s.mutate);
  const setBg = useStore((s) => s.setBackgroundImage);
  const fileRef = useRef<HTMLInputElement>(null);
  const bg = project.bg;
  const set = (fn: (b: typeof bg) => void, key: string) => mutate((p) => fn(p.bg), { key });

  const photoKey = project.items.map((i) => i.assetId).join(",");
  const analysis = useMemo(() => {
    const canv = project.items
      .map((i) => assetRegistry.get(i.assetId)?.proxy)
      .filter((c): c is HTMLCanvasElement => !!c);
    return analyzeColors(canv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoKey, assetsVersion]);
  const palettes = useMemo(() => suggestPalettes(analysis), [analysis]);
  const bgAsset = project.assets.find((a) => a.id === bg.imageAssetId);

  return (
    <div>
      <Section title="Fono sluoksnis">
        <Seg
          value={bg.mode}
          onChange={(m) => set((b) => void (b.mode = m), "bgmode")}
          options={[
            { value: "solid", label: "Spalva" },
            { value: "gradient", label: "Gradientas" },
            { value: "image", label: "Paveikslėlis" },
          ]}
        />
        <Row label={bg.mode === "solid" ? "Spalva" : "Pagrindo spalva"}>
          <ColorField value={bg.color} onChange={(c) => set((b) => void (b.color = c), "bgcolor")} swatches={SW} />
        </Row>
        {analysis && (
          <div className="space-y-1">
            <div className="text-[11px] text-neutral-400">Spalvos iš nuotraukų</div>
            <div className="flex gap-1.5">
              {[...analysis.dominant, analysis.average].map((c, i) => (
                <button key={c + i} title={c} onClick={() => set((b) => void ((b.color = c), (b.mode = "solid")), "bgpick")} className="h-7 w-7 rounded border border-neutral-500" style={{ background: c }} />
              ))}
            </div>
          </div>
        )}
        {bg.mode === "gradient" && (
          <div className="space-y-3">
            <Row label="Pradžia">
              <ColorField value={bg.gradient.from} onChange={(c) => set((b) => void (b.gradient.from = c), "g1")} />
            </Row>
            <Row label="Pabaiga">
              <ColorField value={bg.gradient.to} onChange={(c) => set((b) => void (b.gradient.to = c), "g2")} />
            </Row>
            <Slider label="Kampas" value={bg.gradient.angle} min={0} max={360} onChange={(v) => set((b) => void (b.gradient.angle = v), "gang")} format={(v) => `${v}°`} />
            <Slider label="Gradiento skaidrumas" value={Math.round(bg.opacity * 100)} min={0} max={100} onChange={(v) => set((b) => void (b.opacity = v / 100), "gop")} format={(v) => `${v}%`} />
          </div>
        )}
        {bg.mode === "image" && (
          <div className="space-y-3">
            <input ref={fileRef} type="file" accept={ACCEPT_ATTR} className="hidden" onChange={(e) => e.target.files?.[0] && setBg(e.target.files[0])} />
            <Button variant="subtle" onClick={() => fileRef.current?.click()}>
              {bgAsset ? "Pakeisti fono nuotrauką" : "Įkelti fono nuotrauką"}
            </Button>
            {bgAsset && (
              <>
                <div className="truncate text-[11px] text-neutral-400">{bgAsset.name}</div>
                <Slider label="Mastelis" value={bg.imageScale} min={1} max={4} step={0.01} onChange={(v) => set((b) => void (b.imageScale = v), "bgs")} format={(v) => `${Math.round(v * 100)}%`} />
                <Slider label="Pozicija X" value={bg.imageX} min={0} max={1} step={0.01} onChange={(v) => set((b) => void (b.imageX = v), "bgx")} format={(v) => `${Math.round(v * 100)}%`} />
                <Slider label="Pozicija Y" value={bg.imageY} min={0} max={1} step={0.01} onChange={(v) => set((b) => void (b.imageY = v), "bgy")} format={(v) => `${Math.round(v * 100)}%`} />
                <Slider label="Skaidrumas" value={Math.round(bg.opacity * 100)} min={0} max={100} onChange={(v) => set((b) => void (b.opacity = v / 100), "bgop")} format={(v) => `${v}%`} />
              </>
            )}
            {!bgAsset && <p className="text-[11px] text-neutral-500">Fono nuotrauka dedama po visomis koliažo nuotraukomis kaip atskiras sluoksnis.</p>}
          </div>
        )}
      </Section>
      <Section title="Paraštės spalva">
        <Check checked={bg.marginFill !== null} onChange={(v) => set((b) => void (b.marginFill = v ? "#ffffff" : null), "mf")} label="Atskira išorinės paraštės spalva" />
        {bg.marginFill !== null && (
          <Row label="Spalva">
            <ColorField value={bg.marginFill} onChange={(c) => set((b) => void (b.marginFill = c), "mfc")} swatches={SW} />
          </Row>
        )}
      </Section>
      <Section title="Pasiūlymai pagal nuotraukas">
        <div className="grid grid-cols-2 gap-2">
          {palettes.map((p) => (
            <button
              key={p.name}
              onClick={() =>
                mutate((d) => {
                  d.bg.mode = "solid";
                  d.bg.color = p.bg;
                  d.bg.marginFill = p.margin;
                })
              }
              className="rounded-lg border border-neutral-700 bg-neutral-800/60 p-1.5 text-left hover:border-amber-500"
            >
              <div className="flex h-9 overflow-hidden rounded border border-neutral-600" style={{ background: p.bg }}>
                <div className="m-1 flex-1 rounded-sm" style={{ background: p.margin ?? p.bg, outline: "1px solid rgba(128,128,128,.4)" }} />
              </div>
              <div className="mt-1 text-[10px] text-neutral-300">{p.name}</div>
            </button>
          ))}
        </div>
        {!analysis && <p className="text-[11px] text-neutral-500">Įkėlus nuotraukas čia atsiras derančių spalvų pasiūlymai.</p>}
      </Section>
    </div>
  );
}
