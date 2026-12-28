// Spalvų analizė iš įkeltų nuotraukų ir derančių fono / paraščių spalvų pasiūlymai.

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const f = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(f, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}
export function mixHex(a: string, b: string, t: number): string {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export interface ColorAnalysis {
  dominant: string[];
  average: string;
}

export function analyzeColors(sources: HTMLCanvasElement[]): ColorAnalysis | null {
  if (!sources.length) return null;
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  let tr = 0;
  let tg = 0;
  let tb = 0;
  let total = 0;
  const c = document.createElement("canvas");
  const S = 40;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  for (const src of sources) {
    const sc = S / Math.max(src.width, src.height);
    c.width = Math.max(1, Math.round(src.width * sc));
    c.height = Math.max(1, Math.round(src.height * sc));
    ctx.drawImage(src, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      tr += r;
      tg += g;
      tb += b;
      total++;
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const sat = mx === 0 ? 0 : (mx - mn) / mx;
      const w = 0.5 + sat; // teikiame pirmenybę spalvingesnėms zonoms
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const e = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
      e.n += w;
      e.r += r * w;
      e.g += g * w;
      e.b += b * w;
      buckets.set(key, e);
    }
  }
  const sorted = [...buckets.values()].sort((a, b) => b.n - a.n);
  const picked: [number, number, number][] = [];
  for (const e of sorted) {
    const col: [number, number, number] = [e.r / e.n, e.g / e.n, e.b / e.n];
    if (picked.every((p) => Math.hypot(p[0] - col[0], p[1] - col[1], p[2] - col[2]) > 60)) picked.push(col);
    if (picked.length >= 5) break;
  }
  return {
    dominant: picked.map((p) => rgbToHex(p[0], p[1], p[2])),
    average: rgbToHex(tr / total, tg / total, tb / total),
  };
}

export interface PaletteSuggestion {
  name: string;
  bg: string;
  margin: string | null;
}

export function suggestPalettes(a: ColorAnalysis | null): PaletteSuggestion[] {
  const base: PaletteSuggestion[] = [
    { name: "Klasikinė balta", bg: "#ffffff", margin: null },
    { name: "Juoda galerija", bg: "#0e0e10", margin: null },
  ];
  if (!a) return base;
  const out: PaletteSuggestion[] = [];
  const d0 = a.dominant[0] ?? a.average;
  const d1 = a.dominant[1] ?? d0;
  out.push({ name: "Švelnus atspalvis", bg: mixHex(d0, "#ffffff", 0.88), margin: null });
  out.push({ name: "Balta + spalvotas tarpas", bg: mixHex(d0, "#ffffff", 0.78), margin: "#ffffff" });
  out.push({ name: "Gili tamsa", bg: mixHex(d0, "#000000", 0.78), margin: null });
  out.push({ name: "Vidutinė spalva", bg: mixHex(a.average, "#ffffff", 0.55), margin: null });
  out.push({ name: "Antra akcento spalva", bg: mixHex(d1, "#ffffff", 0.82), margin: mixHex(d1, "#ffffff", 0.94) });
  out.push({ name: "Tamsi su šviesia paraštė", bg: mixHex(d1, "#000000", 0.72), margin: mixHex(d0, "#ffffff", 0.92) });
  return [...out, ...base];
}
