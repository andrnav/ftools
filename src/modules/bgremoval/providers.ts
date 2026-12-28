// Segmentavimo tiekėjai (provider architektūra): vėliau galima pridėti naujų AI modelių nekeičiant redaktoriaus.
import { maskWorker } from "./workerClient";

export interface SegInput {
  canvas: HTMLCanvasElement; // darbinės raiškos vaizdas
  rgba: Uint8ClampedArray;
  w: number;
  h: number;
}

export interface SegParams {
  sensitivity: number;
  endpoint: string;
  authHeader: string;
}

export type Progress = (p: number, label: string) => void;

export interface SegmentationProvider {
  id: string;
  name: string;
  description: string;
  needsNetwork: boolean;
  run(input: SegInput, params: SegParams, onProgress: Progress): Promise<Uint8Array>;
}

function toBlob(c: HTMLCanvasElement, type: string, q?: number): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Nepavyko paruošti vaizdo"))), type, q));
}

async function alphaFromImageBlob(blob: Blob, w: number, h: number): Promise<Uint8Array> {
  const bmp = await createImageBitmap(blob);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const d = ctx.getImageData(0, 0, w, h).data;
  const a = new Uint8Array(w * h);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
  return a;
}

export const classicProvider: SegmentationProvider = {
  id: "classic",
  name: "Vietinis (spalvų segmentavimas)",
  description: "Veikia be interneto, labai greitas. Geriausiai tinka portretams ant vienalyčio / lygaus fono (studija). Sudėtingiems fonams naudokite AI modelį.",
  needsNetwork: false,
  async run(input, params, onProgress) {
    onProgress(0.05, "Apdorojama darbiniame procese");
    return maskWorker.classic(input.rgba, input.w, input.h, params.sensitivity, onProgress);
  },
};

export const aiProvider: SegmentationProvider = {
  id: "ai-isnet",
  name: "AI modelis (IS-Net, naršyklėje)",
  description: "Neuroninis tinklas veikia jūsų naršyklėje (ONNX). Pirmo naudojimo metu atsisiunčiami modelio failai (~40–80 MB), po to – talpykloje. Tinka sudėtingiems fonams, žmonėms ir daiktams.",
  needsNetwork: true,
  async run(input, _params, onProgress) {
    onProgress(0.02, "Kraunamas AI modelis");
    const { removeBackground } = await import("@imgly/background-removal");
    const src = await toBlob(input.canvas, "image/jpeg", 0.95);
    const out = await removeBackground(src, {
      model: "isnet_fp16",
      output: { format: "image/png" },
      progress: (key: string, current: number, total: number) => {
        const f = total > 0 ? current / total : 0;
        onProgress(key.startsWith("fetch") ? 0.05 + f * 0.5 : 0.55 + f * 0.4, key.startsWith("fetch") ? "Atsisiunčiamas modelis" : "Segmentavimas");
      },
    });
    onProgress(0.97, "Kaukės paruošimas");
    return alphaFromImageBlob(out, input.w, input.h);
  },
};

export const remoteProvider: SegmentationProvider = {
  id: "remote",
  name: "Išorinis API (HTTP)",
  description: "Prijunkite savo segmentavimo paslaugą. Siunčiamas POST su vaizdu (image/jpeg), tikimasi PNG atsakymo su alfa kanalu (skaidriu fonu).",
  needsNetwork: true,
  async run(input, params, onProgress) {
    if (!params.endpoint) throw new Error("Nenurodytas API adresas");
    onProgress(0.1, "Siunčiama į API");
    const body = await toBlob(input.canvas, "image/jpeg", 0.92);
    const headers: Record<string, string> = { "Content-Type": "image/jpeg" };
    if (params.authHeader) headers["Authorization"] = params.authHeader;
    const res = await fetch(params.endpoint, { method: "POST", headers, body });
    if (!res.ok) throw new Error(`API klaida: ${res.status}`);
    onProgress(0.8, "Apdorojamas atsakymas");
    return alphaFromImageBlob(await res.blob(), input.w, input.h);
  },
};

export const PROVIDERS: SegmentationProvider[] = [classicProvider, aiProvider, remoteProvider];
