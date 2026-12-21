const DB_NAME = 'franco_rlopez_jump_videos_v1';
const STORE_NAME = 'videos';
const DB_VERSION = 1;
const MAX_VIDEO_BYTES = 150 * 1024 * 1024; // 150 MB

interface StoredJumpVideo {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  createdAt: string;
}

function openVideoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('Este navegador no soporta almacenamiento local de videos (IndexedDB).'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('No se pudo abrir el almacén de videos.'));
  });
}

export function isValidMp4File(file: File): string | null {
  const nameLower = file.name.toLowerCase();
  const isMp4Type = file.type === 'video/mp4' || file.type === '' || file.type === 'application/mp4';
  const isMp4Ext = nameLower.endsWith('.mp4');
  if (!isMp4Ext && !isMp4Type) {
    return 'Solo se permiten archivos de video en formato MP4 (.mp4).';
  }
  if (file.size <= 0) {
    return 'El archivo de video MP4 está vacío.';
  }
  if (file.size > MAX_VIDEO_BYTES) {
    return 'El video MP4 supera el límite de 150 MB.';
  }
  return null;
}

export function isValidExternalVideoUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function saveJumpVideoFile(
  file: File,
): Promise<{ videoId: string; videoName: string }> {
  const validationErr = isValidMp4File(file);
  if (validationErr) {
    throw new Error(validationErr);
  }

  const db = await openVideoDb();
  const rand = Math.random().toString(36).slice(2, 8);
  const videoId = `vid-${Date.now().toString(36)}-${rand}`;
  const videoName = file.name.trim().slice(0, 140) || 'salto.mp4';

  const record: StoredJumpVideo = {
    id: videoId,
    fileName: videoName,
    mimeType: file.type || 'video/mp4',
    sizeBytes: file.size,
    blob: file,
    createdAt: new Date().toISOString(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo guardar el video MP4.'));
  });
  db.close();

  return { videoId, videoName };
}

export async function getJumpVideoBlobUrl(videoId: string): Promise<string | null> {
  if (!videoId.trim()) return null;
  try {
    const db = await openVideoDb();
    const record = await new Promise<StoredJumpVideo | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(videoId);
      req.onsuccess = () => resolve(req.result as StoredJumpVideo | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!record?.blob) return null;
    return URL.createObjectURL(record.blob);
  } catch {
    return null;
  }
}

export async function deleteJumpVideo(videoId: string): Promise<void> {
  if (!videoId.trim()) return;
  try {
    const db = await openVideoDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(videoId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Best-effort cleanup
  }
}

export async function clearAllJumpVideos(): Promise<void> {
  try {
    const db = await openVideoDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Best-effort cleanup
  }
}
