export type Unit = "mm" | "cm";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type MonoMode = "none" | "grayscale" | "bw";
export type FilterId =
  | "none"
  | "sepia"
  | "warm"
  | "cool"
  | "vintage"
  | "vivid"
  | "matte"
  | "rose"
  | "forest"
  | "ocean";

export interface Adjustments {
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  exposure: number; // -100..100 (±2 EV)
  temperature: number; // -100..100
  tint: number; // -100..100
  mono: MonoMode;
  sharpen: number; // 0..100
  filter: FilterId;
  filterStrength: number; // 0..100
}

export const DEFAULT_ADJUST: Adjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  exposure: 0,
  temperature: 0,
  tint: 0,
  mono: "none",
  sharpen: 0,
  filter: "none",
  filterStrength: 100,
};

export function isDefaultAdjust(a: Adjustments): boolean {
  return (
    a.brightness === 0 &&
    a.contrast === 0 &&
    a.saturation === 0 &&
    a.exposure === 0 &&
    a.temperature === 0 &&
    a.tint === 0 &&
    a.mono === "none" &&
    a.sharpen === 0 &&
    (a.filter === "none" || a.filterStrength === 0)
  );
}

export interface CropState {
  zoom: number; // >= 1 (1 = "cover")
  px: number; // 0..1 horizontal anchor
  py: number; // 0..1 vertical anchor
  rot: 0 | 1 | 2 | 3; // quarter turns
}

export const DEFAULT_CROP: CropState = { zoom: 1, px: 0.5, py: 0.5, rot: 0 };

export interface ItemBorder {
  mm: number;
  color: string;
}

export interface CollageItem {
  id: string;
  assetId: string;
  slot: Rect; // normalized in content area
  locked: boolean;
  hidden: boolean;
  crop: CropState;
  adjust: Adjustments;
  border: ItemBorder | null; // null = use global
}

export interface Gradient {
  from: string;
  to: string;
  angle: number;
}

export interface Background {
  mode: "solid" | "gradient" | "image";
  color: string;
  gradient: Gradient;
  imageAssetId: string | null;
  imageScale: number; // >= 1 relative to cover
  imageX: number; // 0..1
  imageY: number; // 0..1
  opacity: number; // 0..1 (of image / gradient layer)
  marginFill: string | null; // null = same as background
}

export interface PageSettings {
  widthMm: number;
  heightMm: number;
  dpi: number;
  marginMm: number;
  gapMm: number;
  borderMm: number;
  borderColor: string;
  frameMm: number;
  frameColor: string;
}

export interface AssetMeta {
  id: string;
  name: string;
  width: number;
  height: number;
  size: number;
  kind: "photo" | "background";
}

export interface CollageProject {
  id: string;
  name: string;
  page: PageSettings;
  bg: Background;
  assets: AssetMeta[];
  items: CollageItem[];
  layoutName: string;
  seed: number;
  createdAt: number;
  updatedAt: number;
}

export const DEFAULT_BG: Background = {
  mode: "solid",
  color: "#ffffff",
  gradient: { from: "#ffffff", to: "#d9dde3", angle: 90 },
  imageAssetId: null,
  imageScale: 1,
  imageX: 0.5,
  imageY: 0.5,
  opacity: 1,
  marginFill: null,
};

export const DEFAULT_PAGE: PageSettings = {
  widthMm: 400,
  heightMm: 600,
  dpi: 300,
  marginMm: 20,
  gapMm: 5,
  borderMm: 0,
  borderColor: "#ffffff",
  frameMm: 0,
  frameColor: "#111111",
};
