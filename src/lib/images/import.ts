// Vaizdų importas (JPG/PNG/TIFF/HEIC), darbiniai „proxy“ vaizdai peržiūrai ir pilnos raiškos dekodavimas eksportui.
import * as UTIF from "utif";

export const ACCEPT_ATTR = ".jpg,.jpeg,.png,.tif,.tiff,.heic,.heif,image/jpeg,image/png,image/tiff,image/heic,image/heif";

export interface ImportedImage {
  blob: Blob;
  name: string;
  width: number;
  height: number;
  proxy: HTMLCanvasElement;
  thumbUrl: string;
}

function ext(name: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  return m ? m[1].toLowerCase() : "";
}

export function isSupportedImage(f: File): boolean {
  const e = ext(f.name);
  return ["jpg", "jpeg", "png", "tif", "tiff", "heic", "heif"].includes(e) || /^image\/(jpeg|png|tiff|heic|heif)$/.test(f.type);
}

async function tiffToBlob(file: File): Promise<Blob> {
  const buf = await file.arrayBuffer();
  const ifds = UTIF.decode(buf);
  if (!ifds.length) throw new Error("Nepavyko nuskaityti TIFF");
  UTIF.decodeImage(buf, ifds[0]);
  const rgba = UTIF.toRGBA8(ifds[0]);
  const w = ifds[0].width;
  const h = ifds[0].height;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  img.data.set(rgba);
  ctx.putImageData(img, 0, 0);
  return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("TIFF konversija nepavyko"))), "image/png"));
}

async function heicToBlob(file: File): Promise<Blob> {
  const heic2any = (await import("heic2any")).default;
  const out = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.95 });
  return Array.isArray(out) ? out[0] : out;
}

export async function toWorkingBlob(file: File): Promise<Blob> {
  const e = ext(file.name);
  if (e === "tif" || e === "tiff" || file.type === "image/tiff") return tiffToBlob(file);
  if (e === "heic" || e === "heif" || /heic|heif/.test(file.type)) return heicToBlob(file);
  return file;
}

export function decodeBitmap(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob, { imageOrientation: "from-image" });
}

export function bitmapToCanvas(bmp: ImageBitmap, maxSide: number): HTMLCanvasElement {
  const s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * s));
  c.height = Math.max(1, Math.round(bmp.height * s));
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}

export const PROXY_MAX = 2400;

export async function buildFromBlob(blob: Blob, name: string): Promise<ImportedImage> {
  const bmp = await decodeBitmap(blob);
  const width = bmp.width;
  const height = bmp.height;
  const proxy = bitmapToCanvas(bmp, PROXY_MAX);
  bmp.close();
  const t = document.createElement("canvas");
  const s = 240 / Math.max(width, height);
  t.width = Math.max(1, Math.round(width * s));
  t.height = Math.max(1, Math.round(height * s));
  t.getContext("2d")!.drawImage(proxy, 0, 0, t.width, t.height);
  return { blob, name, width, height, proxy, thumbUrl: t.toDataURL("image/jpeg", 0.8) };
}

export async function importImageFile(file: File): Promise<ImportedImage> {
  const blob = await toWorkingBlob(file);
  return buildFromBlob(blob, file.name);
}

// ---- Runtime registry (kolekcijos nuotraukos atmintyje) ----
export interface RuntimeAsset {
  id: string;
  blob: Blob;
  proxy: HTMLCanvasElement;
  thumbUrl: string;
  width: number;
  height: number;
}

const registry = new Map<string, RuntimeAsset>();
export const assetRegistry = {
  get: (id: string) => registry.get(id),
  set: (a: RuntimeAsset) => registry.set(a.id, a),
  delete: (id: string) => registry.delete(id),
  clear: () => registry.clear(),
  has: (id: string) => registry.has(id),
};

/** Pilnos raiškos dekodavimas eksportui. Iškvietėjas privalo uždaryti bitmap. */
export async function loadFullBitmap(id: string): Promise<ImageBitmap> {
  const a = registry.get(id);
  if (!a) throw new Error("Nuotrauka nerasta");
  return decodeBitmap(a.blob);
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
