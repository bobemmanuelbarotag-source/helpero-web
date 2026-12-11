// Persistent binary media & file attachment storage backed by IndexedDB with a synchronous in-memory cache.
const DB_NAME = "helpero-media-v1";
const STORE_NAME = "images";
const DB_VERSION = 1;

const filesByRef = new Map(); // ref -> { blob, type, size, name }
const previewUrls = new WeakMap();
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === "undefined") {
    dbPromise = Promise.resolve(null);
    return dbPromise;
  }
  dbPromise = new Promise(resolve => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "ref" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function putEntry(entry) {
  const db = await openDb();
  if (!db) return;
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Failed to persist file."));
  });
}

async function deleteEntry(ref) {
  const db = await openDb();
  if (!db) return;
  await new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(ref);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function initializeMedia() {
  const db = await openDb();
  if (!db) return;
  await new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const request = tx.objectStore(STORE_NAME).getAll();
      request.onsuccess = () => {
        const entries = Array.isArray(request.result) ? request.result : [];
        for (const entry of entries) {
          if (entry?.ref && entry.buffer) {
            const type = entry.type || "application/octet-stream";
            const blob = new Blob([entry.buffer], { type });
            filesByRef.set(entry.ref, {
              blob,
              type,
              size: entry.size || blob.size,
              name: entry.name || "attachment",
            });
          }
        }
        resolve();
      };
      request.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function withImages(files, save) {
  const prepared = await Promise.all(files.map(async file => {
    const ref = crypto.randomUUID();
    const buffer = await file.arrayBuffer();
    const type = file.type || "application/octet-stream";
    const name = file.name || "attachment";
    const blob = new Blob([buffer], { type });
    const size = file.size || blob.size;
    return {
      ref,
      record: { blob, type, size, name },
      entry: { ref, buffer, type, size, name },
    };
  }));

  const refs = prepared.map(item => item.ref);
  try {
    for (const item of prepared) {
      filesByRef.set(item.ref, item.record);
      await putEntry(item.entry);
    }
    return await save(refs);
  } catch (error) {
    await forgetImages(refs);
    throw error;
  }
}

export async function forgetImage(ref) {
  if (!ref) return;
  filesByRef.delete(ref);
  await deleteEntry(ref);
}

export async function forgetImages(refs) {
  await Promise.allSettled((refs ?? []).filter(Boolean).map(ref => forgetImage(ref)));
}

export function imageMetadata(ref) {
  const record = filesByRef.get(ref);
  return record ? { type: record.type, size: record.size, name: record.name } : null;
}

export function fileBlobByRef(ref) {
  return filesByRef.get(ref) ?? null;
}

export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function previewImage(file, alt, fallback) {
  const image = document.createElement("img");
  image.alt = alt;
  const url = URL.createObjectURL(file);
  previewUrls.set(image, url);
  image.addEventListener("error", () => {
    releasePreview(image);
    if (fallback) image.replaceWith(fallback());
  }, { once: true });
  image.src = url;
  return image;
}

export function imageByRef(ref, alt, fallback) {
  const record = filesByRef.get(ref);
  return record?.blob && record.type.startsWith("image/") ? previewImage(record.blob, alt, fallback) : null;
}

export function downloadAttachmentByRef(ref, fallbackName = "attachment") {
  const record = filesByRef.get(ref);
  if (!record?.blob) return false;
  const url = URL.createObjectURL(record.blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = record.name || fallbackName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

function releasePreview(image) {
  const url = previewUrls.get(image);
  if (url) {
    URL.revokeObjectURL(url);
    previewUrls.delete(image);
  }
}

export function releasePreviews(container) {
  for (const image of container.querySelectorAll("img")) releasePreview(image);
}
