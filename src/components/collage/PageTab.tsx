"use client";
import { useStore } from "@/lib/collage/store";
import SizeControls from "./SizeControls";
import { ColorField, NumField, Row, Section } from "@/components/ui";
import { contentRect } from "@/lib/collage/geometry";
import { fmtUnit } from "@/lib/units";

const SW = ["#ffffff", "#000000", "#808080"];

export default function PageTab() {
  const project = useStore((s) => s.project)!;
  const mutate = useStore((s) => s.mutate);
  const unit = useStore((s) => s.ui.unit);
  const ui = useStore((s) => s.ui);
  const setUi = useStore((s) => s.setUi);
  const page = project.page;
  const c = contentRect(page);
  const set = (patch: Partial<typeof page>, key: string) => mutate((p) => void Object.assign(p.page, patch), { key });

  return (
    <div>
      <Section title="Galutinis dydis">
        <SizeControls page={page} onChange={(p) => set(p, "page-size")} />
        <p className="text-[11px] leading-relaxed text-neutral-500">Keičiant dydį kompozicija išlaikoma proporcingai, o tarpai ir paraštės lieka tiksliai tokio dydžio, koks nurodytas.</p>
      </Section>
      <Section title="Paraštės ir tarpai">
        <Row label="Išorinė paraštė">
          <NumField valueMm={page.marginMm} unit={unit} max={300} onChange={(v) => set({ marginMm: v }, "margin")} />
        </Row>
        <Row label="Tarpai tarp nuotraukų">
          <NumField valueMm={page.gapMm} unit={unit} max={150} onChange={(v) => set({ gapMm: v }, "gap")} />
        </Row>
        <div className="rounded-md bg-neutral-900/70 px-2.5 py-2 text-[11px] text-neutral-400">
          Turinio zona: <b className="text-neutral-200">{fmtUnit(c.w, unit)} × {fmtUnit(c.h, unit)}</b>
        </div>
      </Section>
      <Section title="Nuotraukų apvadai (visoms)">
        <Row label="Apvado storis">
          <NumField valueMm={page.borderMm} unit={unit} max={50} onChange={(v) => set({ borderMm: v }, "border")} />
        </Row>
        <Row label="Apvado spalva">
          <ColorField value={page.borderColor} onChange={(v) => set({ borderColor: v }, "bcolor")} swatches={SW} />
        </Row>
        <p className="text-[11px] text-neutral-500">Atskiros nuotraukos apvadą galima pakeisti skiltyje „Nuotrauka“. Apvadas piešiamas langelio viduje – langelio dydis nekinta.</p>
      </Section>
      <Section title="Bendras koliažo rėmelis">
        <Row label="Rėmelio storis">
          <NumField valueMm={page.frameMm} unit={unit} max={100} onChange={(v) => set({ frameMm: v }, "frame")} />
        </Row>
        <Row label="Rėmelio spalva">
          <ColorField value={page.frameColor} onChange={(v) => set({ frameColor: v }, "fcolor")} swatches={SW} />
        </Row>
      </Section>
      <Section title="Tinklelis ir pritraukimas" defaultOpen={false}>
        <Row label="Tinklelio žingsnis">
          <NumField valueMm={ui.gridMm} unit={unit} min={1} max={200} onChange={(v) => setUi({ gridMm: v })} />
        </Row>
        <p className="text-[11px] text-neutral-500">Tinklelį, pritraukimą ir kreipiamąsias įjunkite viršutinėje juostoje. Laikydami Alt išjungiate pritraukimą tempimo metu.</p>
      </Section>
    </div>
  );
}
