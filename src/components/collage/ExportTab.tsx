"use client";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/collage/store";
import { Button, Check, Row, Section, Seg, Slider } from "@/components/ui";
import { checkLimits, estimateSize, exportCollage, exportGeometry, type ExportFormat, type ExportOptions } from "@/lib/collage/export";
import { effectiveDpi } from "@/lib/collage/geometry";
import { downloadBlob } from "@/lib/images/import";
import { fmtBytes, fmtUnit } from "@/lib/units";

export default function ExportTab() {
  const project = useStore((s) => s.project)!;
  const unit = useStore((s) => s.ui.unit);
  const assetsVersion = useStore((s) => s.assetsVersion);
  const [opts, setOpts] = useState<ExportOptions>({ format: "jpg", dpi: project.page.dpi, quality: 0.92, includeBackground: true, includeMargins: true });
  const [est, setEst] = useState<number | null>(null);
  const [progress, setProgress] = useState<{ p: number; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setOpts((o) => ({ ...o, dpi: project.page.dpi })), [project.page.dpi]);

  const g = exportGeometry(project, opts);
  const limitErr = checkLimits(g.pxW, g.pxH);
  const lowCount = project.items.filter((it) => {
    const a = project.assets.find((x) => x.id === it.assetId);
    return a && effectiveDpi(a.width, a.height, it, project.page) < opts.dpi * 0.6;
  }).length;

  useEffect(() => {
    setEst(null);
    if (limitErr) return;
    const t = setTimeout(() => {
      estimateSize(project, opts)
        .then(setEst)
        .catch(() => setEst(null));
    }, 500);
    return () => clearTimeout(t);
  }, [project, opts, limitErr, assetsVersion]);

  const set = <K extends keyof ExportOptions>(k: K, v: ExportOptions[K]) => setOpts((o) => ({ ...o, [k]: v }));
  const transparentOk = opts.format === "png" || opts.format === "tiff";

  const doExport = async () => {
    setError(null);
    setProgress({ p: 0, label: "Pradedama…" });
    try {
      const blob = await exportCollage(project, opts, (p, label) => setProgress({ p, label }));
      const ext = opts.format === "tiff" ? "tif" : opts.format;
      const safe = project.name.replace(/[^\p{L}\p{N}_-]+/gu, "_");
      downloadBlob(blob, `${safe}_${Math.round(g.widthMm / 10)}x${Math.round(g.heightMm / 10)}cm_${opts.dpi}dpi.${ext}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Eksporto klaida");
    }
    setProgress(null);
  };

  return (
    <div>
      <Section title="Formatas">
        <Seg
          value={opts.format}
          onChange={(f: ExportFormat) => set("format", f)}
          options={[
            { value: "jpg", label: "JPG" },
            { value: "png", label: "PNG" },
            { value: "tiff", label: "TIFF" },
            { value: "pdf", label: "PDF" },
          ]}
        />
        <Row label="DPI">
          <Seg value={opts.dpi} onChange={(d) => set("dpi", d)} options={[150, 200, 300].map((d) => ({ value: d, label: String(d) }))} />
        </Row>
        {(opts.format === "jpg" || opts.format === "pdf") && (
          <Slider label="JPG kokybė" value={Math.round(opts.quality * 100)} min={50} max={100} onChange={(v) => set("quality", v / 100)} format={(v) => `${v}%`} />
        )}
        <Check checked={opts.includeBackground} onChange={(v) => set("includeBackground", v)} label="Įtraukti foną" />
        {!opts.includeBackground && !transparentOk && <p className="text-[11px] text-neutral-500">JPG ir PDF neturi skaidrumo – vietoj fono bus balta.</p>}
        {!opts.includeBackground && transparentOk && <p className="text-[11px] text-neutral-500">Fonas bus skaidrus.</p>}
        <Check checked={opts.includeMargins} onChange={(v) => set("includeMargins", v)} label="Įtraukti paraštes ir rėmelį" />
      </Section>
      <Section title="Galutinis failas">
        <dl className="space-y-1.5 text-xs">
          <div className="flex justify-between">
            <dt className="text-neutral-400">Fizinis dydis</dt>
            <dd className="font-medium text-neutral-100">{fmtUnit(g.widthMm, unit)} × {fmtUnit(g.heightMm, unit)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-neutral-400">Raiška</dt>
            <dd className="font-medium text-neutral-100">{g.pxW} × {g.pxH} px</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-neutral-400">Taškai</dt>
            <dd className="text-neutral-200">{((g.pxW * g.pxH) / 1e6).toFixed(1)} MP</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-neutral-400">DPI</dt>
            <dd className="text-neutral-200">{opts.dpi}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-neutral-400">Numatomas failo dydis</dt>
            <dd className="text-neutral-200">{limitErr ? "—" : est === null ? "skaičiuojama…" : `${opts.format === "tiff" ? "" : "~"}${fmtBytes(est)}`}</dd>
          </div>
        </dl>
        {limitErr && <div className="rounded-md bg-red-500/10 px-2 py-1.5 text-[11px] text-red-300">{limitErr}</div>}
        {lowCount > 0 && (
          <div className="rounded-md bg-amber-500/10 px-2 py-1.5 text-[11px] leading-relaxed text-amber-300">
            {lowCount} nuotr. turi mažesnę nei ~60% pasirinktos raiškos. Eksportas jų dirbtinai nedidina – spaudoje jos gali atrodyti minkštos.
          </div>
        )}
        <Button variant="primary" size="md" className="w-full" disabled={!!progress || !!limitErr || project.items.length === 0} onClick={doExport}>
          {progress ? `${Math.round(progress.p * 100)}% · ${progress.label}` : "Eksportuoti"}
        </Button>
        {progress && (
          <div className="h-1.5 overflow-hidden rounded bg-neutral-700">
            <div className="h-full bg-amber-500 transition-all" style={{ width: `${progress.p * 100}%` }} />
          </div>
        )}
        {error && <div className="rounded-md bg-red-500/10 px-2 py-1.5 text-[11px] text-red-300">{error}</div>}
        <p className="text-[11px] leading-relaxed text-neutral-500">
          Eksportas perpiešia kompoziciją pilna raiška iš originalių failų (ne ekrano kopija). DPI įrašomas į failo metaduomenis; PDF puslapis lygus fiziniam dydžiui.
        </p>
      </Section>
    </div>
  );
}
