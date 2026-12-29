import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronUp,
  Download,
  ExternalLink,
  Film,
  Loader2,
  Play,
  Video,
  VideoOff,
} from 'lucide-react';
import {
  downloadJumpVideoFromCloud,
  getJumpVideoBlob,
  getJumpVideoBlobUrl,
  replaceJumpVideoBlob,
  resolveExternalVideoPlayback,
} from '../../utils/jumpVideoStorage';
import { transcodeMp4ToH264 } from '../../utils/videoTranscoder';
import type { ExerciseVideoAttachment } from '../../types/clinical';

interface ExerciseVideoPlayerProps {
  patientId: string;
  videoUrl?: string;
  videoId?: string;
  videoName?: string;
  label?: string;
  defaultExpanded?: boolean;
  compact?: boolean;
}

const SPEED_OPTIONS = [0.5, 0.75, 1] as const;

export function ExerciseVideoPlayer({
  patientId,
  videoUrl,
  videoId,
  videoName,
  label = 'Video demostrativo',
  defaultExpanded = false,
  compact = false,
}: ExerciseVideoPlayerProps) {
  const trimmedUrl = (videoUrl ?? '').trim();
  const trimmedId = (videoId ?? '').trim();
  const hasVideo = Boolean(trimmedUrl || trimmedId);

  const [expanded, setExpanded] = useState(defaultExpanded);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [resolvedName, setResolvedName] = useState<string>(videoName?.trim() || 'ejercicio.mp4');
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [progressPct, setProgressPct] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [missingCloud, setMissingCloud] = useState(false);
  const [externalVideoError, setExternalVideoError] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [transcodingFallback, setTranscodingFallback] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const attemptedAutoTranscodeRef = useRef(false);

  const externalPlayback = useMemo(
    () => (trimmedUrl ? resolveExternalVideoPlayback(trimmedUrl) : null),
    [trimmedUrl],
  );

  // Reset state when video source changes
  useEffect(() => {
    setResolvedName(videoName?.trim() || 'ejercicio.mp4');
    setErrorMessage(null);
    setMissingCloud(false);
    setExternalVideoError(false);
    attemptedAutoTranscodeRef.current = false;
  }, [trimmedUrl, trimmedId, videoName]);

  // Lazy-load uploaded MP4 (IndexedDB cache -> Firestore cloud) only when expanded
  useEffect(() => {
    if (!expanded || trimmedUrl || !trimmedId) return;

    let cancelled = false;
    let activeObjectUrl: string | null = null;

    const loadMp4 = async () => {
      setLoading(true);
      setErrorMessage(null);
      setMissingCloud(false);
      setStatusMessage('Cargando video MP4...');
      setProgressPct(10);

      try {
        const cachedUrl = await getJumpVideoBlobUrl(trimmedId);
        if (cancelled) {
          if (cachedUrl) URL.revokeObjectURL(cachedUrl);
          return;
        }
        if (cachedUrl) {
          activeObjectUrl = cachedUrl;
          setBlobUrl(cachedUrl);
          setLoading(false);
          setProgressPct(100);
          return;
        }

        const cloudRes = await downloadJumpVideoFromCloud(patientId, trimmedId, {
          onStatus: (msg) => {
            if (!cancelled) setStatusMessage(msg);
          },
          onProgress: (pct) => {
            if (!cancelled) setProgressPct(pct);
          },
        });
        if (cancelled) return;

        if (!cloudRes) {
          setMissingCloud(true);
          setLoading(false);
          return;
        }

        const nextUrl = URL.createObjectURL(cloudRes.blob);
        activeObjectUrl = nextUrl;
        setResolvedName(cloudRes.fileName || videoName?.trim() || 'ejercicio.mp4');
        setBlobUrl(nextUrl);
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'No se pudo cargar el video MP4. Intenta nuevamente.',
        );
        setLoading(false);
      }
    };

    void loadMp4();

    return () => {
      cancelled = true;
      if (activeObjectUrl) {
        URL.revokeObjectURL(activeObjectUrl);
      }
      setBlobUrl(null);
    };
  }, [expanded, patientId, trimmedId, trimmedUrl, videoName]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, blobUrl, externalPlayback]);

  if (!hasVideo) return null;

  const sourceBadge = externalPlayback
    ? externalPlayback.kind === 'embed'
      ? externalPlayback.provider
      : 'Video URL'
    : 'MP4';

  const handleMp4ElementError = async () => {
    if (!trimmedId || attemptedAutoTranscodeRef.current || transcodingFallback) {
      setErrorMessage(
        'Este navegador no puede decodificar el códec de este archivo MP4. Puedes descargarlo o usar un enlace de YouTube / Google Drive.',
      );
      return;
    }
    attemptedAutoTranscodeRef.current = true;
    setTranscodingFallback(true);
    setStatusMessage('Optimizando formato del video para este dispositivo...');
    setProgressPct(15);

    try {
      const stored = await getJumpVideoBlob(trimmedId);
      if (!stored) {
        throw new Error('No se encontró el archivo MP4 local para optimizar.');
      }
      const converted = await transcodeMp4ToH264(stored.blob, {
        maxWidth: 720,
        crf: 27,
        onStatus: (msg) => setStatusMessage(msg),
        onProgress: (pct) => setProgressPct(pct),
      });
      await replaceJumpVideoBlob(trimmedId, converted);
      const nextUrl = URL.createObjectURL(converted);
      setBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setErrorMessage(null);
    } catch {
      setErrorMessage(
        'Este navegador no pudo reproducir el códec de este MP4. Puedes descargarlo directamente.',
      );
    } finally {
      setTranscodingFallback(false);
    }
  };

  if (!expanded) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className={`inline-flex items-center gap-2 rounded-xl border border-teal-200/90 bg-teal-50/70 hover:bg-teal-100/70 text-[#0F766E] transition-colors cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3.5 py-2 text-xs'
        } font-semibold`}
      >
        <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#0F766E] text-white shrink-0">
          <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
        </span>
        <span>{label}</span>
        <span className="px-1.5 py-0.5 rounded bg-white/90 border border-teal-200 text-[10px] font-semibold text-[#0F766E]">
          {sourceBadge}
        </span>
        {!trimmedUrl && videoName && !compact && (
          <span className="text-[11px] font-normal text-teal-800/80 truncate max-w-[160px]">
            · {videoName}
          </span>
        )}
      </button>
    );
  }

  const isHtml5VideoActive =
    (externalPlayback?.kind === 'video' && !externalVideoError) ||
    (!trimmedUrl && Boolean(blobUrl) && !loading && !transcodingFallback && !errorMessage);

  return (
    <div className="w-full rounded-xl border border-slate-200 bg-slate-50/80 overflow-hidden">
      {/* Player Header */}
      <div className="px-3.5 py-2.5 border-b border-slate-200/80 bg-white flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {trimmedUrl ? (
            <Video className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
          ) : (
            <Film className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
          )}
          <span className="text-xs font-semibold text-[#18181B] truncate">{label}</span>
          <span className="px-1.5 py-0.5 rounded bg-teal-50 border border-teal-200 text-[10px] font-semibold text-[#0F766E] shrink-0">
            {sourceBadge}
          </span>
          {!trimmedUrl && resolvedName && (
            <span className="text-[11px] text-slate-500 truncate max-w-[140px] hidden sm:inline">
              · {resolvedName}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isHtml5VideoActive && (
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              {SPEED_OPTIONS.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setPlaybackRate(rate)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold transition-colors cursor-pointer ${
                    playbackRate === rate
                      ? 'bg-[#18181B] text-white'
                      : 'text-slate-600 hover:text-[#18181B]'
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>
          )}

          {externalPlayback && (
            <a
              href={externalPlayback.openUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink className="w-3 h-3" />
              Abrir
            </a>
          )}

          <button
            type="button"
            onClick={() => setExpanded(false)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-600 hover:text-[#18181B] hover:bg-slate-50 cursor-pointer"
          >
            <ChevronUp className="w-3 h-3" />
            Ocultar
          </button>
        </div>
      </div>

      {/* Player Body */}
      <div className="p-3">
        {externalPlayback ? (
          externalPlayback.kind === 'embed' ? (
            <div className="space-y-2">
              <div className="relative w-full aspect-video rounded-lg overflow-hidden bg-black">
                <iframe
                  src={externalPlayback.embedUrl}
                  title={label}
                  className="absolute inset-0 w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>
              <p className="text-[11px] text-slate-500 flex items-center justify-between gap-2">
                <span>Reproducción desde {externalPlayback.provider}.</span>
                <a
                  href={externalPlayback.openUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#0F766E] hover:underline inline-flex items-center gap-1 shrink-0"
                >
                  Ver en {externalPlayback.provider}
                  <ExternalLink className="w-3 h-3" />
                </a>
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <video
                ref={videoRef}
                src={externalPlayback.src}
                controls
                playsInline
                preload="metadata"
                onError={() => setExternalVideoError(true)}
                className="w-full max-h-[340px] rounded-lg bg-black"
              />
              {externalVideoError && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E]">
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-[#B45309]" />
                    No se pudo reproducir el enlace directamente aquí.
                  </span>
                  <a
                    href={externalPlayback.openUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18181B] text-white text-xs font-semibold hover:bg-slate-800"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Abrir enlace
                  </a>
                </div>
              )}
            </div>
          )
        ) : loading || transcodingFallback ? (
          <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col items-center justify-center gap-2.5 text-center">
            <Loader2 className="w-5 h-5 text-[#0F766E] animate-spin" />
            <p className="text-xs font-medium text-slate-700">
              {statusMessage || 'Cargando video MP4...'}
            </p>
            <div className="w-full max-w-xs h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-[#0F766E] rounded-full transition-all duration-200"
                style={{ width: `${Math.max(8, Math.min(100, progressPct))}%` }}
              />
            </div>
          </div>
        ) : missingCloud ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-5 text-center space-y-1.5">
            <VideoOff className="w-5 h-5 text-slate-400 mx-auto" />
            <p className="text-xs font-semibold text-[#18181B]">
              Video MP4 no sincronizado en la nube
            </p>
            <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
              Vuelve a subir el archivo MP4 desde el panel del kinesiólogo o pega un enlace de YouTube / Google Drive para verlo en cualquier dispositivo.
            </p>
          </div>
        ) : blobUrl ? (
          <div className="space-y-2">
            <video
              ref={videoRef}
              src={blobUrl}
              controls
              playsInline
              preload="metadata"
              onError={() => void handleMp4ElementError()}
              className="w-full max-h-[360px] rounded-lg bg-black"
            />
            {errorMessage && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E]">
                <span className="inline-flex items-start gap-1.5 flex-1">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-[#B45309] mt-0.5" />
                  <span>{errorMessage}</span>
                </span>
                <a
                  href={blobUrl}
                  download={resolvedName}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18181B] text-white text-xs font-semibold hover:bg-slate-800 shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar MP4
                </a>
              </div>
            )}
          </div>
        ) : errorMessage ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-[#B91C1C]">
            {errorMessage}
          </div>
        ) : null}
      </div>
    </div>
  );
}

interface ExerciseVideoListProps {
  patientId: string;
  videos: ExerciseVideoAttachment[];
  singleLabel?: string;
  compact?: boolean;
}

export function ExerciseVideoList({
  patientId,
  videos,
  singleLabel = 'Ver video demostrativo',
  compact = false,
}: ExerciseVideoListProps) {
  if (videos.length === 0) return null;

  if (videos.length === 1) {
    const v = videos[0];
    return (
      <ExerciseVideoPlayer
        patientId={patientId}
        videoUrl={v.videoUrl}
        videoId={v.videoId}
        videoName={v.videoName}
        label={v.label || singleLabel}
        compact={compact}
      />
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
        <Video className="w-3.5 h-3.5 text-[#0F766E]" />
        <span>Videos demostrativos ({videos.length})</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {videos.map((v, idx) => (
          <ExerciseVideoPlayer
            key={v.id || `vid-${idx}`}
            patientId={patientId}
            videoUrl={v.videoUrl}
            videoId={v.videoId}
            videoName={v.videoName}
            label={v.label ? `${idx + 1}. ${v.label}` : `Video ${idx + 1}`}
            compact={compact}
          />
        ))}
      </div>
    </div>
  );
}
