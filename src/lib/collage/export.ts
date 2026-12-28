// Galutinis eksportas: kompozicija perpiešiama pilna raiška iš originalių failų (ne ekrano kopija).
import type { CollageProject } from "./types";
import { contentRect } from "./geometry";
import { renderBackground, renderCollage, renderFrame, renderItem, type PreviewAssets, type Src } from "./render";
import { assetRegistry, loadFullBitmap } from "@/lib/images/import";
import { canvasToBlob, encodePdf, encodeTiff, setJpegDpi, setPngDpi } from "./encoders";
import { MM_PER_INCH } from "@/lib/units";

export type ExportFormat = "jpg" | "png" | "tiff" | "pdf";

export interface ExportOptions {
  format: ExportFormat;
  dpi: number;
  quality: number; // 0.1..1
  includeBackground: boolean;
  includeMargins: boolean;
}

export const previewAssets: PreviewAssets = {
  get: (id) => {
    const a = assetRegistry.get(id);
    return a ? { proxy: a.proxy as Src, width: a.width, height: a.height } : undefined;
  },
};

export function exportGeometry(project: CollageProject, opts: ExportOptions) {
  const { page } = project;
  const c = contentRect(page);
  const widthMm = opts.includeMargins ? page.widthMm : c.w;
  const heightMm = opts.includeMargins ? page.heightMm : c.h;
  const offsetX = opts.includeMargins ? 0 : c.x;
  const offsetY = opts.includeMargins ? 0 : c.y;
  const pxPerMm = opts.dpi / MM_PER_INCH;
  return {
    widthMm,
    heightMm,
    offsetX,
    offsetY,
    pxPerMm,
    pxW: Math.round(widthMm * pxPerMm),
    pxH: Math.round(heightMm * pxPerMm),
  };
}

export function checkLimits(pxW: number, pxH: number): string | null {
  if (pxW > 16384 || pxH > 16384) return `Per didelis vaizdas (${pxW}×${pxH}px). Naršyklė palaiko iki 16384 px vienoje pusėje – sumažinkite DPI.`;
  if (pxW * pxH > 268_000_000) return `Per daug taškų (${Math.round((pxW * pxH) / 1e6)} MP). Sumažinkite DPI.`;
  return null;
}

export async function renderExportCanvas(
  project: CollageProject,
  opts: ExportOptions,
  onProgress?: (p: number, label: string) => void
): Promise<HTMLCanvasElement> {
  const g = exportGeometry(project, opts);
  const err = checkLimits(g.pxW, g.pxH);
  if (err) throw new Error(err);
  const canvas = document.createElement("canvas");
  canvas.width = g.pxW;
  canvas.height = g.pxH;
  const ctx = canvas.getContext("2d", { willReadFrequently: opts.format === "tiff" })!;
  const needOpaque = opts.format === "jpg" || opts.format === "pdf";
  if (needOpaque) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, g.pxW, g.pxH);
  }
  const ro = { pxPerMm: g.pxPerMm, offsetX: g.offsetX, offsetY: g.offsetY, useCache: false };

  if (opts.includeBackground) {
    let bgBmp: ImageBitmap | null = null;
    if (project.bg.mode === "image" && project.bg.imageAssetId && assetRegistry.has(project.bg.imageAssetId)) {
      onProgress?.(0.02, "Fono vaizdas");
      bgBmp = await loadFullBitmap(project.bg.imageAssetId);
    }
    renderBackground(ctx, project, ro, (id) => (bgBmp && id === project.bg.imageAssetId ? (bgBmp as Src) : undefined));
    bgBmp?.close();
  }

  const items = project.items;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    onProgress?.(0.05 + (0.9 * i) / Math.max(1, items.length), `Piešiama ${i + 1} / ${items.length}`);
    await new Promise((r) => setTimeout(r, 0));
    if (item.hidden) continue;
    if (!assetRegistry.has(item.assetId)) continue;
    const bmp = await loadFullBitmap(item.assetId);
    renderItem(ctx, project, item, bmp as Src, bmp.width, bmp.height, ro);
    bmp.close();
  }
  if (opts.includeMargins) renderFrame(ctx, project, ro);
  onProgress?.(0.96, "Kodavimas");
  return canvas;
}

export async function exportCollage(
  project: CollageProject,
  opts: ExportOptions,
  onProgress?: (p: number, label: string) => void
): Promise<Blob> {
  const canvas = await renderExportCanvas(project, opts, onProgress);
  const g = exportGeometry(project, opts);
  await new Promise((r) => setTimeout(r, 10));
  switch (opts.format) {
    case "png": {
      const b = await canvasToBlob(canvas, "image/png");
      return setPngDpi(b, opts.dpi);
    }
    case "jpg": {
      const b = await canvasToBlob(canvas, "image/jpeg", opts.quality);
      return setJpegDpi(b, opts.dpi);
    }
    case "tiff":
      return encodeTiff(canvas, opts.dpi, !opts.includeBackground);
    case "pdf": {
      const b = await canvasToBlob(canvas, "image/jpeg", opts.quality);
      return encodePdf(b, g.pxW, g.pxH, g.widthMm, g.heightMm, project.name);
    }
  }
}

/** Failo dydžio įvertis: tiksliai TIFF, kitiems – pagal sumažintos kopijos užkoduotą dydį. */
export async function estimateSize(project: CollageProject, opts: ExportOptions): Promise<number> {
  const g = exportGeometry(project, opts);
  if (opts.format === "tiff") return g.pxW * g.pxH * (opts.includeBackground ? 3 : 4) + 300;
  const sw = 700;
  const sc = sw / g.widthMm;
  const c = document.createElement("canvas");
  c.width = Math.round(g.widthMm * sc);
  c.height = Math.round(g.heightMm * sc);
  const ctx = c.getContext("2d")!;
  if (opts.format !== "png" || opts.includeBackground) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
  }
  const ro = { pxPerMm: sc, offsetX: g.offsetX, offsetY: g.offsetY, useCache: true };
  renderCollage(ctx, { ...project, items: project.items }, { ...ro, includeBackground: opts.includeBackground }, previewAssets);
  const blob =
    opts.format === "png" ? await canvasToBlob(c, "image/png") : await canvasToBlob(c, "image/jpeg", opts.quality);
  const bpp = blob.size / (c.width * c.height);
  const factor = opts.format === "png" ? 0.8 : 0.4;
  return Math.round(bpp * g.pxW * g.pxH * factor) + 1500;
}
