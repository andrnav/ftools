"use client";
import { create } from "zustand";
import {
  DEFAULT_ADJUST,
  DEFAULT_BG,
  DEFAULT_CROP,
  type Adjustments,
  type AssetMeta,
  type CollageItem,
  type CollageProject,
  type PageSettings,
  type Rect,
  type Unit,
} from "./types";
import { idb } from "@/lib/images/idb";
import { assetRegistry, buildFromBlob, importImageFile, isSupportedImage } from "@/lib/images/import";
import { assignSlots, generateVariants, insertSlot, slotAfterRemoval, type LayoutVariant } from "./layouts";
import { contentAspect } from "./geometry";
import { uid } from "@/lib/units";
import { clearRenderCache } from "./render";

export type RightTab = "layout" | "page" | "background" | "photo" | "export";
export type LeftTab = "library" | "layers";

export interface UiState {
  unit: Unit;
  zoom: number; // 1 = sutalpinti ekrane
  showGrid: boolean;
  gridMm: number;
  snap: boolean;
  showGuides: boolean;
  cropMode: boolean;
  compareId: string | null;
  swapMode: boolean;
  rightTab: RightTab;
  leftTab: LeftTab;
  adjustClipboard: Adjustments | null;
  busy: string | null;
  notice: string | null;
}

interface Store {
  project: CollageProject | null;
  past: CollageProject[];
  future: CollageProject[];
  selection: string[];
  ui: UiState;
  assetsVersion: number;
  recent: CollageProject[];
  saveState: "saved" | "saving" | "idle";
  previewSlots: Rect[] | null;
  setPreviewSlots: (s: Rect[] | null) => void;

  setUi: (p: Partial<UiState>) => void;
  notify: (msg: string | null) => void;
  setSelection: (ids: string[]) => void;
  refreshRecent: () => Promise<void>;
  createProject: (name: string, page: PageSettings) => Promise<void>;
  openProject: (id: string) => Promise<void>;
  closeProject: () => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  saveNow: () => Promise<void>;
  mutate: (fn: (draft: CollageProject) => void, opts?: { key?: string; noHistory?: boolean }) => void;
  checkpoint: () => void;
  undo: () => void;
  redo: () => void;
  addFiles: (files: File[]) => Promise<void>;
  removeAsset: (id: string) => void;
  moveAsset: (id: string, dir: -1 | 1) => void;
  addItem: (assetId: string) => void;
  addAllUnused: () => void;
  removeItems: (ids: string[]) => void;
  moveItem: (id: string, dir: -1 | 1) => void;
  replaceItemFromFile: (itemId: string, file: File) => Promise<void>;
  applyLayout: (v: LayoutVariant, smart: boolean) => void;
  setBackgroundImage: (file: File) => Promise<void>;
}

let lastKey: string | undefined;
let lastAt = 0;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

export function newItem(assetId: string, slot: Rect): CollageItem {
  return {
    id: uid(),
    assetId,
    slot,
    locked: false,
    hidden: false,
    crop: { ...DEFAULT_CROP },
    adjust: { ...DEFAULT_ADJUST },
    border: null,
  };
}

