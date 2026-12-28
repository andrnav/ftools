// Maskės dokumentas: darbinės raiškos vaizdas + alfa kaukė, teptukai, istorija ir peržiūros režimai.
export type ViewMode = "result" | "overlay" | "original" | "mask" | "color";
export type BrushTool = "keep" | "remove" | "restore";

export class MaskDoc {
  w: number;
  h: number;
  rgba: Uint8ClampedArray;
  gray: Uint8Array;
  alpha: Uint8Array;
  baseline: Uint8Array;
  viewCanvas: HTMLCanvasElement;
  private viewData: ImageData;
  private vctx: CanvasRenderingContext2D;
  private undoStack: Uint8Array[] = [];
  private redoStack: Uint8Array[] = [];
  mode: ViewMode = "result";
  overlayOpacity = 0.6;
  bgColor = "#ffffff";
  hasResult = false;

  constructor(src: HTMLCanvasElement) {
    this.w = src.width;
    this.h = src.height;
    const c = document.createElement("canvas");
    c.width = this.w;
    c.height = this.h;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(src, 0, 0);
    const data = ctx.getImageData(0, 0, this.w, this.h);
    this.rgba = data.data;
    const n = this.w * this.h;
    this.gray = new Uint8Array(n);
    for (let i = 0, p = 0; i < n; i++, p += 4) this.gray[i] = (this.rgba[p] * 77 + this.rgba[p + 1] * 150 + this.rgba[p + 2] * 29) >> 8;
    this.alpha = new Uint8Array(n).fill(255);
    this.baseline = new Uint8Array(n).fill(255);
    this.viewCanvas = document.createElement("canvas");
    this.viewCanvas.width = this.w;
    this.viewCanvas.height = this.h;
    this.vctx = this.viewCanvas.getContext("2d")!;
    this.viewData = this.vctx.createImageData(this.w, this.h);
    this.renderAll();
  }

  renderAll() {
    this.renderRect(0, 0, this.w, this.h);
  }

