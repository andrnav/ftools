// Automatinis koliažo išdėstymas: generuoja kelis skirtingus variantus pagal nuotraukų skaičių, proporcijas ir formatą.
import type { Rect } from "./types";
import { clamp } from "@/lib/units";

export interface LayoutVariant {
  id: string;
  name: string;
  group: string;
  cells: Rect[]; // sudengia vienetinį kvadratą [0,1]x[0,1]
  /** true: langeliai jau sudėlioti pagal nuotraukų eilę (nereikia perskirstyti) */
  ordered: boolean;
}

const R = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sub(region: Rect, r: Rect): Rect {
  return R(region.x + r.x * region.w, region.y + r.y * region.h, r.w * region.w, r.h * region.h);
}

interface GridInfo {
  cols: number;
  rows: number;
  score: number;
}

function gridCandidates(count: number, regionAspect: number, avg: number, emptyPenalty = 0.35): GridInfo[] {
  const out: GridInfo[] = [];
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    const cellAspect = (regionAspect * rows) / cols;
    const score = Math.abs(Math.log(cellAspect / avg)) + (emptyPenalty * (cols * rows - count)) / count;
    out.push({ cols, rows, score });
  }
  return out.sort((a, b) => a.score - b.score);
}

function gridFrom(count: number, rows: number, region: Rect): Rect[] {
  const base = Math.floor(count / rows);
  const rem = count % rows;
  const cells: Rect[] = [];
  for (let r = 0; r < rows; r++) {
    const rc = base + (r < rem ? 1 : 0);
    for (let c = 0; c < rc; c++) {
      cells.push(R(region.x + (region.w * c) / rc, region.y + (region.h * r) / rows, region.w / rc, region.h / rows));
    }
  }
  return cells;
}

function gridCells(count: number, region: Rect, regionAspect: number, avg: number): Rect[] {
  if (count <= 0) return [];
  const best = gridCandidates(count, regionAspect, avg)[0];
  return gridFrom(count, best.rows, region);
}

function groupBalanced(a: number[], k: number): number[][] {
  const n = a.length;
  const total = a.reduce((s, v) => s + v, 0);
  const groups: number[][] = [];
  let i = 0;
  let cum = 0;
  for (let r = 0; r < k; r++) {
    const g: number[] = [];
    if (r === k - 1) {
      while (i < n) g.push(i++);
    } else {
      const target = (total * (r + 1)) / k;
      const maxEnd = n - (k - 1 - r);
      while (i < maxEnd && (g.length === 0 || Math.abs(cum + a[i] - target) < Math.abs(cum - target))) {
        cum += a[i];
        g.push(i++);
      }
    }
    groups.push(g);
  }
  return groups;
}

function transpose(c: Rect): Rect {
  return R(c.y, c.x, c.h, c.w);
}

function justifiedRows(aspects: number[], C: number, k: number, equalHeights: boolean): { cells: Rect[]; score: number } {
  const groups = groupBalanced(aspects, k);
  const sums = groups.map((g) => g.reduce((s, i) => s + aspects[i], 0));
  const natural = sums.map((A) => C / A);
  const natTotal = natural.reduce((s, v) => s + v, 0);
  const hs = equalHeights ? sums.map(() => 1 / k) : natural.map((v) => v / natTotal);
  const cells: Rect[] = new Array(aspects.length);
  let y = 0;
  groups.forEach((g, r) => {
    let x = 0;
    g.forEach((i) => {
      const w = aspects[i] / sums[r];
      cells[i] = R(x, y, w, hs[r]);
      x += w;
    });
    y += hs[r];
  });
  // iškraipymo įvertis: kiek langelių proporcijos skiriasi nuo nuotraukų
  let score = 0;
  cells.forEach((c, i) => {
    score += Math.abs(Math.log(((c.w * C) / c.h) / aspects[i]));
  });
  return { cells, score: score / aspects.length };
}

function areaStats(cells: Rect[], C: number) {
  const areas = cells.map((c) => c.w * c.h);
  const mean = areas.reduce((s, v) => s + v, 0) / areas.length;
  const sd = Math.sqrt(areas.reduce((s, v) => s + (v - mean) ** 2, 0) / areas.length);
  let maxAsp = 1;
  for (const c of cells) {
    const a = (c.w * C) / c.h;
    maxAsp = Math.max(maxAsp, a, 1 / a);
  }
  return { cv: sd / mean, maxAsp };
}

