import { decodeBitmap } from "@/lib/images/import";
import { canvasToBlob } from "@/lib/collage/encoders";
import type { MaskDoc } from "./maskDoc";

export interface CutoutExportOptions {
  fullRes: boolean;
  bg: string | null; // null = skaidrus
  crop: boolean;
}

/** Eksportuoja iškirptą objektą: kauka pritaikoma originalios raiškos vaizdui, originalus failas nekeičiamas. */
export async function exportCutout(doc: MaskDoc, original: Blob, opts: CutoutExportOptions): Promise<Blob> {
  let W = doc.w;
  let H = doc.h;
  let bmp: ImageBitmap | null = null;
  if (opts.fullRes) {
    bmp = await decodeBitmap(original);
    W = bmp.width;
    H = bmp.height;
  }
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  if (bmp) {
    ctx.drawImage(bmp, 0, 0);
    bmp.close();
  } else {
    const tmp = document.createElement("canvas");
    tmp.width = doc.w;
    tmp.height = doc.h;
    const img = tmp.getContext("2d")!.createImageData(doc.w, doc.h);
    img.data.set(doc.rgba);
    tmp.getContext("2d")!.putImageData(img, 0, 0);
    ctx.drawImage(tmp, 0, 0);
  }
  const mask = doc.alphaCanvas();
  const scaled = document.createElement("canvas");
  scaled.width = W;
  scaled.height = H;
  const sctx = scaled.getContext("2d")!;
  sctx.imageSmoothingQuality = "high";
  sctx.drawImage(mask, 0, 0, W, H);
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(scaled, 0, 0);
  ctx.globalCompositeOperation = "source-over";

  let out = canvas;
  if (opts.bg) {
    const c2 = document.createElement("canvas");
    c2.width = W;
    c2.height = H;
    const x2 = c2.getContext("2d")!;
    x2.fillStyle = opts.bg;
    x2.fillRect(0, 0, W, H);
    x2.drawImage(canvas, 0, 0);
    out = c2;
  }
  if (opts.crop) {
    const b = doc.bounds();
    if (b) {
      const sx = W / doc.w;
      const sy = H / doc.h;
      const c3 = document.createElement("canvas");
      const cw = Math.max(1, Math.round(b.w * sx));
      const ch = Math.max(1, Math.round(b.h * sy));
      c3.width = cw;
      c3.height = ch;
      c3.getContext("2d")!.drawImage(out, Math.round(b.x * sx), Math.round(b.y * sy), cw, ch, 0, 0, cw, ch);
      out = c3;
    }
  }
  return canvasToBlob(out, "image/png");
}
