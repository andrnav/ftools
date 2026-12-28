"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/lib/collage/store";
import { assignSlots, generateVariants, type LayoutVariant } from "@/lib/collage/layouts";
import { contentAspect } from "@/lib/collage/geometry";
import { renderCollage, type Src } from "@/lib/collage/render";
import { assetRegistry } from "@/lib/images/import";
import { Button, Check } from "@/components/ui";
import { DEFAULT_ADJUST, DEFAULT_CROP, type CollageProject, type Rect } from "@/lib/collage/types";

const smallCache = new Map<string, HTMLCanvasElement>();
function smallOf(id: string): { proxy: Src; width: number; height: number } | undefined {
  const a = assetRegistry.get(id);
  if (!a) return undefined;
  let c = smallCache.get(id);
  if (!c) {
    const s = 360 / Math.max(a.proxy.width, a.proxy.height);
    c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(a.proxy.width * Math.min(1, s)));
    c.height = Math.max(1, Math.round(a.proxy.height * Math.min(1, s)));
    c.getContext("2d")!.drawImage(a.proxy, 0, 0, c.width, c.height);
    smallCache.set(id, c);
  }
  return { proxy: c, width: a.width, height: a.height };
}

function Thumb({ project, slots, onClick, onHover, label, active }: { project: CollageProject; slots: Rect[]; onClick: () => void; onHover: (h: boolean) => void; label: string; active: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const W = 150;
  const ar = project.page.widthMm / project.page.heightMm;
  const w = ar >= 1 ? W : Math.round(W * ar);
  const h = ar >= 1 ? Math.round(W / ar) : W;
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = 2;
    c.width = w * dpr;
    c.height = h * dpr;
    const ctx = c.getContext("2d")!;
    const p: CollageProject = {
      ...project,
      items: project.items.map((it, i) => ({ ...it, slot: slots[i], crop: { ...DEFAULT_CROP, rot: it.crop.rot }, adjust: { ...DEFAULT_ADJUST } })),
    };
    renderCollage(ctx, p, { pxPerMm: (w * dpr) / project.page.widthMm, useCache: false }, { get: smallOf });
  }, [project, slots, w, h]);
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      className={`flex flex-col items-center gap-1 rounded-lg border p-1.5 transition-colors ${active ? "border-amber-500 bg-amber-500/10" : "border-neutral-700 bg-neutral-800/60 hover:border-neutral-500"}`}
    >
      <div className="flex items-center justify-center" style={{ width: W, height: W }}>
        <canvas ref={ref} style={{ width: w, height: h }} className="shadow-md shadow-black/50" />
      </div>
      <span className="text-[10px] text-neutral-300">{label}</span>
    </button>
  );
}

export default function LayoutTab() {
  const project = useStore((s) => s.project)!;
  const applyLayout = useStore((s) => s.applyLayout);
  const mutate = useStore((s) => s.mutate);
  const setPreviewSlots = useStore((s) => s.setPreviewSlots);
  const assetsVersion = useStore((s) => s.assetsVersion);
  const [smart, setSmart] = useState(false);

  const C = contentAspect(project.page);
  const aspects = project.items.map((it) => {
    const a = project.assets.find((x) => x.id === it.assetId);
    return a ? a.width / a.height : 1;
  });
  const aKey = aspects.map((a) => a.toFixed(3)).join(",");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const variants = useMemo(() => generateVariants(aspects, Math.round(C * 1000) / 1000, project.seed), [aKey, C, project.seed]);
  const assigned = useMemo(() => variants.map((v) => assignSlots(v, aspects, C, smart)), // eslint-disable-next-line react-hooks/exhaustive-deps
    [variants, smart, aKey, C]);
  void assetsVersion;

  useEffect(() => () => setPreviewSlots(null), [setPreviewSlots]);

  if (project.items.length === 0) {
    return (
      <div className="p-4 text-sm leading-relaxed text-neutral-400">
        <p className="font-medium text-neutral-200">Dar nėra nuotraukų koliaže.</p>
        <p className="mt-2">Įkelkite nuotraukas (mygtukas kairėje arba nutempkite failus į langą). Sistema automatiškai pasiūlys kelis išdėstymo variantus pagal nuotraukų skaičių, proporcijas ir koliažo formatą.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 p-3">
      <div className="text-xs text-neutral-400">
        Nuotraukų koliaže: <b className="text-neutral-200">{project.items.length}</b> · Dabartinis išdėstymas: <b className="text-neutral-200">{project.layoutName || "individualus"}</b>
      </div>
      <Check checked={smart} onChange={setSmart} label="Priskirti nuotraukas pagal proporcijas (vietoj eilės)" />
      <div className="flex gap-2">
        <Button variant="subtle" onClick={() => mutate((p) => void (p.seed += 1), { noHistory: true })}>
          ↻ Daugiau variantų
        </Button>
      </div>
      <p className="text-[11px] text-neutral-500">Užveskite pelę – variantas rodomas darbo lange. Spustelėkite, kad pritaikytumėte; vėliau galėsite laisvai koreguoti.</p>
      <div className="grid grid-cols-2 gap-2">
        {variants.map((v: LayoutVariant, i) => (
          <Thumb
            key={v.id}
            project={project}
            slots={assigned[i]}
            label={`${v.name}`}
            active={project.layoutName === v.name}
            onHover={(h) => setPreviewSlots(h ? assigned[i] : null)}
            onClick={() => {
              setPreviewSlots(null);
              applyLayout(v, smart);
            }}
          />
        ))}
      </div>
    </div>
  );
}
