import {
  Bytes,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { probeVideoPlayable, transcodeMp4ToH264 } from './videoTranscoder';

const DB_NAME = 'franco_rlopez_jump_videos_v1';
const STORE_NAME = 'videos';
const DB_VERSION = 1;
const MAX_INPUT_VIDEO_BYTES = 150 * 1024 * 1024; // 150 MB raw input (compressed before cloud upload)
export const MAX_CLOUD_VIDEO_BYTES = 12 * 1024 * 1024; // 12 MB cloud limit (<= 22 chunks x 600 KB)
const AUTO_COMPRESS_THRESHOLD_BYTES = 4 * 1024 * 1024; // 4 MB
const CLOUD_CHUNK_BYTES = 600_000; // 600 KB binary chunks (Firestore rule cap: 700,000 bytes)
const MAX_CLOUD_CHUNKS = 22;

interface StoredJumpVideo {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  createdAt: string;
}

export interface VideoProgressCallbacks {
  onStatus?: (message: string) => void;
  onProgress?: (percent: number) => void;
}

function openVideoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('Este navegador no soporta almacenamiento local de videos (IndexedDB).'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(STORE_NAME)) {
        idb.createObjectStore(STORE_NAME, { keyPath: 'id' });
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
  if (file.size > MAX_INPUT_VIDEO_BYTES) {
    return 'El video MP4 supera el límite de 150 MB.';
  }
  return null;
}

export type ExternalVideoPlayback =
  | {
      kind: 'embed';
      embedUrl: string;
      openUrl: string;
      provider: 'Google Drive' | 'YouTube' | 'Vimeo';
    }
  | {
      kind: 'video';
      src: string;
      openUrl: string;
    };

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

/**
 * Resolves a validated https:// video link into either a direct playable <video> stream
 * (including Dropbox raw links) or a safe embed iframe URL (Google Drive, YouTube, Vimeo).
 */
export function resolveExternalVideoPlayback(rawUrl: string): ExternalVideoPlayback | null {
  const trimmed = rawUrl.trim();
  if (!isValidExternalVideoUrl(trimmed)) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

  // Google Drive share links -> official /preview embed
  if (host === 'drive.google.com') {
    const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
    const queryId = parsed.searchParams.get('id');
    const driveId = fileMatch?.[1] ?? (queryId && /^[a-zA-Z0-9_-]{10,}$/.test(queryId) ? queryId : null);
    if (driveId) {
      return {
        kind: 'embed',
        embedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
        openUrl: trimmed,
        provider: 'Google Drive',
      };
    }
  }

  // YouTube & YouTube Shorts -> youtube-nocookie embed
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
    let ytId: string | null = null;
    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
      if (/^[a-zA-Z0-9_-]{6,20}$/.test(seg)) ytId = seg;
    } else if (parsed.pathname.startsWith('/shorts/')) {
      const seg = parsed.pathname.split('/')[2] ?? '';
      if (/^[a-zA-Z0-9_-]{6,20}$/.test(seg)) ytId = seg;
    } else if (parsed.pathname.startsWith('/embed/')) {
      const seg = parsed.pathname.split('/')[2] ?? '';
      if (/^[a-zA-Z0-9_-]{6,20}$/.test(seg)) ytId = seg;
    } else {
      const v = parsed.searchParams.get('v') ?? '';
      if (/^[a-zA-Z0-9_-]{6,20}$/.test(v)) ytId = v;
    }
    if (ytId) {
      return {
        kind: 'embed',
        embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}`,
        openUrl: trimmed,
        provider: 'YouTube',
      };
    }
  }

  // Vimeo -> player.vimeo.com embed
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const vimeoMatch = parsed.pathname.match(/\/(?:video\/)?(\d{5,15})/);
    if (vimeoMatch?.[1]) {
      return {
        kind: 'embed',
        embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
        openUrl: trimmed,
        provider: 'Vimeo',
      };
    }
  }

  // Dropbox share links -> direct raw stream (?raw=1)
  if (host === 'dropbox.com' || host.endsWith('.dropbox.com')) {
    const directUrl = new URL(parsed.toString());
    directUrl.searchParams.delete('dl');
    directUrl.searchParams.set('raw', '1');
    return {
      kind: 'video',
      src: directUrl.toString(),
      openUrl: trimmed,
    };
  }

  return {
    kind: 'video',
    src: trimmed,
    openUrl: trimmed,
  };
}

export async function cacheJumpVideoBlob(
  videoId: string,
  blob: Blob,
  fileName?: string,
): Promise<void> {
  if (!videoId.trim() || blob.size <= 0) return;
  try {
    const buffer = await blob.arrayBuffer();
    const detached = new Blob([buffer], { type: 'video/mp4' });
    const idb = await openVideoDb();
    const record: StoredJumpVideo = {
      id: videoId,
      fileName: (fileName ?? 'salto.mp4').trim().slice(0, 140) || 'salto.mp4',
      mimeType: 'video/mp4',
      sizeBytes: detached.size,
      blob: detached,
      createdAt: new Date().toISOString(),
    };
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('No se pudo guardar el video en caché local.'));
    });
    idb.close();
  } catch {
    // Best-effort local cache (private browsing may restrict IndexedDB)
  }
}

export async function saveJumpVideoFile(
  file: File,
): Promise<{ videoId: string; videoName: string }> {
  const validationErr = isValidMp4File(file);
  if (validationErr) {
    throw new Error(validationErr);
  }

  const buffer = await file.arrayBuffer();
  if (buffer.byteLength <= 0) {
    throw new Error('No se pudieron leer los datos del archivo MP4.');
  }
  const mimeType =
    file.type && file.type.startsWith('video/') ? file.type : 'video/mp4';
  const detachedBlob = new Blob([buffer], { type: mimeType });

  const idb = await openVideoDb();
  const rand = Math.random().toString(36).slice(2, 8);
  const videoId = `vid-${Date.now().toString(36)}-${rand}`;
  const videoName = file.name.trim().slice(0, 140) || 'salto.mp4';

  const record: StoredJumpVideo = {
    id: videoId,
    fileName: videoName,
    mimeType,
    sizeBytes: detachedBlob.size,
    blob: detachedBlob,
    createdAt: new Date().toISOString(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = idb.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo guardar el video MP4.'));
  });
  idb.close();

  return { videoId, videoName };
}

export async function getJumpVideoBlobUrl(videoId: string): Promise<string | null> {
  if (!videoId.trim()) return null;
  try {
    const idb = await openVideoDb();
    const record = await new Promise<StoredJumpVideo | undefined>((resolve, reject) => {
      const tx = idb.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(videoId);
      req.onsuccess = () => resolve(req.result as StoredJumpVideo | undefined);
      req.onerror = () => reject(req.error);
    });
    idb.close();
    if (!record?.blob) return null;

    const bytes = await record.blob.arrayBuffer();
    if (bytes.byteLength <= 0) return null;
    const mimeType =
      record.mimeType && record.mimeType.startsWith('video/')
        ? record.mimeType
        : 'video/mp4';
    const playableBlob = new Blob([bytes], { type: mimeType });
    return URL.createObjectURL(playableBlob);
  } catch {
    return null;
  }
}

export async function getJumpVideoBlob(
  videoId: string,
): Promise<{ blob: Blob; fileName: string } | null> {
  if (!videoId.trim()) return null;
  try {
    const idb = await openVideoDb();
    const record = await new Promise<StoredJumpVideo | undefined>((resolve, reject) => {
      const tx = idb.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(videoId);
      req.onsuccess = () => resolve(req.result as StoredJumpVideo | undefined);
      req.onerror = () => reject(req.error);
    });
    idb.close();
    if (!record?.blob) return null;
    const bytes = await record.blob.arrayBuffer();
    if (bytes.byteLength <= 0) return null;
    return {
      blob: new Blob([bytes], { type: record.mimeType || 'video/mp4' }),
      fileName: record.fileName || 'salto.mp4',
    };
  } catch {
    return null;
  }
}

export async function replaceJumpVideoBlob(videoId: string, nextBlob: Blob): Promise<void> {
  if (!videoId.trim() || nextBlob.size <= 0) return;
  const buffer = await nextBlob.arrayBuffer();
  const detached = new Blob([buffer], { type: 'video/mp4' });
  const idb = await openVideoDb();
  const existing = await new Promise<StoredJumpVideo | undefined>((resolve, reject) => {
    const tx = idb.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(videoId);
    req.onsuccess = () => resolve(req.result as StoredJumpVideo | undefined);
    req.onerror = () => reject(req.error);
  });
  const updated: StoredJumpVideo = {
    id: videoId,
    fileName: existing?.fileName || 'salto.mp4',
    mimeType: 'video/mp4',
    sizeBytes: detached.size,
    blob: detached,
    createdAt: existing?.createdAt || new Date().toISOString(),
  };
  await new Promise<void>((resolve, reject) => {
    const tx = idb.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(updated);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo actualizar el video convertido.'));
  });
  idb.close();
}

export async function deleteJumpVideo(videoId: string): Promise<void> {
  if (!videoId.trim()) return;
  try {
    const idb = await openVideoDb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(videoId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    idb.close();
  } catch {
    // Best-effort cleanup
  }
}

export async function clearAllJumpVideos(): Promise<void> {
  try {
    const idb = await openVideoDb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    idb.close();
  } catch {
    // Best-effort cleanup
  }
}

// --- Firestore Cloud Video Sync (Cross-Device Playback for PC & Mobile) ---

export async function hasCloudJumpVideo(patientId: string, videoId: string): Promise<boolean> {
  if (!patientId.trim() || !videoId.trim() || !auth.currentUser) return false;
  try {
    const metaRef = doc(db, 'patients', patientId, 'jumpVideos', videoId);
    const snap = await getDoc(metaRef);
    return snap.exists();
  } catch {
    return false;
  }
}

export async function deleteCloudJumpVideo(patientId: string, videoId: string): Promise<void> {
  if (!patientId.trim() || !videoId.trim()) return;
  const user = auth.currentUser;
  if (!user || user.isAnonymous) return;

  try {
    const chunksCol = collection(db, 'patients', patientId, 'jumpVideos', videoId, 'chunks');
    const chunkSnap = await getDocs(
      query(chunksCol, where('patientId', '==', patientId), limit(25)),
    );
    if (!chunkSnap.empty) {
      const batch = writeBatch(db);
      for (const d of chunkSnap.docs) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
  } catch {
    // Ignore if chunks don't exist or already deleted
  }

  try {
    await deleteDoc(doc(db, 'patients', patientId, 'jumpVideos', videoId));
  } catch {
    // Ignore if manifest doesn't exist
  }
}

export async function deleteAllCloudJumpVideosForPatient(patientId: string): Promise<void> {
  if (!patientId.trim()) return;
  const user = auth.currentUser;
  if (!user || user.isAnonymous) return;

  try {
    const videosCol = collection(db, 'patients', patientId, 'jumpVideos');
    while (true) {
      const snap = await getDocs(
        query(videosCol, where('patientId', '==', patientId), limit(50)),
      );
      if (snap.empty) break;
      for (const d of snap.docs) {
        await deleteCloudJumpVideo(patientId, d.id);
      }
      if (snap.docs.length < 50) break;
    }
  } catch {
    // Best-effort cleanup
  }
}

/**
 * Uploads an already web-compatible MP4 Blob to Firestore as bounded binary Bytes chunks
 * so any authorized device (PC or patient phone) can download, cache, and play it.
 */
export async function uploadJumpVideoToCloud(
  patientId: string,
  videoId: string,
  blob: Blob,
  fileName: string,
  callbacks?: VideoProgressCallbacks,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || user.isAnonymous) {
    throw new Error('Debes iniciar sesión como kinesiólogo para subir videos a la nube.');
  }
  if (!patientId.trim() || !videoId.trim()) {
    throw new Error('Identificador de paciente o video inválido.');
  }

  const rawBytes = new Uint8Array(await blob.arrayBuffer());
  if (rawBytes.byteLength <= 0) {
    throw new Error('El video MP4 está vacío.');
  }
  if (rawBytes.byteLength > MAX_CLOUD_VIDEO_BYTES) {
    throw new Error(
      'El video supera el límite de 12 MB para sincronización en la nube. Recorta el clip del salto o usa un enlace de Google Drive / YouTube.',
    );
  }

  const chunkCount = Math.ceil(rawBytes.byteLength / CLOUD_CHUNK_BYTES);
  if (chunkCount < 1 || chunkCount > MAX_CLOUD_CHUNKS) {
    throw new Error('El video excede el tamaño máximo permitido en la nube.');
  }

  callbacks?.onStatus?.('Subiendo video MP4 a la nube...');
  callbacks?.onProgress?.(5);

  // Clean up any stale chunks/manifest if re-uploading under the same videoId
  await deleteCloudJumpVideo(patientId, videoId);

  const safeName = fileName.trim().slice(0, 140) || 'salto.mp4';

  for (let i = 0; i < chunkCount; i += 1) {
    const start = i * CLOUD_CHUNK_BYTES;
    const end = Math.min(rawBytes.byteLength, start + CLOUD_CHUNK_BYTES);
    const slice = rawBytes.slice(start, end);
    const chunkRef = doc(
      db,
      'patients',
      patientId,
      'jumpVideos',
      videoId,
      'chunks',
      `chunk-${i}`,
    );
    await setDoc(chunkRef, {
      patientId,
      kinesiologistId: user.uid,
      videoId,
      index: i,
      data: Bytes.fromUint8Array(slice),
      createdAt: serverTimestamp(),
    });
    const pct = Math.min(92, Math.round(((i + 1) / chunkCount) * 88) + 4);
    callbacks?.onProgress?.(pct);
  }

  // Write metadata manifest LAST so readers never observe a half-uploaded video
  const metaRef = doc(db, 'patients', patientId, 'jumpVideos', videoId);
  await setDoc(metaRef, {
    patientId,
    kinesiologistId: user.uid,
    videoId,
    fileName: safeName,
    mimeType: 'video/mp4',
    sizeBytes: rawBytes.byteLength,
    chunkCount,
    createdAt: serverTimestamp(),
  });

  callbacks?.onProgress?.(100);
}

/**
 * Downloads a cloud-synced MP4 video from Firestore, caches it in local IndexedDB
 * for zero-cost repeat playback, and returns the assembled Blob.
 */
export async function downloadJumpVideoFromCloud(
  patientId: string,
  videoId: string,
  callbacks?: VideoProgressCallbacks,
): Promise<{ blob: Blob; fileName: string } | null> {
  if (!patientId.trim() || !videoId.trim() || !auth.currentUser) return null;

  callbacks?.onStatus?.('Descargando video desde la nube...');
  callbacks?.onProgress?.(8);

  const metaRef = doc(db, 'patients', patientId, 'jumpVideos', videoId);
  const metaSnap = await getDoc(metaRef);
  if (!metaSnap.exists()) {
    return null;
  }

  const meta = metaSnap.data() as {
    fileName?: string;
    chunkCount?: number;
    sizeBytes?: number;
  };
  const chunkCount = typeof meta.chunkCount === 'number' ? Math.floor(meta.chunkCount) : 0;
  if (chunkCount < 1 || chunkCount > MAX_CLOUD_CHUNKS) {
    return null;
  }

  const chunks: Uint8Array[] = new Array(chunkCount);
  let totalBytes = 0;
  let completed = 0;

  // Fetch chunks in parallel waves of 3 for fast mobile download & smooth progress updates
  const CONCURRENCY = 3;
  for (let base = 0; base < chunkCount; base += CONCURRENCY) {
    const waveIndices: number[] = [];
    for (let idx = base; idx < Math.min(chunkCount, base + CONCURRENCY); idx += 1) {
      waveIndices.push(idx);
    }

    const snaps = await Promise.all(
      waveIndices.map((idx) =>
        getDoc(doc(db, 'patients', patientId, 'jumpVideos', videoId, 'chunks', `chunk-${idx}`)),
      ),
    );

    for (let j = 0; j < waveIndices.length; j += 1) {
      const idx = waveIndices[j];
      const snap = snaps[j];
      if (!snap.exists()) {
        return null;
      }
      const rawField = snap.data().data as Bytes | Uint8Array | undefined;
      let bytes: Uint8Array | null = null;
      if (rawField && typeof (rawField as Bytes).toUint8Array === 'function') {
        bytes = (rawField as Bytes).toUint8Array();
      } else if (rawField instanceof Uint8Array) {
        bytes = rawField;
      }
      if (!bytes || bytes.byteLength === 0) {
        return null;
      }
      chunks[idx] = bytes;
      totalBytes += bytes.byteLength;
      completed += 1;
    }

    const pct = Math.min(95, Math.round((completed / chunkCount) * 85) + 10);
    callbacks?.onProgress?.(pct);
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const part of chunks) {
    combined.set(part, offset);
    offset += part.byteLength;
  }

  const fileName = (meta.fileName ?? 'salto.mp4').trim() || 'salto.mp4';
  const blob = new Blob([combined.buffer], { type: 'video/mp4' });

  // Cache locally so subsequent opens cost 0 Firestore reads
  await cacheJumpVideoBlob(videoId, blob, fileName);
  callbacks?.onProgress?.(100);

  return { blob, fileName };
}

/**
 * End-to-end kinesiologist upload pipeline:
 * 1. Validates MP4
 * 2. Probes browser playability; if incompatible codec (mp4v/HEVC) or > 4 MB, compresses to compact web H.264
 * 3. Caches locally in IndexedDB
 * 4. Uploads to Firestore Cloud so the patient can watch it on their phone
 */
export async function prepareAndUploadJumpVideo(
  patientId: string,
  file: File,
  options?: {
    existingVideoId?: string;
    onStatus?: (message: string) => void;
    onProgress?: (percent: number) => void;
  },
): Promise<{ videoId: string; videoName: string; blob: Blob }> {
  const validationErr = isValidMp4File(file);
  if (validationErr) {
    throw new Error(validationErr);
  }

  options?.onStatus?.('Analizando compatibilidad del MP4...');
  options?.onProgress?.(4);

  const buffer = await file.arrayBuffer();
  if (buffer.byteLength <= 0) {
    throw new Error('No se pudieron leer los datos del archivo MP4.');
  }

  let readyBlob: Blob = new Blob([buffer], { type: 'video/mp4' });
  const isNativelyPlayable = await probeVideoPlayable(readyBlob);

  if (!isNativelyPlayable || readyBlob.size > AUTO_COMPRESS_THRESHOLD_BYTES) {
    readyBlob = await transcodeMp4ToH264(readyBlob, {
      maxWidth: 720,
      crf: 27,
      onStatus: options?.onStatus,
      onProgress: (pct) => {
        options?.onProgress?.(Math.max(5, Math.min(58, Math.round(pct * 0.58))));
      },
    });

    // Second tighter pass if still over the 12 MB cloud limit
    if (readyBlob.size > MAX_CLOUD_VIDEO_BYTES) {
      options?.onStatus?.('Comprimiendo un poco más para sincronizar en la nube...');
      readyBlob = await transcodeMp4ToH264(readyBlob, {
        maxWidth: 540,
        crf: 31,
        onStatus: options?.onStatus,
        onProgress: (pct) => {
          options?.onProgress?.(Math.max(58, Math.min(72, 58 + Math.round(pct * 0.14))));
        },
      });
    }
  }

  if (readyBlob.size > MAX_CLOUD_VIDEO_BYTES) {
    throw new Error(
      'El video supera los 12 MB incluso optimizado. Recorta el clip del salto (3–12 seg) o pega un enlace de Google Drive / YouTube.',
    );
  }

  const videoId =
    options?.existingVideoId?.trim() ||
    `vid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const videoName = file.name.trim().slice(0, 140) || 'salto.mp4';

  await cacheJumpVideoBlob(videoId, readyBlob, videoName);

  await uploadJumpVideoToCloud(patientId, videoId, readyBlob, videoName, {
    onStatus: options?.onStatus,
    onProgress: (pct) => {
      options?.onProgress?.(Math.max(60, Math.min(100, 60 + Math.round(pct * 0.4))));
    },
  });

  return { videoId, videoName, blob: readyBlob };
}

/**
 * Ensures an existing cloud-synced MP4 video is available under `targetPatientId`.
 * - If `sourcePatientId === targetPatientId`, reuses the existing `sourceVideoId` with zero re-upload.
 * - If sending a saved/prescribed routine to a different patient, downloads (or loads from IndexedDB)
 *   and uploads a clean copy under `targetPatientId` with a fresh `videoId`.
 */
export async function cloneCloudJumpVideo(
  sourcePatientId: string | undefined,
  targetPatientId: string,
  sourceVideoId: string,
  fallbackFileName = 'video.mp4',
): Promise<{ videoId: string; videoName: string } | null> {
  const trimmedSourceId = sourceVideoId.trim();
  if (!trimmedSourceId) return null;

  if (sourcePatientId && sourcePatientId === targetPatientId) {
    return {
      videoId: trimmedSourceId,
      videoName: fallbackFileName.trim().slice(0, 140) || 'video.mp4',
    };
  }

  let blob: Blob | null = null;
  let fileName = fallbackFileName.trim().slice(0, 140) || 'video.mp4';

  const cached = await getJumpVideoBlob(trimmedSourceId);
  if (cached) {
    blob = cached.blob;
    fileName = cached.fileName || fileName;
  } else if (sourcePatientId) {
    const downloaded = await downloadJumpVideoFromCloud(sourcePatientId, trimmedSourceId);
    if (downloaded) {
      blob = downloaded.blob;
      fileName = downloaded.fileName || fileName;
    }
  }

  if (!blob) {
    return null;
  }

  const newVideoId = `vid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  await cacheJumpVideoBlob(newVideoId, blob, fileName);
  await uploadJumpVideoToCloud(targetPatientId, newVideoId, blob, fileName);

  return { videoId: newVideoId, videoName: fileName };
}

