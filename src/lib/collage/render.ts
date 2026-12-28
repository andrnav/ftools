// Bendras koliažo piešimo variklis: tas pats kodas naudojamas ir peržiūrai, ir eksportui.
import type { CollageItem, CollageProject } from "./types";
import { isDefaultAdjust } from "./types";
import { applyAdjustments } from "./adjust";
import { cellRectMm, contentRect, coverLayout, itemBorderColor, itemBorderMm } from "./geometry";

export type Src = CanvasImageSource & { width: number; height: number };

export interface RenderOpts {
  pxPerMm: number;
  /** mm poslinkis (kai eksportuojama tik turinio zona) */
  offsetX?: number;
  offsetY?: number;
  includeBackground?: boolean;
  bypassAdjustId?: string | null;
  useCache?: boolean;
  /** originalaus asset dydis (px), jei src yra sumažintas „proxy“ */
}

const cache = new Map<string, HTMLCanvasElement>();
function cacheGet(k: string) {
  const v = cache.get(k);
  if (v) {
    cache.delete(k);
    cache.set(k, v);
  }
  return v;
}
function cacheSet(k: string, v: HTMLCanvasElement) {
  cache.set(k, v);
  if (cache.size > 48) {
    const first = cache.keys().next().value;
    if (first !== undefined) cache.delete(first);
  }
}
export function clearRenderCache() {
  cache.clear();
}

function px(mm: number, off: number, s: number) {
  return Math.round((mm - off) * s);
}

export function pageSizePx(project: CollageProject, o: RenderOpts) {
  const offX = o.offsetX ?? 0;
  const offY = o.offsetY ?? 0;
  void offX;
  void offY;
  return {
    w: Math.round(project.page.widthMm * o.pxPerMm),
    h: Math.round(project.page.heightMm * o.pxPerMm),
  };
}

export function renderBackground(
  ctx: CanvasRenderingContext2D,
  project: CollageProject,
  o: RenderOpts,
  getImage: (id: string) => Src | undefined
) {
  const s = o.pxPerMm;
  const ox = o.offsetX ?? 0;
  const oy = o.offsetY ?? 0;
  const { page, bg } = project;
  const x0 = px(0, ox, s);
  const y0 = px(0, oy, s);
  const W = Math.round(page.widthMm * s);
  const H = Math.round(page.heightMm * s);

  ctx.save();
  ctx.fillStyle = bg.color;
  ctx.fillRect(x0, y0, W, H);
  if (bg.mode === "gradient") {
    const a = (bg.gradient.angle * Math.PI) / 180;
    const dx = Math.sin(a);
    const dy = -Math.cos(a);
    const L = Math.abs(W * dx) + Math.abs(H * dy);
    const cx = x0 + W / 2;
    const cy = y0 + H / 2;
    const g = ctx.createLinearGradient(cx - (dx * L) / 2, cy - (dy * L) / 2, cx + (dx * L) / 2, cy + (dy * L) / 2);
    g.addColorStop(0, bg.gradient.from);
    g.addColorStop(1, bg.gradient.to);
    ctx.globalAlpha = bg.opacity;
    ctx.fillStyle = g;
    ctx.fillRect(x0, y0, W, H);
  } else if (bg.mode === "image" && bg.imageAssetId) {
    const img = getImage(bg.imageAssetId);
    if (img) {
      const sc = Math.max(W / img.width, H / img.height) * bg.imageScale;
      const dw = img.width * sc;
      const dh = img.height * sc;
      const dx = x0 + (W - dw) * bg.imageX;
      const dy = y0 + (H - dh) * bg.imageY;
      ctx.globalAlpha = bg.opacity;
      ctx.beginPath();
      ctx.rect(x0, y0, W, H);
      ctx.clip();
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, dx, dy, dw, dh);
    }
  }
  ctx.restore();

  // paraštės užpildas
  if (bg.marginFill) {
    const c = contentRect(page);
    const f = page.frameMm;
    ctx.save();
    ctx.fillStyle = bg.marginFill;
    ctx.beginPath();
    ctx.rect(px(f, ox, s), px(f, oy, s), px(page.widthMm - f, ox, s) - px(f, ox, s), px(page.heightMm - f, oy, s) - px(f, oy, s));
    ctx.rect(px(c.x, ox, s), px(c.y, oy, s), px(c.x + c.w, ox, s) - px(c.x, ox, s), px(c.y + c.h, oy, s) - px(c.y, oy, s));
    ctx.fill("evenodd");
    ctx.restore();
  }
}

