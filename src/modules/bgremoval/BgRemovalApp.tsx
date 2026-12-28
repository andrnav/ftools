"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Check, ColorField, Row, Section, Seg, Slider } from "@/components/ui";
import { ACCEPT_ATTR, downloadBlob, importImageFile, isSupportedImage } from "@/lib/images/import";
import { MaskDoc, type ViewMode } from "./maskDoc";
import MaskCanvas, { type Tool } from "./MaskCanvas";
import { PROVIDERS, type SegParams } from "./providers";
import { maskWorker } from "./workerClient";
import { exportCutout } from "./exportCutout";

interface BgItem {
  id: string;
  name: string;
  blob: Blob;
  width: number;
  height: number;
  thumbUrl: string;
  doc: MaskDoc;
  status: "idle" | "processing" | "done" | "error";
  progress: number;
  label: string;
  error?: string;
}

const VIEW_MODES: { value: ViewMode; label: string; title: string }[] = [
  { value: "result", label: "Rezultatas", title: "Skaidraus fono peržiūra" },
  { value: "overlay", label: "Perdanga", title: "Raudona – pašalinama, normalu – paliekama" },
  { value: "original", label: "Originalas", title: "Originalo vaizdas" },
  { value: "mask", label: "Kaukė", title: "Juodai balta kaukė" },
  { value: "color", label: "Spalva", title: "Rezultatas ant spalvos" },
];

let idCounter = 1;

