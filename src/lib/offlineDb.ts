import type { LyricLine, OfflineRecord, Track } from '../types';

const DB_NAME = 'zimba-offline-audio';
const DB_VERSION = 1;
const STORE_RECORDS = 'records';
const STORE_BLOBS = 'blobs';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_RECORDS)) {
        db.createObjectStore(STORE_RECORDS, { keyPath: 'track.id' });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open offline storage'));
  });
}

export async function listOfflineRecords(): Promise<OfflineRecord[]> {
  try {
    const db = await openDb();
    return await new Promise<OfflineRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_RECORDS, 'readonly');
      const req = tx.objectStore(STORE_RECORDS).getAll();
      req.onsuccess = () => {
        const rows = (req.result as OfflineRecord[]) || [];
        resolve(rows.sort((a, b) => b.savedAt - a.savedAt));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveOfflineTrack(
  track: Track,
  blob?: Blob | null,
  lyrics?: LyricLine[],
): Promise<OfflineRecord> {
  const db = await openDb();
  const cleanTrack: Track = { ...track };
  // Never persist ephemeral blob: URLs directly; reconstruct from IndexedDB blob store
  if (cleanTrack.cloudUrl?.startsWith('blob:')) {
    delete cleanTrack.cloudUrl;
  }

  const record: OfflineRecord = {
    track: cleanTrack,
    savedAt: Date.now(),
    hasAudioBlob: Boolean(blob),
    sizeBytes: blob ? blob.size : 0,
    lyrics,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_RECORDS, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_RECORDS).put(record);
    if (blob) {
      tx.objectStore(STORE_BLOBS).put(blob, track.id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return record;
}

export async function getOfflineBlob(trackId: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_BLOBS).get(trackId);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function removeOfflineTrack(trackId: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_RECORDS, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_RECORDS).delete(trackId);
    tx.objectStore(STORE_BLOBS).delete(trackId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllOffline(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_RECORDS, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_RECORDS).clear();
    tx.objectStore(STORE_BLOBS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
