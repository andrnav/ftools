// Fono šalinimo darbinis procesas (Web Worker): klasikinis spalvų segmentavimas ir maskės kraštų tobulinimo operacijos.
// Visa sunki skaičiavimo logika čia, kad UI išliktų sklandus.

type Req =
  | { id: number; op: "classic"; rgba: Uint8ClampedArray; w: number; h: number; sensitivity: number }
  | { id: number; op: "guided"; gray: Uint8Array; alpha: Uint8Array; w: number; h: number; radius: number; eps: number }
  | { id: number; op: "blur"; alpha: Uint8Array; w: number; h: number; radius: number }
  | { id: number; op: "morph"; alpha: Uint8Array; w: number; h: number; radius: number; grow: boolean };

const post = (msg: unknown, transfer?: Transferable[]) => (self as unknown as Worker).postMessage(msg, { transfer: transfer ?? [] });

function boxFilter(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const acc = new Float64Array(Math.max(w, h) + 1);
  // horizontinis
  for (let y = 0; y < h; y++) {
    const o = y * w;
    acc[0] = 0;
    for (let x = 0; x < w; x++) acc[x + 1] = acc[x] + src[o + x];
    for (let x = 0; x < w; x++) {
      const a = Math.max(0, x - r);
      const b = Math.min(w - 1, x + r);
      tmp[o + x] = (acc[b + 1] - acc[a]) / (b - a + 1);
    }
  }
  // vertikalus
  for (let x = 0; x < w; x++) {
    acc[0] = 0;
    for (let y = 0; y < h; y++) acc[y + 1] = acc[y] + tmp[y * w + x];
    for (let y = 0; y < h; y++) {
      const a = Math.max(0, y - r);
      const b = Math.min(h - 1, y + r);
      out[y * w + x] = (acc[b + 1] - acc[a]) / (b - a + 1);
    }
  }
  return out;
}

function guided(gray: Uint8Array, alpha: Uint8Array, w: number, h: number, r: number, eps: number): Uint8Array {
  const n = w * h;
  const I = new Float32Array(n);
  const P = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    I[i] = gray[i] / 255;
    P[i] = alpha[i] / 255;
  }
  const meanI = boxFilter(I, w, h, r);
  const meanP = boxFilter(P, w, h, r);
  const II = new Float32Array(n);
  const IP = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    II[i] = I[i] * I[i];
    IP[i] = I[i] * P[i];
  }
  const corrI = boxFilter(II, w, h, r);
  const corrIP = boxFilter(IP, w, h, r);
  const a = II; // atkartotinai naudojame buferius
  const b = IP;
  for (let i = 0; i < n; i++) {
    const varI = corrI[i] - meanI[i] * meanI[i];
    const cov = corrIP[i] - meanI[i] * meanP[i];
    const ai = cov / (varI + eps);
    a[i] = ai;
    b[i] = meanP[i] - ai * meanI[i];
  }
  const meanA = boxFilter(a, w, h, r);
  const meanB = boxFilter(b, w, h, r);
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const q = meanA[i] * I[i] + meanB[i];
    out[i] = Math.max(0, Math.min(255, Math.round(q * 255)));
  }
  return out;
}

function blur(alpha: Uint8Array, w: number, h: number, r: number): Uint8Array {
  let f: Float32Array = new Float32Array(alpha.length);
  for (let i = 0; i < alpha.length; i++) f[i] = alpha[i];
  for (let pass = 0; pass < 2; pass++) f = boxFilter(f, w, h, Math.max(1, Math.round(r / 1.5)));
  const out = new Uint8Array(alpha.length);
  for (let i = 0; i < out.length; i++) out[i] = Math.round(f[i]);
  return out;
}

function morph(alpha: Uint8Array, w: number, h: number, r: number, grow: boolean): Uint8Array {
  const tmp = new Uint8Array(alpha.length);
  const out = new Uint8Array(alpha.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = grow ? 0 : 255;
      const a = Math.max(0, x - r);
      const b = Math.min(w - 1, x + r);
      for (let k = a; k <= b; k++) {
        const t = alpha[y * w + k];
        if (grow ? t > v : t < v) v = t;
      }
      tmp[y * w + x] = v;
    }
  }
  for (let y = 0; y < h; y++) {
    const a = Math.max(0, y - r);
    const b = Math.min(h - 1, y + r);
    for (let x = 0; x < w; x++) {
      let v = grow ? 0 : 255;
      for (let k = a; k <= b; k++) {
        const t = tmp[k * w + x];
        if (grow ? t > v : t < v) v = t;
      }
      out[y * w + x] = v;
    }
  }
  return out;
}