function randGuillotine(n: number, C: number, rnd: () => number, lo: number, hi: number): Rect[] {
  const out: Rect[] = [];
  const rec = (r: Rect, count: number) => {
    if (count === 1) {
      out.push(r);
      return;
    }
    const phys = (r.w * C) / r.h;
    const vertical = phys > 1 ? rnd() < 0.8 : rnd() < 0.2;
    const k1 = clamp(Math.round(count * (0.25 + rnd() * 0.5)), 1, count - 1);
    const ratio = clamp(k1 / count + (rnd() - 0.5) * 0.24, lo, hi);
    if (vertical) {
      rec(R(r.x, r.y, r.w * ratio, r.h), k1);
      rec(R(r.x + r.w * ratio, r.y, r.w * (1 - ratio), r.h), count - k1);
    } else {
      rec(R(r.x, r.y, r.w, r.h * ratio), k1);
      rec(R(r.x, r.y + r.h * ratio, r.w, r.h * (1 - ratio)), count - k1);
    }
  };
  rec(R(0, 0, 1, 1), n);
  return out;
}

function squareMosaic(n: number, C: number): Rect[] | null {
  let best: { cells: Rect[]; score: number } | null = null;
  for (let cols = 2; cols <= 7; cols++) {
    for (let rows = 2; rows <= 9; rows++) {
      const cellAspect = (C * rows) / cols;
      const asp = Math.abs(Math.log(cellAspect));
      if (asp > 0.45) continue;
      // laisvi langeliai (be 2x2 hero kampe)
      const rowsFree: { start: number; len: number }[] = [];
      for (let r = 0; r < rows; r++) rowsFree.push(r < 2 ? { start: 2, len: cols - 2 } : { start: 0, len: cols });
      let remaining = n - 1;
      const picked: number[] = [];
      let ok = true;
      for (let r = 0; r < rows; r++) {
        const take = Math.min(rowsFree[r].len, remaining);
        picked.push(take);
        remaining -= take;
        if (take === 0 && rowsFree[r].len > 0) ok = false;
      }
      if (!ok || remaining !== 0) continue;
      const cells: Rect[] = [R(0, 0, 2 / cols, 2 / rows)];
      for (let r = 0; r < rows; r++) {
        const m = picked[r];
        if (m === 0) continue;
        const { start, len } = rowsFree[r];
        const x0 = start / cols;
        const wSeg = len / cols;
        for (let c = 0; c < m; c++) cells.push(R(x0 + (wSeg * c) / m, r / rows, wSeg / m, 1 / rows));
      }
      const stretched = picked.reduce((s, m, r) => s + (m > 0 && m < rowsFree[r].len ? 1 : 0), 0);
      const score = asp + stretched * 0.15;
      if (!best || score < best.score) best = { cells, score };
    }
  }
  return best ? best.cells : null;
}

function signature(cells: Rect[]): string {
  return cells
    .map((c) => [c.x, c.y, c.w, c.h].map((v) => v.toFixed(2)).join(","))
    .sort()
    .join("|");
}

