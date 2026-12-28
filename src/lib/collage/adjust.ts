// Nedestruktyvios korekcijos taikomos tik langelio piešimo metu (originalas nekeičiamas).
import type { Adjustments, FilterId } from "./types";

type M = [number, number, number, number, number, number, number, number, number, number, number, number];

const LUM = [0.299, 0.587, 0.114];
function satMatrix(s: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) out.push(LUM[j] * (1 - s) + (i === j ? s : 0));
    out.push(0);
  }
  return out;
}
const SEPIA: M = [0.393, 0.769, 0.189, 0, 0.349, 0.686, 0.168, 0, 0.272, 0.534, 0.131, 0];

function mix(a: M, b: M, t: number): M {
  return a.map((v, i) => v * (1 - t) + b[i] * t) as M;
}
const IDENT: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

export const FILTER_LABELS: Record<FilterId, string> = {
  none: "Be filtro",
  sepia: "Sepija",
  warm: "Šilta",
  cool: "Šalta",
  vintage: "Vintažas",
  vivid: "Ryški",
  matte: "Matinė",
  rose: "Rožinė",
  forest: "Žalsva",
  ocean: "Mėlyna",
};

function filterMatrix(f: FilterId): M | null {
  switch (f) {
    case "sepia":
      return SEPIA;
    case "warm":
      return [1.1, 0, 0, 4, 0, 1.0, 0, 0, 0, 0, 0.88, -4];
    case "cool":
      return [0.9, 0, 0, -4, 0, 1.0, 0, 0, 0, 0, 1.1, 6];
    case "vintage": {
      const m = mix(IDENT, SEPIA, 0.45);
      return m.map((v, i) => (i % 4 === 3 ? v : v * 0.9)).map((v, i) => (i % 4 === 3 ? 22 : v)) as M;
    }
    case "vivid": {
      const s = satMatrix(1.5);
      return s.map((v, i) => (i % 4 === 3 ? -6 : v * 1.06)) as M;
    }
    case "matte":
      return [0.84, 0, 0, 26, 0, 0.84, 0, 26, 0, 0, 0.84, 28];
    case "rose":
      return [1.06, 0.02, 0, 8, 0, 0.94, 0.02, 0, 0.02, 0, 1.04, 8];
    case "forest":
      return [0.92, 0.06, 0, 0, 0, 1.04, 0, 4, 0, 0.04, 0.92, 0];
    case "ocean":
      return [0.88, 0, 0.04, 0, 0, 0.98, 0.06, 0, 0, 0, 1.12, 6];
    default:
      return null;
  }
}

/** Taiko korekcijas ImageData objektui vietoje. */
export function applyAdjustments(img: ImageData, a: Adjustments): void {
  const d = img.data;
  const n = d.length;
  const exp = Math.pow(2, a.exposure / 50);
  const br = a.brightness * 1.6;
  const c = a.contrast * 2.55;
  const cf = (259 * (c + 255)) / (255 * (259 - c));
  const hasContrast = a.contrast !== 0;
  const sat = 1 + a.saturation / 100;
  const temp = a.temperature * 0.35;
  const tint = a.tint * 0.25;
  const fm = a.filter !== "none" && a.filterStrength > 0 ? filterMatrix(a.filter) : null;
  const fk = a.filterStrength / 100;
  const mono = a.mono;

  for (let i = 0; i < n; i += 4) {
    let r = d[i] * exp + br;
    let g = d[i + 1] * exp + br;
    let b = d[i + 2] * exp + br;
    if (hasContrast) {
      r = (r - 128) * cf + 128;
      g = (g - 128) * cf + 128;
      b = (b - 128) * cf + 128;
    }
    if (temp !== 0 || tint !== 0) {
      r += temp + tint * 0.5;
      b += -temp + tint * 0.5;
      g -= tint;
    }
    if (sat !== 1) {
      const l = LUM[0] * r + LUM[1] * g + LUM[2] * b;
      r = l + (r - l) * sat;
      g = l + (g - l) * sat;
      b = l + (b - l) * sat;
    }
    if (fm) {
      const fr = fm[0] * r + fm[1] * g + fm[2] * b + fm[3];
      const fg = fm[4] * r + fm[5] * g + fm[6] * b + fm[7];
      const fb = fm[8] * r + fm[9] * g + fm[10] * b + fm[11];
      r = r + (fr - r) * fk;
      g = g + (fg - g) * fk;
      b = b + (fb - b) * fk;
    }
    if (mono !== "none") {
      let l = LUM[0] * r + LUM[1] * g + LUM[2] * b;
      if (mono === "bw") l = (l - 128) * 1.28 + 128;
      r = g = b = l;
    }
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }

  if (a.sharpen > 0) sharpen(img, (a.sharpen / 100) * 1.6);
}

function sharpen(img: ImageData, amount: number): void {
  const { width: w, height: h, data } = img;
  if (w < 3 || h < 3) return;
  const src = new Uint8ClampedArray(data);
  const stride = w * 4;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * stride + x * 4;
      for (let k = 0; k < 3; k++) {
        const c = src[p + k];
        const blur =
          (src[p + k - 4] + src[p + k + 4] + src[p + k - stride] + src[p + k + stride] + c * 4) / 8;
        data[p + k] = c + (c - blur) * amount * 2;
      }
    }
  }
}