export default function BgRemovalApp() {
  const [items, setItems] = useState<BgItem[]>([]);
  const [selId, setSelId] = useState<string | null>(null);
  const [rev, setRev] = useState(0);
  const bump = () => setRev((r) => r + 1);
  const [providerId, setProviderId] = useState("classic");
  const [sensitivity, setSensitivity] = useState(50);
  const [endpoint, setEndpoint] = useState("");
  const [auth, setAuth] = useState("");
  const [tool, setTool] = useState<Tool>("keep");
  const [size, setSize] = useState(60);
  const [hardness, setHardness] = useState(0.6);
  const [view, setViewState] = useState<ViewMode>("result");
  const [overlayOp, setOverlayOp] = useState(0.6);
  const [bgColor, setBgColor] = useState("#ffffff");
  const [radius, setRadius] = useState(8);
  const [eps, setEps] = useState(2); // 10^-x
  const [feather, setFeather] = useState(3);
  const [morphPx, setMorphPx] = useState(2);
  const [levLow, setLevLow] = useState(40);
  const [levHigh, setLevHigh] = useState(215);
  const [expFull, setExpFull] = useState(true);
  const [expBg, setExpBg] = useState<"transparent" | "color">("transparent");
  const [expColor, setExpColor] = useState("#ffffff");
  const [expCrop, setExpCrop] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dropping, setDropping] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setEndpoint(localStorage.getItem("bg-endpoint") ?? "");
    setAuth(localStorage.getItem("bg-auth") ?? "");
  }, []);
  useEffect(() => {
    localStorage.setItem("bg-endpoint", endpoint);
    localStorage.setItem("bg-auth", auth);
  }, [endpoint, auth]);

  const sel = items.find((i) => i.id === selId) ?? null;
  const provider = PROVIDERS.find((p) => p.id === providerId)!;
  const note = useCallback((m: string) => {
    setNotice(m);
    setTimeout(() => setNotice((c) => (c === m ? null : c)), 5000);
  }, []);

  // sinchronizuojame peržiūros nustatymus su dokumentu
  useEffect(() => {
    if (!sel) return;
    sel.doc.overlayOpacity = overlayOp;
    sel.doc.bgColor = bgColor;
    sel.doc.setMode(view);
    if (view === "overlay" || view === "color") sel.doc.renderAll();
    bump();
  }, [sel, view, overlayOp, bgColor]);

  const updateItem = (id: string, patch: Partial<BgItem>) => setItems((arr) => arr.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const addFiles = async (files: File[]) => {
    const valid = files.filter(isSupportedImage);
    if (valid.length < files.length) note(`Praleista nepalaikomų failų: ${files.length - valid.length}`);
    for (let i = 0; i < valid.length; i++) {
      setBusy(`Įkeliama ${i + 1} / ${valid.length}: ${valid[i].name}`);
      try {
        const img = await importImageFile(valid[i]);
        const doc = new MaskDoc(img.proxy);
        const item: BgItem = {
          id: `bg${idCounter++}`,
          name: valid[i].name,
          blob: img.blob,
          width: img.width,
          height: img.height,
          thumbUrl: img.thumbUrl,
          doc,
          status: "idle",
          progress: 0,
          label: "",
        };
        setItems((arr) => [...arr, item]);
        setSelId((cur) => cur ?? item.id);
      } catch (e) {
        note(`Nepavyko įkelti „${valid[i].name}“: ${e instanceof Error ? e.message : "klaida"}`);
      }
    }
    setBusy(null);
  };

  const process = async (item: BgItem) => {
    const params: SegParams = { sensitivity, endpoint, authHeader: auth };
    updateItem(item.id, { status: "processing", progress: 0, label: "Pradedama…", error: undefined });
    try {
      const alpha = await provider.run(
        { canvas: await docCanvas(item.doc), rgba: item.doc.rgba, w: item.doc.w, h: item.doc.h },
        params,
        (p, label) => updateItem(item.id, { progress: p, label })
      );
      item.doc.setAlpha(alpha, { history: true, baseline: true });
      updateItem(item.id, { status: "done", progress: 1, label: "Paruošta" });
      if (view === "original") setViewState("result");
      bump();
    } catch (e) {
      updateItem(item.id, { status: "error", error: e instanceof Error ? e.message : "Nežinoma klaida" });
    }
  };

  const processAll = async () => {
    for (const it of items) if (it.status !== "done") await process(it);
  };

  const runOp = async (name: string, fn: (doc: MaskDoc) => Promise<Uint8Array>) => {
    if (!sel) return;
    setBusy(name);
    try {
      const out = await fn(sel.doc);
      sel.doc.setAlpha(out, { history: true });
      bump();
    } catch (e) {
      note(e instanceof Error ? e.message : "Klaida");
    }
    setBusy(null);
  };

  const exportOne = async (item: BgItem) => {
    const blob = await exportCutout(item.doc, item.blob, { fullRes: expFull, bg: expBg === "color" ? expColor : null, crop: expCrop });
    downloadBlob(blob, item.name.replace(/\.[^.]+$/, "") + (expBg === "color" ? "_bg" : "_cutout") + ".png");
  };
  const exportSel = async () => {
    if (!sel) return;
    setBusy("Eksportuojama…");
    try {
      await exportOne(sel);
    } catch (e) {
      note(e instanceof Error ? e.message : "Eksporto klaida");
    }
    setBusy(null);
  };
  const exportAll = async () => {
    const list = items.filter((i) => i.status === "done");
    if (!list.length) return note("Nėra apdorotų nuotraukų");
    for (let i = 0; i < list.length; i++) {
      setBusy(`Eksportuojama ${i + 1} / ${list.length}`);
      try {
        await exportOne(list[i]);
      } catch (e) {
        note(e instanceof Error ? e.message : "Eksporto klaida");
      }
      await new Promise((r) => setTimeout(r, 400));
    }
    setBusy(null);
  };

  const removeItem = (id: string) => {
    setItems((arr) => arr.filter((i) => i.id !== id));
    if (selId === id) setSelId(items.find((i) => i.id !== id)?.id ?? null);
  };

  // klaviatūra
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && sel) {
        e.preventDefault();
        if (e.shiftKey) sel.doc.redo();
        else sel.doc.undo();
        bump();
      } else if (mod && e.key.toLowerCase() === "y" && sel) {
        e.preventDefault();
        sel.doc.redo();
        bump();
      } else if (!mod) {
        if (e.key === "[") setSize((s) => Math.max(2, Math.round(s * 0.85)));
        if (e.key === "]") setSize((s) => Math.min(500, Math.round(s * 1.18)));
        if (e.key === "k") setTool("keep");
        if (e.key === "r") setTool("remove");
        if (e.key === "e") setTool("restore");
        if (e.key === "h") setTool("pan");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sel]);

  const doc = sel?.doc ?? null;
  const hasResult = !!doc?.hasResult;
  void rev;

  const statusBadge = useMemo(
    () => ({ idle: "Laukia", processing: "Apdorojama", done: "Paruošta", error: "Klaida" }),
    []
  );

  return (
    <div
      className="relative flex h-full min-h-0"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDropping(true);
        }
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDropping(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDropping(false);
        addFiles(Array.from(e.dataTransfer.files));
      }}
    >
      {/* Kairė: failų sąrašas */}
      <aside className="flex w-60 shrink-0 flex-col border-r border-neutral-800 bg-neutral-900">
        <div className="space-y-2 border-b border-neutral-800 p-3">
          <input ref={fileRef} type="file" multiple accept={ACCEPT_ATTR} className="hidden" onChange={(e) => { if (e.target.files) addFiles(Array.from(e.target.files)); e.target.value = ""; }} />
          <Button variant="primary" className="w-full" onClick={() => fileRef.current?.click()}>
            + Įkelti nuotraukas
          </Button>
          <p className="text-[11px] text-neutral-500">JPG, PNG, TIFF, HEIC · galima tempti failus. Įkelta: <b className="text-neutral-300">{items.length}</b></p>
          {items.length > 1 && (
            <Button className="w-full" onClick={processAll} disabled={!!busy || items.every((i) => i.status === "done")}>
              Apdoroti visas
            </Button>
          )}
        </div>
        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2">
          {items.length === 0 && <div className="grid h-40 place-items-center rounded-lg border border-dashed border-neutral-700 p-4 text-center text-xs text-neutral-500">Nutempkite portretus čia</div>}
          {items.map((it) => (
            <div key={it.id} onClick={() => setSelId(it.id)} className={`flex cursor-pointer items-center gap-2 rounded-lg border p-1.5 ${it.id === selId ? "border-amber-500 bg-amber-500/10" : "border-neutral-800 bg-neutral-800/40 hover:border-neutral-600"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={it.thumbUrl} alt="" className="h-12 w-12 shrink-0 rounded object-cover" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs text-neutral-100" title={it.name}>{it.name}</div>
                <div className="text-[10px] text-neutral-500">{it.width}×{it.height}</div>
                <div className={`text-[10px] ${it.status === "done" ? "text-emerald-400" : it.status === "error" ? "text-red-400" : it.status === "processing" ? "text-amber-400" : "text-neutral-500"}`}>
                  {statusBadge[it.status]}
                  {it.status === "processing" && ` ${Math.round(it.progress * 100)}%`}
                </div>
              </div>
              <button className="px-1 text-[11px] text-red-400 hover:text-red-300" onClick={(e) => { e.stopPropagation(); removeItem(it.id); }} title="Pašalinti">✕</button>
            </div>
          ))}
        </div>
      </aside>

      {/* Centras */}
      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-h-11 shrink-0 flex-wrap items-center gap-2 border-b border-neutral-800 bg-neutral-900 px-3 py-1">
          <Seg value={tool} onChange={setTool} options={[
            { value: "keep", label: "✚ Palikti (K)", title: "Teptukas objektui išsaugoti" },
            { value: "remove", label: "✖ Šalinti (R)", title: "Teptukas fonui pašalinti" },
            { value: "restore", label: "⌫ Trintukas (E)", title: "Atkuria automatinį rezultatą po teptuku" },
            { value: "pan", label: "✋ Perstumti (H)" },
          ]} />
          <div className="mx-1 h-5 w-px bg-neutral-700" />
          <Seg value={view} onChange={setViewState} options={VIEW_MODES} />
          <Button
            variant="subtle"
            disabled={!doc}
            onPointerDown={() => doc && (doc.setMode("original"), bump())}
            onPointerUp={() => doc && (doc.setMode(view), bump())}
            onPointerLeave={() => doc && doc.mode === "original" && view !== "original" && (doc.setMode(view), bump())}
            title="Laikykite nuspaudę, kad palygintumėte su originalu"
          >
            👁 Palyginti
          </Button>
          <div className="ml-auto flex gap-1">
            <Button variant="ghost" disabled={!doc?.canUndo} onClick={() => { doc?.undo(); bump(); }}>↶ Atšaukti</Button>
            <Button variant="ghost" disabled={!doc?.canRedo} onClick={() => { doc?.redo(); bump(); }}>↷ Grąžinti</Button>
          </div>
        </div>
        <div className="relative min-h-0 flex-1">
          {doc ? (
            <MaskCanvas doc={doc} tool={tool} size={size} hardness={hardness} rev={rev} onStrokeEnd={bump} />
          ) : (
            <div className="grid h-full place-items-center p-8 text-center">
              <div>
                <h2 className="text-lg font-semibold text-neutral-200">Fono šalinimas</h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-neutral-500">Įkelkite vieną ar kelias nuotraukas, spauskite „Pašalinti foną“, tada rankiniu būdu patikslinkite kaukę teptukais.</p>
              </div>
            </div>
          )}
          {sel && sel.status === "processing" && (
            <div className="absolute inset-0 z-10 grid place-items-center bg-black/50">
              <div className="w-72 rounded-xl bg-neutral-900 p-4 text-center shadow-xl ring-1 ring-neutral-700">
                <div className="text-sm text-neutral-100">{sel.label || "Apdorojama…"}</div>
                <div className="mt-3 h-1.5 overflow-hidden rounded bg-neutral-700"><div className="h-full bg-amber-500 transition-all" style={{ width: `${sel.progress * 100}%` }} /></div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Dešinė: nustatymai */}
      <aside className="w-80 shrink-0 overflow-y-auto border-l border-neutral-800 bg-neutral-900">
        <Section title="1. Automatinis fono šalinimas">
          <label className="block space-y-1 text-xs text-neutral-300">
            <span>Segmentavimo variklis</span>
            <select value={providerId} onChange={(e) => setProviderId(e.target.value)} className="w-full rounded-md border border-neutral-600 bg-neutral-900 px-2 py-1.5 text-xs text-neutral-100 outline-none focus:border-amber-500">
              {PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <p className="text-[11px] leading-relaxed text-neutral-500">{provider.description}</p>
          {providerId === "classic" && <Slider label="Jautrumas (daugiau šalina)" value={sensitivity} min={0} max={100} onChange={setSensitivity} />}
          {providerId === "remote" && (
            <div className="space-y-2">
              <input value={endpoint} onChange={(e) => setEndpoint(e.target.value)} placeholder="https://…/remove-background" className="w-full rounded-md border border-neutral-600 bg-neutral-900 px-2 py-1.5 text-xs text-neutral-100 outline-none focus:border-amber-500" />
              <input value={auth} onChange={(e) => setAuth(e.target.value)} placeholder="Authorization antraštė (nebūtina)" className="w-full rounded-md border border-neutral-600 bg-neutral-900 px-2 py-1.5 text-xs text-neutral-100 outline-none focus:border-amber-500" />
            </div>
          )}
          <Button variant="primary" size="md" className="w-full" disabled={!sel || sel.status === "processing" || !!busy} onClick={() => sel && process(sel)}>
            {sel?.status === "done" ? "Apdoroti iš naujo" : "Pašalinti foną"}
          </Button>
          {sel?.status === "error" && <div className="rounded-md bg-red-500/10 px-2 py-1.5 text-[11px] text-red-300">{sel.error}</div>}
        </Section>

        <Section title="2. Rankinis maskės koregavimas">
          <p className="text-[11px] leading-relaxed text-neutral-500">Žalias apskritimas – palikti objekto dalį, raudonas – šalinti foną, geltonas trintukas atkuria automatinį rezultatą (atkuria netyčia pašalintas detales).</p>
          <Slider label="Teptuko dydis (px)" value={size} min={2} max={400} onChange={setSize} />
          <Slider label="Kraštų minkštumas" value={Math.round((1 - hardness) * 100)} min={0} max={100} onChange={(v) => setHardness(1 - v / 100)} format={(v) => `${v}%`} />
          <Slider label="Raudonos perdangos intensyvumas" value={Math.round(overlayOp * 100)} min={10} max={100} onChange={(v) => setOverlayOp(v / 100)} format={(v) => `${v}%`} />
          {view === "color" && (
            <Row label="Peržiūros fono spalva"><ColorField value={bgColor} onChange={setBgColor} swatches={["#ffffff", "#000000", "#00b140"]} /></Row>
          )}
          <div className="grid grid-cols-2 gap-1.5">
            <Button disabled={!doc || !hasResult} onClick={() => doc && (doc.setAlpha(doc.baseline.slice(), { history: true }), bump())}>Atstatyti automatinį</Button>
            <Button disabled={!doc} onClick={() => doc && (doc.setAlpha(new Uint8Array(doc.w * doc.h).fill(255), { history: true }), bump())}>Palikti viską</Button>
          </div>
        </Section>

        <Section title="3. Kraštų tobulinimas (plaukai, kontūrai)">
          <p className="text-[11px] leading-relaxed text-neutral-500">„Prilipdymas prie vaizdo“ (guided filter) pritempia kaukės kraštą prie tikrų vaizdo kontūrų ir išsaugo smulkias plaukų sruogas bei pusiau permatomas dalis.</p>
          <Slider label="Spindulys (px)" value={radius} min={1} max={40} onChange={setRadius} />
          <Slider label="Jautrumas detalėms" value={eps} min={1} max={5} step={0.5} onChange={setEps} format={(v) => (v <= 2 ? `${v} (smulkiau)` : `${v}`)} />
          <Button className="w-full" disabled={!doc || !!busy} onClick={() => runOp("Tobulinami kraštai…", (d) => maskWorker.guided(d.gray, d.alpha, d.w, d.h, radius, Math.pow(10, -eps)))}>
            Tobulinti kraštus
          </Button>
          <div className="grid grid-cols-[1fr_auto] items-end gap-2">
            <Slider label="Minkštinimas (feather, px)" value={feather} min={1} max={30} onChange={setFeather} />
            <Button disabled={!doc || !!busy} onClick={() => runOp("Minkštinama…", (d) => maskWorker.blur(d.alpha, d.w, d.h, feather))}>Taikyti</Button>
          </div>
          <div className="grid grid-cols-[1fr_auto_auto] items-end gap-2">
            <Slider label="Siaurinti / plėsti (px)" value={morphPx} min={1} max={20} onChange={setMorphPx} />
            <Button disabled={!doc || !!busy} onClick={() => runOp("Siaurinama…", (d) => maskWorker.morph(d.alpha, d.w, d.h, morphPx, false))} title="Sumažina objektą (pašalina kontūro spalvų juostą)">−</Button>
            <Button disabled={!doc || !!busy} onClick={() => runOp("Plečiama…", (d) => maskWorker.morph(d.alpha, d.w, d.h, morphPx, true))} title="Padidina objektą">+</Button>
          </div>
          <div className="space-y-2">
            <Slider label="Skaidrumo apačia (juoda)" value={levLow} min={0} max={200} onChange={(v) => setLevLow(Math.min(v, levHigh - 5))} />
            <Slider label="Skaidrumo viršus (balta)" value={levHigh} min={50} max={255} onChange={(v) => setLevHigh(Math.max(v, levLow + 5))} />
            <Button className="w-full" disabled={!doc} onClick={() => doc && (doc.levels(levLow, levHigh), bump())}>Išvalyti pusiau skaidrias dėmes</Button>
          </div>
        </Section>

        <Section title="4. Eksportas">
          <Row label="Fonas">
            <Seg value={expBg} onChange={setExpBg} options={[{ value: "transparent", label: "Skaidrus" }, { value: "color", label: "Spalva" }]} />
          </Row>
          {expBg === "color" && <Row label="Spalva"><ColorField value={expColor} onChange={setExpColor} swatches={["#ffffff", "#000000", "#00b140"]} /></Row>}
          <Check checked={expFull} onChange={setExpFull} label="Originali raiška (kaukė išplečiama)" />
          <Check checked={expCrop} onChange={setExpCrop} label="Apkirpti iki objekto ribų" />
          <Button variant="primary" size="md" className="w-full" disabled={!sel || !hasResult || !!busy} onClick={exportSel}>Eksportuoti PNG</Button>
          {items.length > 1 && <Button className="w-full" disabled={!!busy} onClick={exportAll}>Eksportuoti visas apdorotas</Button>}
          {!hasResult && sel && <p className="text-[11px] text-neutral-500">Pirmiausia pašalinkite foną (1 žingsnis).</p>}
          <p className="text-[11px] leading-relaxed text-neutral-500">Originalus failas nekeičiamas. Kaukė redaguojama darbinėje raiškoje (iki 2400 px), eksportuojant pritaikoma originaliam vaizdui.</p>
        </Section>
      </aside>

      {dropping && <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center border-4 border-dashed border-amber-500/70 bg-black/60 text-lg font-medium text-amber-300">Paleiskite nuotraukas čia</div>}
      {busy && <div className="absolute bottom-4 left-1/2 z-40 -translate-x-1/2 rounded-lg bg-neutral-800 px-4 py-2 text-sm text-neutral-100 shadow-xl ring-1 ring-neutral-600">⏳ {busy}</div>}
      {notice && !busy && <div className="absolute bottom-4 left-1/2 z-40 -translate-x-1/2 rounded-lg bg-neutral-800 px-4 py-2 text-sm text-amber-200 shadow-xl ring-1 ring-amber-500/50">{notice}</div>}
    </div>
  );
}

async function docCanvas(doc: MaskDoc): Promise<HTMLCanvasElement> {
  const c = document.createElement("canvas");
  c.width = doc.w;
  c.height = doc.h;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(doc.w, doc.h);
  img.data.set(doc.rgba);
  ctx.putImageData(img, 0, 0);
  return c;
}