export function renderFrame(ctx: CanvasRenderingContext2D, project: CollageProject, o: RenderOpts) {
  const { page } = project;
  if (page.frameMm <= 0) return;
  const s = o.pxPerMm;
  const ox = o.offsetX ?? 0;
  const oy = o.offsetY ?? 0;
  const f = page.frameMm;
  const X0 = px(0, ox, s);
  const Y0 = px(0, oy, s);
  const X1 = px(page.widthMm, ox, s);
  const Y1 = px(page.heightMm, oy, s);
  const ix0 = px(f, ox, s);
  const iy0 = px(f, oy, s);
  const ix1 = px(page.widthMm - f, ox, s);
  const iy1 = px(page.heightMm - f, oy, s);
  ctx.save();
  ctx.fillStyle = page.frameColor;
  ctx.beginPath();
  ctx.rect(X0, Y0, X1 - X0, Y1 - Y0);
  ctx.rect(ix0, iy0, ix1 - ix0, iy1 - iy0);
  ctx.fill("evenodd");
  ctx.restore();
}

export function renderItem(
  ctx: CanvasRenderingContext2D,
  project: CollageProject,
  item: CollageItem,
  img: Src | undefined,
  /** pilna šaltinio raiška (px) – nuotraukos išdėstymui */
  fullW: number,
  fullH: number,
  o: RenderOpts
) {
  if (item.hidden) return;
  const s = o.pxPerMm;
  const ox = o.offsetX ?? 0;
  const oy = o.offsetY ?? 0;
  const cell = cellRectMm(item.slot, project.page);
  const x0 = px(cell.x, ox, s);
  const y0 = px(cell.y, oy, s);
  const x1 = px(cell.x + cell.w, ox, s);
  const y1 = px(cell.y + cell.h, oy, s);
  const cw = Math.max(1, x1 - x0);
  const ch = Math.max(1, y1 - y0);

  const bmm = itemBorderMm(item, project.page);
  const bpx = Math.min(Math.round(bmm * s), Math.floor(Math.min(cw, ch) / 2) - 1);
  if (bpx > 0) {
    ctx.fillStyle = itemBorderColor(item, project.page);
    ctx.fillRect(x0, y0, cw, ch);
  }
  const ix = x0 + Math.max(0, bpx);
  const iy = y0 + Math.max(0, bpx);
  const iw = cw - Math.max(0, bpx) * 2;
  const ih = ch - Math.max(0, bpx) * 2;
  if (iw < 1 || ih < 1) return;

  if (!img) {
    ctx.fillStyle = "#d8dce2";
    ctx.fillRect(ix, iy, iw, ih);
    return;
  }

  const adj = o.bypassAdjustId === item.id ? null : item.adjust;
  const hasAdj = adj && !isDefaultAdjust(adj);
  const dest = { x: ix, y: iy, w: iw, h: ih };

  const draw = (c: CanvasRenderingContext2D, d: { x: number; y: number; w: number; h: number }) => {
    const L = coverLayout(fullW, fullH, d, item.crop);
    c.save();
    c.beginPath();
    c.rect(d.x, d.y, d.w, d.h);
    c.clip();
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = "high";
    c.translate(L.dx + L.dw / 2, L.dy + L.dh / 2);
    c.rotate((item.crop.rot * Math.PI) / 2);
    const w = L.odd ? L.dh : L.dw;
    const h = L.odd ? L.dw : L.dh;
    c.drawImage(img, -w / 2, -h / 2, w, h);
    c.restore();
  };

  if (!hasAdj) {
    draw(ctx, dest);
    return;
  }

  const key = `${item.assetId}|${iw}x${ih}|${JSON.stringify(item.crop)}|${JSON.stringify(adj)}`;
  let off = o.useCache ? cacheGet(key) : undefined;
  if (!off) {
    off = document.createElement("canvas");
    off.width = iw;
    off.height = ih;
    const octx = off.getContext("2d", { willReadFrequently: true })!;
    draw(octx, { x: 0, y: 0, w: iw, h: ih });
    const data = octx.getImageData(0, 0, iw, ih);
    applyAdjustments(data, adj!);
    octx.putImageData(data, 0, 0);
    if (o.useCache) cacheSet(key, off);
  }
  ctx.drawImage(off, ix, iy);
}

export interface PreviewAssets {
  get: (id: string) => { proxy: Src; width: number; height: number } | undefined;
}

/** Sinchroninis pilnas piešimas (peržiūrai, miniatiūroms). */
export function renderCollage(
  ctx: CanvasRenderingContext2D,
  project: CollageProject,
  o: RenderOpts,
  assets: PreviewAssets
) {
  if (o.includeBackground !== false) {
    renderBackground(ctx, project, o, (id) => assets.get(id)?.proxy);
  }
  for (const item of project.items) {
    const a = assets.get(item.assetId);
    renderItem(ctx, project, item, a?.proxy, a?.width ?? 1, a?.height ?? 1, o);
  }
  renderFrame(ctx, project, o);
}
