import type { CollageItem, CropState, PageSettings, Rect } from "./types";
import { MM_PER_INCH } from "@/lib/units";

/** Turinio zona (mm) puslapio koordinatėse: puslapis atėmus rėmelį ir paraštę. */
export function contentRect(page: PageSettings): Rect {
  const inset = page.frameMm + page.marginMm;
  return {
    x: inset,
    y: inset,
    w: Math.max(1, page.widthMm - inset * 2),
    h: Math.max(1, page.heightMm - inset * 2),
  };
}

export function contentAspect(page: PageSettings): number {
  const c = contentRect(page);
  return c.w / c.h;
}

const EPS = 1e-3;

/**
 * Langelio stačiakampis (mm) puslapio koordinatėse.
 * Tarpas tarp nuotraukų = page.gapMm: kiekviena vidinė kraštinė traukiama gap/2.
 */
export function cellRectMm(slot: Rect, page: PageSettings): Rect {
  const c = contentRect(page);
  const g = page.gapMm / 2;
  const l = slot.x < EPS ? 0 : g;
  const t = slot.y < EPS ? 0 : g;
  const r = slot.x + slot.w > 1 - EPS ? 0 : g;
  const b = slot.y + slot.h > 1 - EPS ? 0 : g;
  const x = c.x + slot.x * c.w + l;
  const y = c.y + slot.y * c.h + t;
  const w = Math.max(0.5, slot.w * c.w - l - r);
  const h = Math.max(0.5, slot.h * c.h - t - b);
  return { x, y, w, h };
}

export function itemBorderMm(item: CollageItem, page: PageSettings): number {
  return item.border ? item.border.mm : page.borderMm;
}
export function itemBorderColor(item: CollageItem, page: PageSettings): string {
  return item.border ? item.border.color : page.borderColor;
}

/** Nuotraukos „cover“ išdėstymas langelyje. */
export function coverLayout(iw: number, ih: number, dest: Rect, crop: CropState) {
  const odd = crop.rot % 2 === 1;
  const sw = odd ? ih : iw;
  const sh = odd ? iw : ih;
  const s = Math.max(dest.w / sw, dest.h / sh) * crop.zoom;
  const dw = sw * s;
  const dh = sh * s;
  const dx = dest.x + (dest.w - dw) * crop.px;
  const dy = dest.y + (dest.h - dh) * crop.py;
  return { s, dw, dh, dx, dy, odd };
}

/** Faktinė nuotraukos raiška (DPI) langelyje – kiek šaltinio taškų tenka vienam coliui. */
export function effectiveDpi(iw: number, ih: number, item: CollageItem, page: PageSettings): number {
  const cell = cellRectMm(item.slot, page);
  const bm = itemBorderMm(item, page);
  const inner = { x: 0, y: 0, w: Math.max(0.5, cell.w - bm * 2), h: Math.max(0.5, cell.h - bm * 2) };
  const { s } = coverLayout(iw, ih, inner, item.crop); // mm per šaltinio pikselį
  return (1 / s) * MM_PER_INCH;
}

export function slotArea(r: Rect): number {
  return r.w * r.h;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w - EPS && b.x < a.x + a.w - EPS && a.y < b.y + b.h - EPS && b.y < a.y + a.h - EPS;
}
