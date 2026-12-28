// Minimalus IndexedDB apvalkalas: projektai ir nuotraukų failai (blob) saugomi lokaliai naršyklėje.
import type { CollageProject } from "@/lib/collage/types";

const DB_NAME = "foto-collage-studio";
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("projects")) db.createObjectStore("projects", { keyPath: "id" });
      if (!db.objectStoreNames.contains("blobs")) {
        const s = db.createObjectStore("blobs", { keyPath: "id" });
        s.createIndex("projectId", "projectId");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const r = fn(t.objectStore(store));
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      })
  );
}

export interface StoredBlob {
  id: string;
  projectId: string;
  blob: Blob;
}

export const idb = {
  putProject: (p: CollageProject) => tx("projects", "readwrite", (s) => s.put(p)),
  getProject: (id: string) => tx<CollageProject | undefined>("projects", "readonly", (s) => s.get(id)),
  listProjects: () => tx<CollageProject[]>("projects", "readonly", (s) => s.getAll()),
  putBlob: (b: StoredBlob) => tx("blobs", "readwrite", (s) => s.put(b)),
  getBlob: (id: string) => tx<StoredBlob | undefined>("blobs", "readonly", (s) => s.get(id)),
  deleteBlob: (id: string) => tx("blobs", "readwrite", (s) => s.delete(id)),
  async deleteProject(id: string) {
    const db = await open();
    await new Promise<void>((resolve, reject) => {
      const t = db.transaction(["projects", "blobs"], "readwrite");
      t.objectStore("projects").delete(id);
      const idx = t.objectStore("blobs").index("projectId");
      const cur = idx.openKeyCursor(IDBKeyRange.only(id));
      cur.onsuccess = () => {
        const c = cur.result;
        if (c) {
          t.objectStore("blobs").delete(c.primaryKey);
          c.continue();
        }
      };
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
    });
  },
};
