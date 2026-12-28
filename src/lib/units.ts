import type { Unit } from "@/lib/collage/types";

export const MM_PER_INCH = 25.4;

export function mmToUnit(mm: number, unit: Unit): number {
  return unit === "cm" ? mm / 10 : mm;
}
export function unitToMm(v: number, unit: Unit): number {
  return unit === "cm" ? v * 10 : v;
}
export function fmtUnit(mm: number, unit: Unit): string {
  const v = mmToUnit(mm, unit);
  const d = unit === "cm" ? 2 : 1;
  return `${parseFloat(v.toFixed(d))} ${unit}`;
}
export function mmToPx(mm: number, dpi: number): number {
  return Math.round((mm / MM_PER_INCH) * dpi);
}
export function fmtBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / 1024 / 1024).toFixed(1)} MB`;
  return `${(b / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export interface SizePreset {
  label: string;
  w: number; // mm
  h: number; // mm (portrait orientation: w <= h)
}

export const SIZE_PRESETS: SizePreset[] = [
  { label: "10 × 15 cm", w: 100, h: 150 },
  { label: "13 × 18 cm", w: 130, h: 180 },
  { label: "15 × 21 cm", w: 150, h: 210 },
  { label: "20 × 30 cm", w: 200, h: 300 },
  { label: "A4 (21 × 29,7)", w: 210, h: 297 },
  { label: "A3 (29,7 × 42)", w: 297, h: 420 },
  { label: "30 × 40 cm", w: 300, h: 400 },
  { label: "30 × 45 cm", w: 300, h: 450 },
  { label: "40 × 50 cm", w: 400, h: 500 },
  { label: "40 × 60 cm", w: 400, h: 600 },
  { label: "A2 (42 × 59,4)", w: 420, h: 594 },
  { label: "50 × 70 cm", w: 500, h: 700 },
  { label: "60 × 90 cm", w: 600, h: 900 },
  { label: "70 × 100 cm", w: 700, h: 1000 },
  { label: "20 × 20 cm", w: 200, h: 200 },
  { label: "30 × 30 cm", w: 300, h: 300 },
  { label: "50 × 50 cm", w: 500, h: 500 },
];

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function clamp(v: number, a: number, b: number): number {
  return Math.min(b, Math.max(a, v));
}