// ---------- klasikinis segmentavimas ----------
const GAMMA = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  GAMMA[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
function f(t: number) {
  return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
}
function toLab(r: number, g: number, b: number, out: Float32Array, o: number) {
  const R = GAMMA[r];
  const G = GAMMA[g];
  const B = GAMMA[b];
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047;
  const Y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const fy = f(Y);
  out[o] = 116 * fy - 16;
  out[o + 1] = 500 * (f(X) - fy);
  out[o + 2] = 200 * (fy - f(Z));
}

function classic(id: number, rgba: Uint8ClampedArray, w: number, h: number, sens: number): { alpha: Uint8Array; gray: Uint8Array } {
  const n = w * h;
  const lab = new Float32Array(n * 3);
  const gray = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    toLab(rgba[p], rgba[p + 1], rgba[p + 2], lab, i * 3);
    gray[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8;
  }
  post({ id, progress: 0.2, label: "Fono spalvų analizė" });

  // fono pavyzdžiai iš viršaus, kairės ir dešinės (apačioje dažnai būna pečiai)
  const band = Math.max(2, Math.round(Math.min(w, h) * 0.03));
  const samples: number[] = [];
  const addS = (x: number, y: number) => {
    const o = (y * w + x) * 3;
    samples.push(lab[o], lab[o + 1], lab[o + 2]);
  };
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < band; x++) {
      addS(x, y);
      addS(w - 1 - x, y);
    }
  }
  for (let y = 0; y < band; y++) for (let x = 0; x < w; x += 2) addS(x, y);
  const m = samples.length / 3;
  const K = Math.min(4, m);
  const cent: number[][] = [];
  // k-means++ (deterministinis)
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (let i = 0; i < m; i++) {
    sx += samples[i * 3];
    sy += samples[i * 3 + 1];
    sz += samples[i * 3 + 2];
  }
  cent.push([sx / m, sy / m, sz / m]);
  while (cent.length < K) {
    let bi = 0;
    let bd = -1;
    for (let i = 0; i < m; i += 3) {
      let md = Infinity;
      for (const c of cent) {
        const d = (samples[i * 3] - c[0]) ** 2 + (samples[i * 3 + 1] - c[1]) ** 2 + (samples[i * 3 + 2] - c[2]) ** 2;
        if (d < md) md = d;
      }
      if (md > bd) {
        bd = md;
        bi = i;
      }
    }
    cent.push([samples[bi * 3], samples[bi * 3 + 1], samples[bi * 3 + 2]]);
  }
  const assign = new Int32Array(m);
  for (let it = 0; it < 10; it++) {
    const sum = cent.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < m; i++) {
      let bj = 0;
      let bd = Infinity;
      for (let j = 0; j < cent.length; j++) {
        const c = cent[j];
        const d = (samples[i * 3] - c[0]) ** 2 + (samples[i * 3 + 1] - c[1]) ** 2 + (samples[i * 3 + 2] - c[2]) ** 2;
        if (d < bd) {
          bd = d;
          bj = j;
        }
      }
      assign[i] = bj;
      sum[bj][0] += samples[i * 3];
      sum[bj][1] += samples[i * 3 + 1];
      sum[bj][2] += samples[i * 3 + 2];
      sum[bj][3]++;
    }
    for (let j = 0; j < cent.length; j++) if (sum[j][3] > 0) cent[j] = [sum[j][0] / sum[j][3], sum[j][1] / sum[j][3], sum[j][2] / sum[j][3]];
  }
  const counts = cent.map(() => 0);
  const sq = cent.map(() => 0);
  for (let i = 0; i < m; i++) {
    const c = cent[assign[i]];
    counts[assign[i]]++;
    sq[assign[i]] += (samples[i * 3] - c[0]) ** 2 + (samples[i * 3 + 1] - c[1]) ** 2 + (samples[i * 3 + 2] - c[2]) ** 2;
  }
  const largest = counts.indexOf(Math.max(...counts));
  const models: { c: number[]; sigma: number }[] = [];
  cent.forEach((c, j) => {
    if (counts[j] / m >= 0.2 || j === largest) {
      const rms = Math.sqrt(sq[j] / Math.max(1, counts[j]));
      models.push({ c, sigma: Math.max(5, rms * 2.2) });
    }
  });

  const d = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const L = lab[i * 3];
    const A = lab[i * 3 + 1];
    const B = lab[i * 3 + 2];
    let best = Infinity;
    for (const mo of models) {
      const dd = Math.sqrt((L - mo.c[0]) ** 2 + (A - mo.c[1]) ** 2 + (B - mo.c[2]) ** 2) / mo.sigma;
      if (dd < best) best = dd;
    }
    d[i] = best;
  }
  post({ id, progress: 0.5, label: "Objekto atskyrimas" });

  const fct = Math.pow(2, (50 - sens) / 35);
  const lo = 1.3 * fct;
  const hi = 3.6 * fct;
  const visited = new Uint8Array(n);
  const queue = new Int32Array(n);
  let qh = 0;
  let qt = 0;
  const seed = (i: number) => {
    if (!visited[i] && d[i] < hi) {
      visited[i] = 1;
      queue[qt++] = i;
    }
  };
  for (let x = 0; x < w; x++) {
    seed(x);
    seed((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    seed(y * w);
    seed(y * w + w - 1);
  }
  while (qh < qt) {
    const i = queue[qh++];
    const x = i % w;
    const y = (i / w) | 0;
    if (x > 0) seed(i - 1);
    if (x < w - 1) seed(i + 1);
    if (y > 0) seed(i - w);
    if (y < h - 1) seed(i + w);
  }
  const alpha = new Uint8Array(n).fill(255);
  for (let i = 0; i < n; i++) {
    if (!visited[i]) continue;
    let t = (d[i] - lo) / (hi - lo);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    alpha[i] = Math.round(t * t * (3 - 2 * t) * 255);
  }

  // mažų objekto salų šalinimas
  const label = new Int32Array(n);
  const areas: number[] = [0];
  let nl = 0;
  for (let s = 0; s < n; s++) {
    if (alpha[s] <= 127 || label[s]) continue;
    nl++;
    let area = 0;
    qh = 0;
    qt = 0;
    queue[qt++] = s;
    label[s] = nl;
    while (qh < qt) {
      const i = queue[qh++];
      area++;
      const x = i % w;
      const y = (i / w) | 0;
      const tryN = (j: number) => {
        if (!label[j] && alpha[j] > 127) {
          label[j] = nl;
          queue[qt++] = j;
        }
      };
      if (x > 0) tryN(i - 1);
      if (x < w - 1) tryN(i + 1);
      if (y > 0) tryN(i - w);
      if (y < h - 1) tryN(i + w);
    }
    areas.push(area);
  }
  const maxArea = Math.max(0, ...areas);
  for (let i = 0; i < n; i++) {
    const l = label[i];
    if (l && areas[l] < 0.002 * n && areas[l] < 0.1 * maxArea) alpha[i] = 0;
  }
  // lengvas glotninimas pagal vaizdo kontūrus
  post({ id, progress: 0.8, label: "Kraštų glotninimas" });
  const refined = guided(gray, alpha, w, h, Math.max(2, Math.round(Math.min(w, h) / 400)), 1e-3);
  return { alpha: refined, gray };
}

self.onmessage = (e: MessageEvent<Req>) => {
  const req = e.data;
  try {
    let alpha: Uint8Array;
    switch (req.op) {
      case "classic":
        alpha = classic(req.id, req.rgba, req.w, req.h, req.sensitivity).alpha;
        break;
      case "guided":
        alpha = guided(req.gray, req.alpha, req.w, req.h, req.radius, req.eps);
        break;
      case "blur":
        alpha = blur(req.alpha, req.w, req.h, req.radius);
        break;
      case "morph":
        alpha = morph(req.alpha, req.w, req.h, req.radius, req.grow);
        break;
    }
    post({ id: req.id, alpha }, [alpha.buffer]);
  } catch (err) {
    post({ id: req.id, error: err instanceof Error ? err.message : String(err) });
  }
};

export {};