export function generateVariants(aspects: number[], C: number, seed: number): LayoutVariant[] {
  const n = aspects.length;
  if (n === 0) return [];
  const avg = Math.exp(aspects.reduce((s, a) => s + Math.log(a), 0) / n);
  const list: LayoutVariant[] = [];
  const add = (id: string, name: string, group: string, cells: Rect[], ordered = false) => {
    if (cells.length !== n) return;
    list.push({ id, name, group, cells, ordered });
  };

  if (n === 1) {
    add("single", "Viena nuotrauka", "Tinklelis", [R(0, 0, 1, 1)]);
    return list;
  }

  // 1. Vienodo dydžio tinkleliai
  const grids = gridCandidates(n, C, avg).slice(0, 3);
  grids.forEach((g, i) => {
    add(`grid-${g.cols}x${g.rows}`, `Tinklelis ${g.cols}×${g.rows}`, "Vienodas tinklelis", gridFrom(n, g.rows, R(0, 0, 1, 1)));
    void i;
  });

  // 2. Viena didelė + mažesnės
  if (n >= 3) {
    const ratio = n <= 4 ? 0.62 : n <= 7 ? 0.56 : 0.5;
    const mkLeft = (flip: boolean) => {
      const heroR = flip ? R(1 - ratio, 0, ratio, 1) : R(0, 0, ratio, 1);
      const rest = flip ? R(0, 0, 1 - ratio, 1) : R(ratio, 0, 1 - ratio, 1);
      return [heroR, ...gridCells(n - 1, rest, C * (1 - ratio), avg)];
    };
    const mkTop = (flip: boolean) => {
      const heroR = flip ? R(0, 1 - ratio, 1, ratio) : R(0, 0, 1, ratio);
      const rest = flip ? R(0, 0, 1, 1 - ratio) : R(0, ratio, 1, 1 - ratio);
      return [heroR, ...gridCells(n - 1, rest, C / (1 - ratio), avg)];
    };
    if (C >= 1) {
      add("hero-left", "Didelė kairėje", "Viena didelė", mkLeft(false));
      add("hero-top", "Didelė viršuje", "Viena didelė", mkTop(false));
      add("hero-right", "Didelė dešinėje", "Viena didelė", mkLeft(true));
    } else {
      add("hero-top", "Didelė viršuje", "Viena didelė", mkTop(false));
      add("hero-bottom", "Didelė apačioje", "Viena didelė", mkTop(true));
      add("hero-left", "Didelė kairėje", "Viena didelė", mkLeft(false));
    }
    if (n - 1 <= 6) {
      if (C >= 1) {
        const hw = 0.72;
        add("hero-strip-v", "Didelė + juosta", "Viena didelė", [R(0, 0, hw, 1), ...gridFrom(n - 1, n - 1, R(hw, 0, 1 - hw, 1))]);
      } else {
        const hh = 0.72;
        const strip: Rect[] = [];
        for (let i = 0; i < n - 1; i++) strip.push(R(i / (n - 1), hh, 1 / (n - 1), 1 - hh));
        add("hero-strip-h", "Didelė + juosta", "Viena didelė", [R(0, 0, 1, hh), ...strip]);
      }
    }
  }

  // 3. Dvi didelės + mažesnės
  if (n >= 3) {
    const topH = n === 3 ? 0.62 : 0.55;
    add("two-top", "Dvi didelės viršuje", "Dvi didelės", [
      R(0, 0, 0.5, topH),
      R(0.5, 0, 0.5, topH),
      ...gridCells(n - 2, R(0, topH, 1, 1 - topH), C / (1 - topH), avg),
    ]);
    const lw = 0.6;
    add("two-left", "Dvi didelės kairėje", "Dvi didelės", [
      R(0, 0, lw, 0.5),
      R(0, 0.5, lw, 0.5),
      ...gridCells(n - 2, R(lw, 0, 1 - lw, 1), C * (1 - lw), avg),
    ]);
  }

  // 4. Pagal nuotraukų proporcijas (eilutės / stulpeliai) – horizontalios ir vertikalios kompozicijos
  const kMax = Math.min(n, 5);
  const rowsOpts: { k: number; cells: Rect[]; score: number }[] = [];
  for (let k = 1; k <= kMax; k++) {
    const jr = justifiedRows(aspects, C, k, false);
    rowsOpts.push({ k, ...jr });
  }
  rowsOpts.sort((a, b) => a.score - b.score);
  rowsOpts.slice(0, 2).forEach((o) => add(`just-rows-${o.k}`, `Eilutės (${o.k})`, "Horizontalios kompozicijos", o.cells, true));
  const colsOpts: { k: number; cells: Rect[]; score: number }[] = [];
  for (let k = 1; k <= kMax; k++) {
    const jr = justifiedRows(aspects.map((a) => 1 / a), 1 / C, k, false);
    colsOpts.push({ k, cells: jr.cells.map(transpose), score: jr.score });
  }
  colsOpts.sort((a, b) => a.score - b.score);
  colsOpts.slice(0, 2).forEach((o) => add(`just-cols-${o.k}`, `Stulpeliai (${o.k})`, "Vertikalios kompozicijos", o.cells, true));
  if (n >= 3) {
    const k = n >= 6 ? 3 : 2;
    add(`band-h-${k}`, `Horizontalios juostos`, "Horizontalios kompozicijos", justifiedRows(aspects, C, k, true).cells, true);
    const bv = justifiedRows(aspects.map((a) => 1 / a), 1 / C, k, true).cells.map(transpose);
    add(`band-v-${k}`, `Vertikalios juostos`, "Vertikalios kompozicijos", bv, true);
  }

  // 5. Kvadratinės kompozicijos
  const sq = gridCandidates(n, C, 1, 0.9)[0];
  add(`squares-${sq.cols}x${sq.rows}`, "Kvadratų tinklelis", "Kvadratai", gridFrom(n, sq.rows, R(0, 0, 1, 1)));
  if (n >= 3) {
    const m = squareMosaic(n, C);
    if (m) add("square-mosaic", "Kvadratų mozaika", "Kvadratai", m);
  }

  // 6. Atsitiktiniai / asimetriniai / kūrybiniai (priklauso nuo seed)
  if (n >= 2) {
    const pool = (lo: number, hi: number) => {
      const res: { cells: Rect[]; cv: number; maxAsp: number }[] = [];
      for (let i = 0; i < 80; i++) {
        const rnd = mulberry32(seed * 7919 + i * 104729 + n);
        const cells = randGuillotine(n, C, rnd, lo, hi);
        res.push({ cells, ...areaStats(cells, C) });
      }
      return res;
    };
    const p1 = pool(0.3, 0.7);
    const asym = p1.filter((p) => p.maxAsp <= 3.2).sort((a, b) => b.cv - a.cv)[0];
    if (asym) add("asym", "Asimetrinis", "Asimetriniai", asym.cells);
    const rects = p1
      .filter((p) => p.maxAsp <= 2.4)
      .sort((a, b) => Math.abs(a.cv - 0.3) - Math.abs(b.cv - 0.3))[0];
    if (rects) add("rects", "Įvairūs stačiakampiai", "Stačiakampiai", rects.cells);
    const p2 = pool(0.18, 0.82);
    const creative = p2
      .filter((p) => p.maxAsp <= 4.5)
      .sort((a, b) => b.cv - a.cv)
      .slice(0, 3);
    creative.forEach((c, i) => add(`creative-${i}`, `Kūrybinis ${i + 1}`, "Kūrybiniai", c.cells));
  }

  // pašaliname dublikatus
  const seen = new Set<string>();
  return list.filter((v) => {
    const s = signature(v.cells);
    if (seen.has(s)) return false;
    seen.add(s);
    return true;
  });
}