  renderRect(x0: number, y0: number, x1: number, y1: number) {
    x0 = Math.max(0, Math.floor(x0));
    y0 = Math.max(0, Math.floor(y0));
    x1 = Math.min(this.w, Math.ceil(x1));
    y1 = Math.min(this.h, Math.ceil(y1));
    if (x1 <= x0 || y1 <= y0) return;
    const out = this.viewData.data;
    const src = this.rgba;
    const a = this.alpha;
    const mode = this.mode;
    const o = this.overlayOpacity;
    let br = 255;
    let bg = 255;
    let bb = 255;
    if (mode === "color") {
      const n = parseInt(this.bgColor.slice(1), 16);
      br = (n >> 16) & 255;
      bg = (n >> 8) & 255;
      bb = n & 255;
    }
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = y * this.w + x;
        const p = i * 4;
        const al = a[i];
        const r = src[p];
        const g = src[p + 1];
        const b = src[p + 2];
        switch (mode) {
          case "result":
            out[p] = r;
            out[p + 1] = g;
            out[p + 2] = b;
            out[p + 3] = al;
            break;
          case "original":
            out[p] = r;
            out[p + 1] = g;
            out[p + 2] = b;
            out[p + 3] = 255;
            break;
          case "mask":
            out[p] = out[p + 1] = out[p + 2] = al;
            out[p + 3] = 255;
            break;
          case "overlay": {
            const k = (1 - al / 255) * o;
            out[p] = r * (1 - k) + 255 * k;
            out[p + 1] = g * (1 - k) + 40 * k;
            out[p + 2] = b * (1 - k) + 70 * k;
            out[p + 3] = 255;
            break;
          }
          case "color": {
            const k = al / 255;
            out[p] = r * k + br * (1 - k);
            out[p + 1] = g * k + bg * (1 - k);
            out[p + 2] = b * k + bb * (1 - k);
            out[p + 3] = 255;
            break;
          }
        }
      }
    }
    this.vctx.putImageData(this.viewData, 0, 0, x0, y0, x1 - x0, y1 - y0);
  }

  setMode(m: ViewMode) {
    if (m !== this.mode) {
      this.mode = m;
      this.renderAll();
    }
  }

  snapshot() {
    this.undoStack.push(this.alpha.slice());
    if (this.undoStack.length > 25) this.undoStack.shift();
    this.redoStack = [];
  }
  get canUndo() {
    return this.undoStack.length > 0;
  }
  get canRedo() {
    return this.redoStack.length > 0;
  }
  undo() {
    const prev = this.undoStack.pop();
    if (!prev) return;
    this.redoStack.push(this.alpha);
    this.alpha = prev;
    this.renderAll();
  }
  redo() {
    const next = this.redoStack.pop();
    if (!next) return;
    this.undoStack.push(this.alpha);
    this.alpha = next;
    this.renderAll();
  }

  /** Nustato naują kaukę (pvz., po automatinio apdorojimo). asBaseline – automatinis rezultatas, kurį atkuria trintukas. */
  setAlpha(a: Uint8Array, opts: { history?: boolean; baseline?: boolean } = {}) {
    if (opts.history) this.snapshot();
    this.alpha = a;
    if (opts.baseline) {
      this.baseline = a.slice();
      this.hasResult = true;
    }
    this.renderAll();
  }

  /** Vienas teptuko prisilietimas (vaizdo koordinatėmis). */
  dab(cx: number, cy: number, r: number, hardness: number, tool: BrushTool) {
    const x0 = Math.max(0, Math.floor(cx - r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + r));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + r));
    const a = this.alpha;
    const base = this.baseline;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dist = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (dist > r) continue;
        const t = dist / r;
        let w = 1;
        if (t > hardness) {
          const u = (t - hardness) / Math.max(1e-6, 1 - hardness);
          w = 1 - u * u * (3 - 2 * u);
        }
        const i = y * this.w + x;
        if (tool === "keep") {
          const v = Math.round(w * 255);
          if (v > a[i]) a[i] = v;
        } else if (tool === "remove") {
          const v = Math.round((1 - w) * 255);
          if (v < a[i]) a[i] = v;
        } else {
          a[i] = Math.round(a[i] + (base[i] - a[i]) * w);
        }
      }
    }
    this.renderRect(x0, y0, x1 + 1, y1 + 1);
  }

  stroke(from: { x: number; y: number } | null, to: { x: number; y: number }, r: number, hardness: number, tool: BrushTool) {
    if (!from) return this.dab(to.x, to.y, r, hardness, tool);
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const step = Math.max(1, r * 0.18);
    const n = Math.max(1, Math.ceil(dist / step));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      this.dab(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, r, hardness, tool);
    }
  }

  /** „Aštrinimas“: pusiau permatomus taškus pastumia link 0 / 255. */
  levels(low: number, high: number) {
    this.snapshot();
    const a = this.alpha;
    const range = Math.max(1, high - low);
    for (let i = 0; i < a.length; i++) a[i] = Math.max(0, Math.min(255, Math.round(((a[i] - low) / range) * 255)));
    this.renderAll();
  }

  bounds(): { x: number; y: number; w: number; h: number } | null {
    let x0 = this.w;
    let y0 = this.h;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.alpha[y * this.w + x] > 8) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  /** Kauke kaip canvas (balta + alfa), darbinės raiškos. */
  alphaCanvas(): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = this.w;
    c.height = this.h;
    const ctx = c.getContext("2d")!;
    const d = ctx.createImageData(this.w, this.h);
    for (let i = 0, p = 0; i < this.alpha.length; i++, p += 4) {
      d.data[p] = d.data[p + 1] = d.data[p + 2] = 255;
      d.data[p + 3] = this.alpha[i];
    }
    ctx.putImageData(d, 0, 0);
    return c;
  }
}
