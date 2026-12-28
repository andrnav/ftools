// Failų formatų kodavimas su fiziniu DPI (PNG pHYs, JPEG JFIF, TIFF resolution tags, PDF puslapio dydis).

let crcTable: Uint32Array | null = null;
function crc32(buf: Uint8Array, start = 0, end = buf.length): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export async function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Nepavyko užkoduoti vaizdo"))), type, quality));
}

export async function setPngDpi(blob: Blob, dpi: number): Promise<Blob> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  // PNG signature (8) + IHDR chunk (4 len + 4 type + 13 data + 4 crc = 25)
  const insertAt = 33;
  const ppm = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // pHYs
  dv.setUint32(8, ppm);
  dv.setUint32(12, ppm);
  chunk[16] = 1;
  dv.setUint32(17, crc32(chunk, 4, 17));
  // pašaliname esamą pHYs, jei yra
  const out = new Uint8Array(buf.length + chunk.length);
  out.set(buf.subarray(0, insertAt), 0);
  out.set(chunk, insertAt);
  out.set(buf.subarray(insertAt), insertAt + chunk.length);
  return new Blob([out], { type: "image/png" });
}

export async function setJpegDpi(blob: Blob, dpi: number): Promise<Blob> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  const hasJfif = buf[2] === 0xff && buf[3] === 0xe0 && buf[6] === 0x4a && buf[7] === 0x46 && buf[8] === 0x49 && buf[9] === 0x46;
  if (hasJfif) {
    buf[13] = 1; // dpi
    buf[14] = (dpi >> 8) & 255;
    buf[15] = dpi & 255;
    buf[16] = (dpi >> 8) & 255;
    buf[17] = dpi & 255;
    return new Blob([buf], { type: "image/jpeg" });
  }
  const app0 = new Uint8Array([0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 1, (dpi >> 8) & 255, dpi & 255, (dpi >> 8) & 255, dpi & 255, 0, 0]);
  const out = new Uint8Array(buf.length + app0.length);
  out.set(buf.subarray(0, 2), 0);
  out.set(app0, 2);
  out.set(buf.subarray(2), 2 + app0.length);
  return new Blob([out], { type: "image/jpeg" });
}

/** Nesuspaustas TIFF (RGB arba RGBA) su DPI. Skaito iš canvas dalimis, kad nereikėtų papildomos kopijos. */
export function encodeTiff(canvas: HTMLCanvasElement, dpi: number, alpha: boolean): Blob {
  const w = canvas.width;
  const h = canvas.height;
  const spp = alpha ? 4 : 3;
  const dataLen = w * h * spp;
  const entries = alpha ? 13 : 12;
  const ifdOffset = 8;
  const ifdSize = 2 + entries * 12 + 4;
  const bpsOffset = ifdOffset + ifdSize; // 3-4 x uint16
  const bpsSize = spp * 2;
  const resOffset = bpsOffset + bpsSize; // 2 x rational (16 bytes)
  const dataOffset = resOffset + 16;
  const head = new ArrayBuffer(dataOffset);
  const dv = new DataView(head);
  dv.setUint16(0, 0x4949, true);
  dv.setUint16(2, 42, true);
  dv.setUint32(4, ifdOffset, true);
  let p = ifdOffset;
  dv.setUint16(p, entries, true);
  p += 2;
  const entry = (tag: number, type: number, count: number, value: number) => {
    dv.setUint16(p, tag, true);
    dv.setUint16(p + 2, type, true);
    dv.setUint32(p + 4, count, true);
    if (type === 3 && count === 1) dv.setUint16(p + 8, value, true);
    else dv.setUint32(p + 8, value, true);
    p += 12;
  };
  entry(256, 4, 1, w);
  entry(257, 4, 1, h);
  entry(258, 3, spp, bpsOffset);
  entry(259, 3, 1, 1);
  entry(262, 3, 1, 2);
  entry(273, 4, 1, dataOffset);
  entry(277, 3, 1, spp);
  entry(278, 4, 1, h);
  entry(279, 4, 1, dataLen);
  entry(282, 5, 1, resOffset);
  entry(283, 5, 1, resOffset + 8);
  entry(296, 3, 1, 2);
  if (alpha) entry(338, 3, 1, 2); // ExtraSamples: unassociated alpha
  dv.setUint32(p, 0, true);
  for (let i = 0; i < spp; i++) dv.setUint16(bpsOffset + i * 2, 8, true);
  dv.setUint32(resOffset, dpi, true);
  dv.setUint32(resOffset + 4, 1, true);
  dv.setUint32(resOffset + 8, dpi, true);
  dv.setUint32(resOffset + 12, 1, true);

  const parts: BlobPart[] = [head];
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const rowsPer = Math.max(1, Math.floor(8_000_000 / w));
  for (let y = 0; y < h; y += rowsPer) {
    const rows = Math.min(rowsPer, h - y);
    const src = ctx.getImageData(0, y, w, rows).data;
    const out = new Uint8Array(w * rows * spp);
    if (alpha) out.set(src);
    else {
      for (let i = 0, o = 0; i < src.length; i += 4, o += 3) {
        out[o] = src[i];
        out[o + 1] = src[i + 1];
        out[o + 2] = src[i + 2];
      }
    }
    parts.push(out);
  }
  return new Blob(parts, { type: "image/tiff" });
}

/** PDF su vienu puslapiu, kurio dydis lygus fiziniam koliažo dydžiui; viduje – JPEG be perkodavimo. */
export async function encodePdf(jpeg: Blob, pxW: number, pxH: number, widthMm: number, heightMm: number, title: string): Promise<Blob> {
  const jpg = new Uint8Array(await jpeg.arrayBuffer());
  const wPt = ((widthMm / 25.4) * 72).toFixed(3);
  const hPt = ((heightMm / 25.4) * 72).toFixed(3);
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let pos = 0;
  const push = (u: Uint8Array) => {
    chunks.push(u);
    pos += u.length;
  };
  const text = (s: string) => push(enc.encode(s));
  const safeTitle = title.replace(/[^\x20-\x7e]/g, "?").replace(/[()\\]/g, "");
  text("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  offsets[1] = pos;
  text("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  offsets[2] = pos;
  text("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
  offsets[3] = pos;
  text(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);
  offsets[4] = pos;
  text(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`);
  push(jpg);
  text("\nendstream\nendobj\n");
  const content = `q ${wPt} 0 0 ${hPt} 0 0 cm /Im0 Do Q`;
  offsets[5] = pos;
  text(`5 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`);
  offsets[6] = pos;
  text(`6 0 obj\n<< /Title (${safeTitle}) /Producer (Foto Collage Studio) >>\nendobj\n`);
  const xref = pos;
  let x = "xref\n0 7\n0000000000 65535 f \n";
  for (let i = 1; i <= 6; i++) x += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  x += `trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF`;
  text(x);
  return new Blob(chunks as BlobPart[], { type: "application/pdf" });
}