/** Nuotraukų priskyrimas langeliams. Grąžina slotus pagal nuotraukų indeksą. */
export function assignSlots(variant: LayoutVariant, aspects: number[], C: number, smart: boolean): Rect[] {
  if (variant.ordered) return variant.cells.map((c) => ({ ...c }));
  const cells = variant.cells;
  const idx = cells.map((_, i) => i);
  const bucket = (c: Rect) => Math.round(Math.log(c.w * c.h) / Math.log(1.08));
  idx.sort((a, b) => {
    const ba = bucket(cells[a]);
    const bb = bucket(cells[b]);
    if (ba !== bb) return bb - ba;
    const dy = cells[a].y - cells[b].y;
    if (Math.abs(dy) > 0.02) return dy;
    return cells[a].x - cells[b].x;
  });
  const out: Rect[] = new Array(cells.length);
  if (!smart) {
    idx.forEach((ci, photo) => (out[photo] = { ...cells[ci] }));
    return out;
  }
  const used = new Set<number>();
  for (const ci of idx) {
    const cAsp = (cells[ci].w * C) / cells[ci].h;
    let best = -1;
    let bestCost = Infinity;
    for (let p = 0; p < aspects.length; p++) {
      if (used.has(p)) continue;
      const cost = Math.abs(Math.log(aspects[p] / cAsp));
      if (cost < bestCost - 1e-9) {
        bestCost = cost;
        best = p;
      }
    }
    used.add(best);
    out[best] = { ...cells[ci] };
  }
  return out;
}

/** Naujo langelio įterpimas: padalina didžiausią langelį pusiau. */
export function insertSlot(slots: Rect[], C: number): { slots: Rect[]; created: Rect } {
  if (slots.length === 0) {
    const created = R(0, 0, 1, 1);
    return { slots: [], created };
  }
  let bi = 0;
  let ba = -1;
  slots.forEach((s, i) => {
    const a = s.w * s.h;
    if (a > ba) {
      ba = a;
      bi = i;
    }
  });
  const s = slots[bi];
  const next = slots.map((r) => ({ ...r }));
  const vertical = (s.w * C) / s.h >= 1;
  let created: Rect;
  if (vertical) {
    next[bi] = R(s.x, s.y, s.w / 2, s.h);
    created = R(s.x + s.w / 2, s.y, s.w / 2, s.h);
  } else {
    next[bi] = R(s.x, s.y, s.w, s.h / 2);
    created = R(s.x, s.y + s.h / 2, s.w, s.h / 2);
  }
  return { slots: next, created };
}

const E = 1e-3;
/** Pašalinus langelį, mėginama jo vietą užimti kaimynu (išsaugo kompoziciją). */
export function slotAfterRemoval(removed: Rect, others: Rect[]): Rect[] {
  const next = others.map((r) => ({ ...r }));
  let bi = -1;
  let ba = Infinity;
  next.forEach((s, i) => {
    const sameRows = Math.abs(s.y - removed.y) < E && Math.abs(s.h - removed.h) < E;
    const sameCols = Math.abs(s.x - removed.x) < E && Math.abs(s.w - removed.w) < E;
    const touchX = Math.abs(s.x + s.w - removed.x) < E || Math.abs(removed.x + removed.w - s.x) < E;
    const touchY = Math.abs(s.y + s.h - removed.y) < E || Math.abs(removed.y + removed.h - s.y) < E;
    if ((sameRows && touchX) || (sameCols && touchY)) {
      const a = s.w * s.h;
      if (a < ba) {
        ba = a;
        bi = i;
      }
    }
  });
  if (bi >= 0) {
    const s = next[bi];
    const x0 = Math.min(s.x, removed.x);
    const y0 = Math.min(s.y, removed.y);
    const x1 = Math.max(s.x + s.w, removed.x + removed.w);
    const y1 = Math.max(s.y + s.h, removed.y + removed.h);
    next[bi] = R(x0, y0, x1 - x0, y1 - y0);
  }
  return next;
}
