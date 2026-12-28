// Ryšys su fono šalinimo darbiniu procesu.
let worker: Worker | null = null;
let seq = 1;
const pending = new Map<number, { resolve: (a: Uint8Array) => void; reject: (e: Error) => void; onProgress?: (p: number, label: string) => void }>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data as { id: number; alpha?: Uint8Array; error?: string; progress?: number; label?: string };
    const p = pending.get(m.id);
    if (!p) return;
    if (m.progress !== undefined) {
      p.onProgress?.(m.progress, m.label ?? "");
      return;
    }
    pending.delete(m.id);
    if (m.error) p.reject(new Error(m.error));
    else p.resolve(m.alpha!);
  };
  worker.onerror = (e) => {
    for (const [, p] of pending) p.reject(new Error(e.message || "Darbinio proceso klaida"));
    pending.clear();
  };
  return worker;
}

function call(payload: Record<string, unknown>, transfer: Transferable[], onProgress?: (p: number, label: string) => void): Promise<Uint8Array> {
  const id = seq++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, onProgress });
    getWorker().postMessage({ id, ...payload }, transfer);
  });
}

export const maskWorker = {
  classic(rgba: Uint8ClampedArray, w: number, h: number, sensitivity: number, onProgress?: (p: number, l: string) => void) {
    const copy = new Uint8ClampedArray(rgba);
    return call({ op: "classic", rgba: copy, w, h, sensitivity }, [copy.buffer], onProgress);
  },
  guided(gray: Uint8Array, alpha: Uint8Array, w: number, h: number, radius: number, eps: number) {
    const g = gray.slice();
    const a = alpha.slice();
    return call({ op: "guided", gray: g, alpha: a, w, h, radius, eps }, [g.buffer, a.buffer]);
  },
  blur(alpha: Uint8Array, w: number, h: number, radius: number) {
    const a = alpha.slice();
    return call({ op: "blur", alpha: a, w, h, radius }, [a.buffer]);
  },
  morph(alpha: Uint8Array, w: number, h: number, radius: number, grow: boolean) {
    const a = alpha.slice();
    return call({ op: "morph", alpha: a, w, h, radius, grow }, [a.buffer]);
  },
};