export const useStore = create<Store>((set, get) => ({
  project: null,
  past: [],
  future: [],
  selection: [],
  assetsVersion: 0,
  recent: [],
  saveState: "idle",
  previewSlots: null,
  setPreviewSlots: (s) => set({ previewSlots: s }),
  ui: {
    unit: "cm",
    zoom: 1,
    showGrid: false,
    gridMm: 10,
    snap: true,
    showGuides: true,
    cropMode: false,
    compareId: null,
    swapMode: false,
    rightTab: "layout",
    leftTab: "library",
    adjustClipboard: null,
    busy: null,
    notice: null,
  },

  setUi: (p) => set((s) => ({ ui: { ...s.ui, ...p } })),
  notify: (msg) => {
    set((s) => ({ ui: { ...s.ui, notice: msg } }));
    if (msg) setTimeout(() => get().ui.notice === msg && set((s) => ({ ui: { ...s.ui, notice: null } })), 5000);
  },
  setSelection: (ids) => set((s) => ({ selection: ids, ui: ids.length === 1 && ids[0] === s.selection[0] ? s.ui : { ...s.ui, cropMode: false, swapMode: false } })),

  refreshRecent: async () => {
    try {
      const list = await idb.listProjects();
      list.sort((a, b) => b.updatedAt - a.updatedAt);
      set({ recent: list });
    } catch {
      set({ recent: [] });
    }
  },

  createProject: async (name, page) => {
    const now = Date.now();
    const project: CollageProject = {
      id: uid(),
      name: name || "Naujas koliažas",
      page,
      bg: { ...DEFAULT_BG },
      assets: [],
      items: [],
      layoutName: "",
      seed: 1,
      createdAt: now,
      updatedAt: now,
    };
    assetRegistry.clear();
    clearRenderCache();
    await idb.putProject(project);
    set((s) => ({ project, past: [], future: [], selection: [], ui: { ...s.ui, zoom: 1, rightTab: "layout", leftTab: "library", cropMode: false } }));
  },

  openProject: async (id) => {
    set((s) => ({ ui: { ...s.ui, busy: "Atidaromas projektas…" } }));
    try {
      const p = await idb.getProject(id);
      if (!p) throw new Error("Projektas nerastas");
      assetRegistry.clear();
      clearRenderCache();
      for (const meta of p.assets) {
        const sb = await idb.getBlob(meta.id);
        if (!sb) continue;
        const built = await buildFromBlob(sb.blob, meta.name);
        assetRegistry.set({ id: meta.id, blob: sb.blob, proxy: built.proxy, thumbUrl: built.thumbUrl, width: meta.width, height: meta.height });
      }
      set((s) => ({
        project: p,
        past: [],
        future: [],
        selection: [],
        assetsVersion: s.assetsVersion + 1,
        ui: { ...s.ui, zoom: 1, busy: null, cropMode: false },
      }));
    } catch (e) {
      set((s) => ({ ui: { ...s.ui, busy: null, notice: e instanceof Error ? e.message : "Klaida atidarant" } }));
    }
  },

  closeProject: async () => {
    await get().saveNow();
    set({ project: null, past: [], future: [], selection: [] });
    get().refreshRecent();
  },

  deleteProject: async (id) => {
    await idb.deleteProject(id);
    await get().refreshRecent();
  },

  saveNow: async () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = null;
    const p = get().project;
    if (!p) return;
    set({ saveState: "saving" });
    try {
      await idb.putProject(p);
      set({ saveState: "saved" });
    } catch {
      set({ saveState: "idle" });
    }
  },

  mutate: (fn, opts) => {
    const s = get();
    if (!s.project) return;
    const draft = structuredClone(s.project);
    fn(draft);
    draft.updatedAt = Date.now();
    let past = s.past;
    let future = s.future;
    if (!opts?.noHistory) {
      const now = Date.now();
      if (opts?.key && lastKey === opts.key && now - lastAt < 1200) {
        lastAt = now;
      } else {
        past = [...s.past.slice(-99), s.project];
        lastKey = opts?.key;
        lastAt = now;
      }
      future = [];
    }
    set({ project: draft, past, future });
  },

  checkpoint: () => {
    const s = get();
    if (!s.project) return;
    lastKey = undefined;
    set({ past: [...s.past.slice(-99), s.project], future: [] });
  },

  undo: () => {
    const s = get();
    if (!s.past.length || !s.project) return;
    const prev = s.past[s.past.length - 1];
    lastKey = undefined;
    const ids = new Set(prev.items.map((i) => i.id));
    set({ project: prev, past: s.past.slice(0, -1), future: [s.project, ...s.future], selection: s.selection.filter((i) => ids.has(i)) });
  },
  redo: () => {
    const s = get();
    if (!s.future.length || !s.project) return;
    const next = s.future[0];
    lastKey = undefined;
    const ids = new Set(next.items.map((i) => i.id));
    set({ project: next, future: s.future.slice(1), past: [...s.past, s.project], selection: s.selection.filter((i) => ids.has(i)) });
  },

  addFiles: async (files) => {
    const st = get();
    if (!st.project) return;
    const valid = files.filter(isSupportedImage);
    if (valid.length < files.length) get().notify(`Praleista nepalaikomų failų: ${files.length - valid.length}`);
    if (!valid.length) return;
    const projectId = st.project.id;
    const added: AssetMeta[] = [];
    for (let i = 0; i < valid.length; i++) {
      get().setUi({ busy: `Įkeliama ${i + 1} / ${valid.length}: ${valid[i].name}` });
      try {
        const img = await importImageFile(valid[i]);
        const id = uid();
        await idb.putBlob({ id, projectId, blob: img.blob });
        assetRegistry.set({ id, blob: img.blob, proxy: img.proxy, thumbUrl: img.thumbUrl, width: img.width, height: img.height });
        added.push({ id, name: valid[i].name, width: img.width, height: img.height, size: valid[i].size, kind: "photo" });
        set((s) => ({ assetsVersion: s.assetsVersion + 1 }));
      } catch (e) {
        get().notify(`Nepavyko įkelti „${valid[i].name}“: ${e instanceof Error ? e.message : "klaida"}`);
      }
    }
    get().setUi({ busy: null });
    if (!added.length) return;
    get().mutate((p) => {
      p.assets.push(...added);
    });
    const p = get().project!;
    if (p.items.length === 0) {
      const photos = p.assets.filter((a) => a.kind === "photo");
      const C = contentAspect(p.page);
      const aspects = photos.map((a) => a.width / a.height);
      const variants = generateVariants(aspects, C, p.seed);
      const v = variants[0];
      const slots = v ? assignSlots(v, aspects, C, false) : photos.map(() => ({ x: 0, y: 0, w: 1, h: 1 }));
      get().mutate((d) => {
        d.items = photos.map((a, i) => newItem(a.id, slots[i]));
        d.layoutName = v?.name ?? "";
      });
      get().setUi({ rightTab: "layout" });
    }
  },

  removeAsset: (id) => {
    get().mutate((p) => {
      p.assets = p.assets.filter((a) => a.id !== id);
      const removedItems = p.items.filter((i) => i.assetId === id);
      for (const it of removedItems) {
        const others = p.items.filter((x) => x.id !== it.id);
        const upd = slotAfterRemoval(it.slot, others.map((o) => o.slot));
        others.forEach((o, i) => (o.slot = upd[i]));
        p.items = others;
      }
      if (p.bg.imageAssetId === id) {
        p.bg.imageAssetId = null;
        p.bg.mode = "solid";
      }
    });
    set((s) => ({ selection: s.selection.filter((sid) => get().project?.items.some((i) => i.id === sid)) }));
  },

  moveAsset: (id, dir) => {
    get().mutate((p) => {
      const i = p.assets.findIndex((a) => a.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= p.assets.length) return;
      [p.assets[i], p.assets[j]] = [p.assets[j], p.assets[i]];
    });
  },

  addItem: (assetId) => {
    const p = get().project;
    if (!p) return;
    const C = contentAspect(p.page);
    let created: CollageItem | null = null;
    get().mutate((d) => {
      const { slots, created: slot } = insertSlot(d.items.map((i) => i.slot), C);
      d.items.forEach((it, i) => (it.slot = slots[i]));
      created = newItem(assetId, slot);
      d.items.push(created);
    });
    if (created) set({ selection: [(created as CollageItem).id] });
  },

  addAllUnused: () => {
    const p = get().project;
    if (!p) return;
    const used = new Set(p.items.map((i) => i.assetId));
    const unused = p.assets.filter((a) => a.kind === "photo" && !used.has(a.id));
    unused.forEach((a) => get().addItem(a.id));
  },

  removeItems: (ids) => {
    get().mutate((p) => {
      for (const id of ids) {
        const it = p.items.find((i) => i.id === id);
        if (!it) continue;
        const others = p.items.filter((x) => x.id !== id);
        const upd = slotAfterRemoval(it.slot, others.map((o) => o.slot));
        others.forEach((o, i) => (o.slot = upd[i]));
        p.items = others;
      }
    });
    set((s) => ({ selection: s.selection.filter((x) => !ids.includes(x)) }));
  },

  moveItem: (id, dir) => {
    get().mutate((p) => {
      const i = p.items.findIndex((a) => a.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= p.items.length) return;
      [p.items[i], p.items[j]] = [p.items[j], p.items[i]];
    });
  },

  replaceItemFromFile: async (itemId, file) => {
    const p = get().project;
    if (!p) return;
    if (!isSupportedImage(file)) return get().notify("Nepalaikomas failo formatas");
    get().setUi({ busy: `Įkeliama: ${file.name}` });
    try {
      const img = await importImageFile(file);
      const id = uid();
      await idb.putBlob({ id, projectId: p.id, blob: img.blob });
      assetRegistry.set({ id, blob: img.blob, proxy: img.proxy, thumbUrl: img.thumbUrl, width: img.width, height: img.height });
      set((s) => ({ assetsVersion: s.assetsVersion + 1 }));
      get().mutate((d) => {
        d.assets.push({ id, name: file.name, width: img.width, height: img.height, size: file.size, kind: "photo" });
        const it = d.items.find((i) => i.id === itemId);
        if (it) {
          it.assetId = id;
          it.crop = { ...DEFAULT_CROP };
        }
      });
    } catch (e) {
      get().notify(e instanceof Error ? e.message : "Klaida");
    }
    get().setUi({ busy: null });
  },

  applyLayout: (v, smart) => {
    const p = get().project;
    if (!p) return;
    const C = contentAspect(p.page);
    const aspects = p.items.map((it) => {
      const a = p.assets.find((x) => x.id === it.assetId);
      return a ? a.width / a.height : 1;
    });
    const slots = assignSlots(v, aspects, C, smart);
    get().mutate((d) => {
      d.items.forEach((it, i) => {
        it.slot = slots[i];
        it.crop = { ...DEFAULT_CROP, rot: it.crop.rot };
      });
      d.layoutName = v.name;
    });
  },

  setBackgroundImage: async (file) => {
    const p = get().project;
    if (!p) return;
    get().setUi({ busy: `Įkeliamas fonas: ${file.name}` });
    try {
      const img = await importImageFile(file);
      const id = uid();
      await idb.putBlob({ id, projectId: p.id, blob: img.blob });
      assetRegistry.set({ id, blob: img.blob, proxy: img.proxy, thumbUrl: img.thumbUrl, width: img.width, height: img.height });
      set((s) => ({ assetsVersion: s.assetsVersion + 1 }));
      get().mutate((d) => {
        d.assets.push({ id, name: file.name, width: img.width, height: img.height, size: file.size, kind: "background" });
        d.bg.mode = "image";
        d.bg.imageAssetId = id;
      });
    } catch (e) {
      get().notify(e instanceof Error ? e.message : "Klaida");
    }
    get().setUi({ busy: null });
  },
}));

// Automatinis išsaugojimas (IndexedDB), debounce
let prevProject: CollageProject | null = null;
useStore.subscribe((s) => {
  if (s.project && s.project !== prevProject) {
    prevProject = s.project;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      useStore.getState().saveNow();
    }, 900);
  } else if (!s.project) {
    prevProject = null;
  }
});
