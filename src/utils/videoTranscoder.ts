import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';

const CORE_CDN_BASES = [
  'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm',
  'https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm',
  'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm',
] as const;

let singletonFfmpeg: FFmpeg | null = null;
let loadPromise: Promise<FFmpeg> | null = null;
let activeQueue: Promise<unknown> = Promise.resolve();

async function getLoadedFfmpeg(onStatus?: (message: string) => void): Promise<FFmpeg> {
  if (singletonFfmpeg?.loaded) {
    return singletonFfmpeg;
  }
  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = (async () => {
    const ffmpeg = new FFmpeg();
    let lastError: unknown = null;

    for (const baseUrl of CORE_CDN_BASES) {
      try {
        onStatus?.('Cargando convertidor de video...');
        const [coreURL, wasmURL] = await Promise.all([
          toBlobURL(`${baseUrl}/ffmpeg-core.js`, 'text/javascript'),
          toBlobURL(`${baseUrl}/ffmpeg-core.wasm`, 'application/wasm'),
        ]);
        await ffmpeg.load({ coreURL, wasmURL });
        singletonFfmpeg = ffmpeg;
        return ffmpeg;
      } catch (err) {
        lastError = err;
      }
    }

    loadPromise = null;
    throw lastError instanceof Error
      ? lastError
      : new Error('No se pudo cargar el convertidor de video en este navegador.');
  })();

  return loadPromise;
}

export interface TranscodeOptions {
  maxWidth?: number;
  crf?: number;
  onStatus?: (message: string) => void;
  onProgress?: (percent: number) => void;
}

/**
 * Quickly probes whether the current browser can natively decode a video track
 * from the given Blob (returns false for mp4v, Kinovea/OpenCV exports, HEVC on Chrome, etc.).
 */
export function probeVideoPlayable(blob: Blob, timeoutMs = 3500): Promise<boolean> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    let settled = false;
    const finish = (playable: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.onloadedmetadata = null;
      video.onloadeddata = null;
      video.onerror = null;
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
      resolve(playable);
    };

    const timer = window.setTimeout(() => finish(false), timeoutMs);

    video.onloadedmetadata = () => {
      // A supported video track always reports non-zero dimensions
      finish(video.videoWidth > 0 && video.videoHeight > 0);
    };
    video.onerror = () => finish(false);
    video.src = url;
    video.load();
  });
}

/**
 * Converts an incompatible or oversized MP4/MOV/HEVC/mp4v video Blob into a universally
 * playable, mobile-ready web H.264 (yuv420p, +faststart) MP4 Blob using single-threaded FFmpeg WASM.
 * Serializes conversions via an internal queue so concurrent requests never collide.
 */
export function transcodeMp4ToH264(
  sourceBlob: Blob,
  options?: TranscodeOptions,
): Promise<Blob> {
  const maxWidth = options?.maxWidth ?? 720;
  const crf = options?.crf ?? 27;

  const run = async (): Promise<Blob> => {
    const ffmpeg = await getLoadedFfmpeg(options?.onStatus);

    const progressListener = ({ progress }: { progress: number }) => {
      if (typeof progress === 'number' && Number.isFinite(progress)) {
        const clamped = Math.max(1, Math.min(99, Math.round(progress * 100)));
        options?.onProgress?.(clamped);
      }
    };

    const uid = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const inputName = `in-${uid}.mp4`;
    const outputName = `out-${uid}.mp4`;
    const scaleFilter = `scale='min(${maxWidth},iw)':-2`;

    ffmpeg.on('progress', progressListener);
    try {
      options?.onStatus?.('Optimizando video a formato compatible (H.264)...');
      options?.onProgress?.(5);

      const inputBytes = new Uint8Array(await sourceBlob.arrayBuffer());
      await ffmpeg.writeFile(inputName, inputBytes);

      // First try preserving audio (AAC) + compact H.264 yuv420p for universal mobile & PC playback
      let exitCode = await ffmpeg.exec([
        '-i',
        inputName,
        '-vf',
        scaleFilter,
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        String(crf),
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        '-c:a',
        'aac',
        '-b:a',
        '64k',
        '-y',
        outputName,
      ]);

      // Fallback without audio stream (many jump-analysis tools like Kinovea/OpenCV export silent or non-standard audio)
      if (exitCode !== 0) {
        try {
          await ffmpeg.deleteFile(outputName);
        } catch {
          // Ignore if output wasn't created
        }
        exitCode = await ffmpeg.exec([
          '-i',
          inputName,
          '-vf',
          scaleFilter,
          '-c:v',
          'libx264',
          '-preset',
          'ultrafast',
          '-crf',
          String(crf),
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          '-an',
          '-y',
          outputName,
        ]);
      }

      if (exitCode !== 0) {
        throw new Error('No se pudo convertir este archivo de video a formato web H.264.');
      }

      const rawOutput = await ffmpeg.readFile(outputName);
      if (!(rawOutput instanceof Uint8Array) || rawOutput.byteLength === 0) {
        throw new Error('El video convertido resultó vacío.');
      }

      const copy = new Uint8Array(rawOutput.byteLength);
      copy.set(rawOutput);
      options?.onProgress?.(100);
      return new Blob([copy.buffer], { type: 'video/mp4' });
    } finally {
      ffmpeg.off('progress', progressListener);
      await Promise.allSettled([
        ffmpeg.deleteFile(inputName),
        ffmpeg.deleteFile(outputName),
      ]);
    }
  };

  const next = activeQueue.then(run, run);
  activeQueue = next.catch(() => undefined);
  return next;
}
