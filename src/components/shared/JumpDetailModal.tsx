import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  Calendar,
  CloudUpload,
  Download,
  ExternalLink,
  Film,
  Gauge,
  Loader2,
  RefreshCw,
  Repeat,
  Scale,
  Timer,
  VideoOff,
  X,
  Zap,
} from 'lucide-react';
import type {
  JumpAssessmentRecord,
  JumpProtocolData,
  JumpProtocolId,
} from '../../types/clinical';
import {
  calculateAbalakovContribution,
  calculateBilateralDeficit,
  calculateElasticityIndex,
  calculateJumpSeriesBiomechanics,
  calculateUnilateralJumpSymmetry,
  formatFullDateEs,
  formatShortDateEs,
  getJumpProtocolDefinition,
  getResolvedJumpProtocols,
  summarizeJumpSeries,
} from '../../utils/clinicalMath';
import { JumpSeriesBiomechanicsGrid } from './JumpBiomechanicsPanel';
import {
  MAX_CLOUD_VIDEO_BYTES,
  downloadJumpVideoFromCloud,
  getJumpVideoBlob,
  getJumpVideoBlobUrl,
  hasCloudJumpVideo,
  prepareAndUploadJumpVideo,
  replaceJumpVideoBlob,
  resolveExternalVideoPlayback,
  uploadJumpVideoToCloud,
  type ExternalVideoPlayback,
} from '../../utils/jumpVideoStorage';
import { probeVideoPlayable, transcodeMp4ToH264 } from '../../utils/videoTranscoder';

interface JumpDetailModalProps {
  patientId: string;
  protocolId: JumpProtocolId;
  records: JumpAssessmentRecord[];
  initialRecordId?: string;
  weightKg?: number | null;
  canUploadToCloud?: boolean;
  onClose: () => void;
}

function formatCm(val?: number | null): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  return `${val.toFixed(1).replace('.', ',')} cm`;
}

function formatMs(val?: number | null): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  return `${Math.round(val)} ms`;
}

function toneClasses(tone: 'emerald' | 'sky' | 'amber' | 'rose'): string {
  if (tone === 'emerald') return 'bg-emerald-50 border-emerald-200 text-[#15803D]';
  if (tone === 'sky') return 'bg-sky-50 border-sky-200 text-sky-800';
  if (tone === 'amber') return 'bg-amber-50 border-amber-200 text-[#92400E]';
  return 'bg-rose-50 border-rose-200 text-[#B91C1C]';
}

export function JumpDetailModal({
  patientId,
  protocolId,
  records,
  initialRecordId,
  weightKg = null,
  canUploadToCloud = false,
  onClose,
}: JumpDetailModalProps) {
  const def = useMemo(() => getJumpProtocolDefinition(protocolId), [protocolId]);

  const matchingEntries = useMemo(() => {
    const sorted = [...records].sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
    );
    const list: Array<{
      record: JumpAssessmentRecord;
      data: JumpProtocolData;
      allProtocols: Partial<Record<JumpProtocolId, JumpProtocolData>>;
    }> = [];
    for (const rec of sorted) {
      const resolved = getResolvedJumpProtocols(rec);
      const data = resolved[protocolId];
      if (data) {
        list.push({ record: rec, data, allProtocols: resolved });
      }
    }
    return list;
  }, [records, protocolId]);

  const [selectedRecordId, setSelectedRecordId] = useState<string>(
    () =>
      (initialRecordId && matchingEntries.some((e) => e.record.id === initialRecordId)
        ? initialRecordId
        : matchingEntries[0]?.record.id) ?? '',
  );

  useEffect(() => {
    if (
      initialRecordId &&
      matchingEntries.some((e) => e.record.id === initialRecordId)
    ) {
      setSelectedRecordId(initialRecordId);
    } else if (!matchingEntries.some((e) => e.record.id === selectedRecordId)) {
      setSelectedRecordId(matchingEntries[0]?.record.id ?? '');
    }
  }, [initialRecordId, matchingEntries, selectedRecordId]);

  const activeEntry =
    matchingEntries.find((e) => e.record.id === selectedRecordId) ??
    matchingEntries[0] ??
    null;

  const [resolvedVideoSrc, setResolvedVideoSrc] = useState<string | null>(null);
  const [resolvedEmbed, setResolvedEmbed] = useState<
    Extract<ExternalVideoPlayback, { kind: 'embed' }> | null
  >(null);
  const [isLocalBlobVideo, setIsLocalBlobVideo] = useState(false);
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoLoadingStatus, setVideoLoadingStatus] = useState<string>('');
  const [videoLoadingProgress, setVideoLoadingProgress] = useState<number>(0);
  const [videoMissingLocal, setVideoMissingLocal] = useState(false);
  const [videoPlaybackError, setVideoPlaybackError] = useState<string | null>(null);
  const [cloudSyncNotice, setCloudSyncNotice] = useState<string | null>(null);
  const [isTranscoding, setIsTranscoding] = useState(false);
  const [transcodeStatus, setTranscodeStatus] = useState<string>('');
  const [transcodeProgress, setTranscodeProgress] = useState<number>(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const transcodeAttemptedRef = useRef<Set<string>>(new Set());
  const cloudSyncAttemptedRef = useRef<Set<string>>(new Set());
  const objectUrlRef = useRef<string | null>(null);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  const setManagedBlobUrl = (nextUrl: string | null) => {
    if (objectUrlRef.current && objectUrlRef.current !== nextUrl) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    objectUrlRef.current = nextUrl;
    setResolvedVideoSrc(nextUrl);
  };

  const activeVideoId = activeEntry?.data.videoId;
  const rawVideoUrl = activeEntry?.data.videoUrl;
  const externalPlayback = useMemo(
    () => (rawVideoUrl ? resolveExternalVideoPlayback(rawVideoUrl) : null),
    [rawVideoUrl],
  );
  const activeVideoName = activeEntry?.data.videoName;

  useEffect(() => {
    let cancelled = false;
    setVideoMissingLocal(false);
    setVideoPlaybackError(null);
    setCloudSyncNotice(null);
    setIsTranscoding(false);
    setTranscodeStatus('');
    setTranscodeProgress(0);
    setVideoLoadingStatus('');
    setVideoLoadingProgress(0);
    setPlaybackRate(1);
    setResolvedEmbed(null);
    setIsLocalBlobVideo(false);

    const applyExternalFallback = () => {
      setManagedBlobUrl(null);
      if (externalPlayback?.kind === 'embed') {
        setResolvedEmbed(externalPlayback);
      } else if (externalPlayback?.kind === 'video') {
        setResolvedEmbed(null);
        setResolvedVideoSrc(externalPlayback.src);
      } else {
        setResolvedEmbed(null);
        setResolvedVideoSrc(null);
      }
    };

    if (activeVideoId) {
      setVideoLoading(true);
      setVideoLoadingStatus('Cargando video MP4...');
      setManagedBlobUrl(null);

      void (async () => {
        // 1. Check fast local IndexedDB cache first (0 Firestore reads)
        const localBlobUrl = await getJumpVideoBlobUrl(activeVideoId);
        if (cancelled) {
          if (localBlobUrl) URL.revokeObjectURL(localBlobUrl);
          return;
        }
        if (localBlobUrl) {
          setVideoLoading(false);
          setIsLocalBlobVideo(true);
          setResolvedEmbed(null);
          setManagedBlobUrl(localBlobUrl);

          // If kinesiologist opens an older PC-only playable MP4, auto-sync it to the cloud once
          if (
            canUploadToCloud &&
            patientId &&
            !cloudSyncAttemptedRef.current.has(activeVideoId)
          ) {
            cloudSyncAttemptedRef.current.add(activeVideoId);
            void (async () => {
              try {
                const existsInCloud = await hasCloudJumpVideo(patientId, activeVideoId);
                if (existsInCloud || cancelled) return;
                const stored = await getJumpVideoBlob(activeVideoId);
                if (!stored || cancelled) return;
                const playable = await probeVideoPlayable(stored.blob);
                if (!playable || stored.blob.size > MAX_CLOUD_VIDEO_BYTES || cancelled) return;
                await uploadJumpVideoToCloud(
                  patientId,
                  activeVideoId,
                  stored.blob,
                  activeVideoName || stored.fileName,
                );
                if (mountedRef.current && !cancelled) {
                  setCloudSyncNotice('Video sincronizado en la nube para verse desde el celular.');
                }
              } catch {
                // Silent best-effort background sync
              }
            })();
          }
          return;
        }

        // 2. Not cached locally -> download from Firestore Cloud (works on patient mobile & other PCs)
        try {
          const downloaded = await downloadJumpVideoFromCloud(patientId, activeVideoId, {
            onStatus: (msg) => {
              if (!cancelled && mountedRef.current) setVideoLoadingStatus(msg);
            },
            onProgress: (pct) => {
              if (!cancelled && mountedRef.current) setVideoLoadingProgress(pct);
            },
          });
          if (cancelled) return;
          if (downloaded) {
            const url = URL.createObjectURL(downloaded.blob);
            setVideoLoading(false);
            setIsLocalBlobVideo(true);
            setResolvedEmbed(null);
            setManagedBlobUrl(url);
            return;
          }
        } catch {
          if (cancelled) return;
        }

        setVideoLoading(false);
        if (externalPlayback) {
          applyExternalFallback();
        } else {
          setManagedBlobUrl(null);
          setVideoMissingLocal(true);
        }
      })();
    } else if (externalPlayback) {
      setVideoLoading(false);
      applyExternalFallback();
    } else {
      setVideoLoading(false);
      setManagedBlobUrl(null);
    }

    return () => {
      cancelled = true;
    };
  }, [activeVideoId, activeVideoName, canUploadToCloud, externalPlayback, patientId]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, resolvedVideoSrc]);

  const runLocalH264Conversion = async (videoId: string) => {
    if (isTranscoding) return;
    transcodeAttemptedRef.current.add(videoId);
    setIsTranscoding(true);
    setVideoPlaybackError(null);
    setCloudSyncNotice(null);
    setTranscodeProgress(0);
    setTranscodeStatus('Detectado formato de video no estándar. Convirtiendo a H.264...');

    try {
      const stored = await getJumpVideoBlob(videoId);
      if (!stored) {
        throw new Error('No se encontró el archivo MP4 guardado en este navegador.');
      }
      const convertedBlob = await transcodeMp4ToH264(stored.blob, {
        maxWidth: 720,
        crf: 27,
        onStatus: (msg) => {
          if (mountedRef.current) setTranscodeStatus(msg);
        },
        onProgress: (pct) => {
          if (mountedRef.current) setTranscodeProgress(Math.round(pct * (canUploadToCloud ? 0.7 : 1)));
        },
      });
      await replaceJumpVideoBlob(videoId, convertedBlob);

      // If kinesiologist converted an older local video, automatically sync the H.264 MP4 to Firestore Cloud
      if (canUploadToCloud && patientId && convertedBlob.size <= MAX_CLOUD_VIDEO_BYTES) {
        try {
          await uploadJumpVideoToCloud(
            patientId,
            videoId,
            convertedBlob,
            activeVideoName || stored.fileName,
            {
              onStatus: (msg) => {
                if (mountedRef.current) setTranscodeStatus(msg);
              },
              onProgress: (pct) => {
                if (mountedRef.current) setTranscodeProgress(70 + Math.round(pct * 0.3));
              },
            },
          );
          if (mountedRef.current) {
            setCloudSyncNotice('Video convertido y sincronizado en la nube para todos los dispositivos.');
          }
        } catch {
          // Playback still works locally even if cloud sync fails
        }
      }

      if (!mountedRef.current) return;
      const convertedUrl = URL.createObjectURL(convertedBlob);
      setIsLocalBlobVideo(true);
      setVideoMissingLocal(false);
      setVideoPlaybackError(null);
      setManagedBlobUrl(convertedUrl);
    } catch (err) {
      if (!mountedRef.current) return;
      const detail = err instanceof Error ? err.message : '';
      setVideoPlaybackError(
        detail
          ? `No se pudo convertir automáticamente el video: ${detail} Puedes descargarlo o usar un enlace de Google Drive / YouTube.`
          : 'Este navegador no pudo decodificar ni convertir este MP4. Puedes descargarlo o usar un enlace de Google Drive / YouTube.',
      );
    } finally {
      if (mountedRef.current) {
        setIsTranscoding(false);
        setTranscodeStatus('');
      }
    }
  };

  const handleInlineCloudUpload = async (file: File | null) => {
    if (!file || !activeVideoId || !patientId || isTranscoding) return;
    setIsTranscoding(true);
    setVideoPlaybackError(null);
    setCloudSyncNotice(null);
    setTranscodeProgress(4);
    setTranscodeStatus('Preparando video MP4 para subir a la nube...');

    try {
      const uploaded = await prepareAndUploadJumpVideo(patientId, file, {
        existingVideoId: activeVideoId,
        onStatus: (msg) => {
          if (mountedRef.current) setTranscodeStatus(msg);
        },
        onProgress: (pct) => {
          if (mountedRef.current) setTranscodeProgress(pct);
        },
      });
      if (!mountedRef.current) return;
      const url = URL.createObjectURL(uploaded.blob);
      setIsLocalBlobVideo(true);
      setVideoMissingLocal(false);
      setVideoPlaybackError(null);
      setCloudSyncNotice('Video subido a la nube. Ahora se reproducirá en PC y celulares.');
      setManagedBlobUrl(url);
    } catch (err) {
      if (!mountedRef.current) return;
      setVideoPlaybackError(
        err instanceof Error
          ? err.message
          : 'No se pudo subir el video MP4 a la nube.',
      );
    } finally {
      if (mountedRef.current) {
        setIsTranscoding(false);
        setTranscodeStatus('');
      }
    }
  };

  const handleVideoError = () => {
    const mediaError = videoRef.current?.error;
    if (isLocalBlobVideo && activeVideoId) {
      // Automatically transcode unsupported codecs (e.g. OpenCV mp4v, Kinovea, iPhone HEVC) to web H.264 once
      if (!transcodeAttemptedRef.current.has(activeVideoId)) {
        void runLocalH264Conversion(activeVideoId);
        return;
      }
      if (mediaError?.code === 3 || mediaError?.code === 4) {
        setVideoPlaybackError(
          'Este navegador no puede decodificar el códec de este MP4 (común en videos de análisis mp4v o iPhone HEVC). Puedes descargarlo o usar un enlace de Google Drive / YouTube.',
        );
      } else {
        setVideoPlaybackError(
          'No se pudo reproducir el video MP4 adjunto. Vuelve a adjuntarlo o descárgalo para revisarlo.',
        );
      }
      return;
    }
    setVideoPlaybackError(
      'El navegador no pudo reproducir este enlace directamente. Verifica que el enlace sea público o de un archivo .mp4 directo, o ábrelo en una nueva pestaña.',
    );
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const bipodalSummary = useMemo(
    () =>
      activeEntry?.data.bipodal
        ? summarizeJumpSeries(activeEntry.data.bipodal, def.isRepeated3)
        : null,
    [activeEntry, def.isRepeated3],
  );

  const leftSummary = useMemo(
    () =>
      activeEntry?.data.left
        ? summarizeJumpSeries(activeEntry.data.left, def.isRepeated3)
        : null,
    [activeEntry, def.isRepeated3],
  );

  const rightSummary = useMemo(
    () =>
      activeEntry?.data.right
        ? summarizeJumpSeries(activeEntry.data.right, def.isRepeated3)
        : null,
    [activeEntry, def.isRepeated3],
  );

  const unilateralSymmetry = useMemo(() => {
    if (def.stance !== 'unipodal') return null;
    return calculateUnilateralJumpSymmetry(
      leftSummary?.primaryCm ?? undefined,
      rightSummary?.primaryCm ?? undefined,
    );
  }, [def.stance, leftSummary, rightSummary]);

  const armContribution = useMemo(() => {
    if (!activeEntry || def.arms !== 'free' || def.stance !== 'bipodal') return null;
    const pairedHipId: JumpProtocolId | null =
      protocolId === 'cmj_free'
        ? 'cmj_hip'
        : protocolId === 'rj3_free'
          ? 'rj3_hip'
          : protocolId === 'dj_free'
            ? 'dj_hip'
            : protocolId === 'dj3_free'
              ? 'dj3_hip'
              : null;
    if (!pairedHipId) return null;
    const hipSummary = summarizeJumpSeries(
      activeEntry.allProtocols[pairedHipId]?.bipodal,
      def.isRepeated3,
    );
    return calculateAbalakovContribution(
      hipSummary?.primaryCm ?? undefined,
      bipodalSummary?.primaryCm ?? undefined,
    );
  }, [activeEntry, def.arms, def.stance, def.isRepeated3, protocolId, bipodalSummary]);

  const elasticityIndex = useMemo(() => {
    if (!activeEntry || (protocolId !== 'cmj_hip' && protocolId !== 'sj_hip')) return null;
    const sjSummary = summarizeJumpSeries(activeEntry.allProtocols.sj_hip?.bipodal, false);
    const cmjSummary = summarizeJumpSeries(activeEntry.allProtocols.cmj_hip?.bipodal, false);
    return calculateElasticityIndex(cmjSummary?.primaryCm, sjSummary?.primaryCm);
  }, [activeEntry, protocolId]);

  const bilateralDeficit = useMemo(() => {
    if (!activeEntry) return null;
    if (protocolId === 'cmj_hip' || protocolId === 'sl_cmj_hip') {
      const bi = summarizeJumpSeries(activeEntry.allProtocols.cmj_hip?.bipodal, false);
      const slL = summarizeJumpSeries(activeEntry.allProtocols.sl_cmj_hip?.left, false);
      const slR = summarizeJumpSeries(activeEntry.allProtocols.sl_cmj_hip?.right, false);
      return calculateBilateralDeficit(bi?.primaryCm, slL?.primaryCm, slR?.primaryCm);
    }
    if (protocolId === 'cmj_free' || protocolId === 'sl_cmj_free') {
      const bi = summarizeJumpSeries(activeEntry.allProtocols.cmj_free?.bipodal, false);
      const slL = summarizeJumpSeries(activeEntry.allProtocols.sl_cmj_free?.left, false);
      const slR = summarizeJumpSeries(activeEntry.allProtocols.sl_cmj_free?.right, false);
      return calculateBilateralDeficit(bi?.primaryCm, slL?.primaryCm, slR?.primaryCm);
    }
    return null;
  }, [activeEntry, protocolId]);

  const bipodalBio = useMemo(
    () =>
      bipodalSummary
        ? calculateJumpSeriesBiomechanics({
            heightCm: bipodalSummary.primaryCm,
            flightMs: bipodalSummary.primaryFlightMs,
            contactTimeMs: bipodalSummary.contactTimeMs,
            massKg: weightKg,
          })
        : null,
    [bipodalSummary, weightKg],
  );

  const leftBio = useMemo(
    () =>
      leftSummary
        ? calculateJumpSeriesBiomechanics({
            heightCm: leftSummary.primaryCm,
            flightMs: leftSummary.primaryFlightMs,
            contactTimeMs: leftSummary.contactTimeMs,
            massKg: weightKg,
          })
        : null,
    [leftSummary, weightKg],
  );

  const rightBio = useMemo(
    () =>
      rightSummary
        ? calculateJumpSeriesBiomechanics({
            heightCm: rightSummary.primaryCm,
            flightMs: rightSummary.primaryFlightMs,
            contactTimeMs: rightSummary.contactTimeMs,
            massKg: weightKg,
          })
        : null,
    [rightSummary, weightKg],
  );

  const renderSeriesDetail = (
    summary: ReturnType<typeof summarizeJumpSeries>,
    sideAccent: 'teal' | 'amber' | 'violet',
  ) => {
    if (!summary) {
      return (
        <p className="text-xs text-slate-400 py-3 text-center">
          Sin mediciones registradas en este control.
        </p>
      );
    }

    const barColor =
      sideAccent === 'amber'
        ? 'bg-[#D97706]'
        : sideAccent === 'violet'
          ? 'bg-violet-600'
          : 'bg-[#0F766E]';

    if (!def.isRepeated3) {
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-3">
              <p className="text-[11px] font-medium text-slate-500">Altura alcanzada</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#18181B] mt-1">
                {formatCm(summary.primaryCm)}
              </p>
            </div>
            <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-3">
              <p className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
                <Timer className="w-3 h-3 text-[#0F766E]" />
                Tiempo de vuelo
              </p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#18181B] mt-1">
                {formatMs(summary.primaryFlightMs)}
              </p>
            </div>
          </div>

          {(summary.contactTimeMs !== null || summary.rsi !== null) && (
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-slate-700 bg-white border border-slate-200 rounded-lg px-3 py-2">
              {summary.contactTimeMs !== null && (
                <span>
                  Contacto: <strong className="text-[#18181B]">{summary.contactTimeMs} ms</strong>
                </span>
              )}
              {summary.rsi !== null && (
                <span>
                  RSI: <strong className="text-[#0F766E]">{summary.rsi.toFixed(2).replace('.', ',')}</strong>
                </span>
              )}
            </div>
          )}
        </div>
      );
    }

    const bestHeight = summary.bestCm ?? 0;

    return (
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-2.5">
          {([1, 2, 3] as const).map((idx) => {
            const jumpObj = summary.jumps.find((j) => j.index === idx);
            const pct =
              jumpObj?.cm && bestHeight > 0
                ? Math.round((jumpObj.cm / bestHeight) * 100)
                : jumpObj?.flightMs
                  ? Math.min(100, Math.round((jumpObj.flightMs / 600) * 100))
                  : 0;
            return (
              <div
                key={idx}
                className="rounded-xl bg-white border border-slate-200 px-2.5 py-2.5 text-center"
              >
                <p className="text-[11px] font-semibold text-slate-500">Salto {idx}</p>
                <p className="font-mono tabular-nums text-base font-bold text-[#18181B] mt-0.5">
                  {formatCm(jumpObj?.cm)}
                </p>
                <p className="font-mono tabular-nums text-[11px] text-slate-500 mt-0.5">
                  {jumpObj?.flightMs !== undefined ? formatMs(jumpObj.flightMs) : '—'}
                </p>
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2">
                  <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-700 bg-white border border-slate-200 rounded-lg px-3 py-2">
          {summary.avgCm !== null && (
            <span>
              Prom: <strong className="text-[#18181B]">{formatCm(summary.avgCm)}</strong>
            </span>
          )}
          {summary.avgFlightMs !== null && (
            <span>
              Vuelo: <strong className="text-[#18181B]">{formatMs(summary.avgFlightMs)}</strong>
            </span>
          )}
          {summary.fatiguePct !== null && (
            <span>
              Caída:{' '}
              <strong className="text-[#18181B]">
                {summary.fatiguePct.toFixed(1).replace('.', ',')}%
              </strong>
            </span>
          )}
          {summary.contactTimeMs !== null && (
            <span>
              Contacto: <strong className="text-[#18181B]">{summary.contactTimeMs} ms</strong>
            </span>
          )}
          {summary.rsi !== null && (
            <span>
              RSI: <strong className="text-[#0F766E]">{summary.rsi.toFixed(2).replace('.', ',')}</strong>
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      data-testid="jump-detail-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="jump-detail-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-5 sm:px-6 py-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
              <span className="px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-[11px] font-semibold text-[#0F766E]">
                {def.stance === 'bipodal' ? 'Bipodal' : 'Unipodal · Izq / Der'}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-700">
                {def.armsLabel}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-700">
                {def.modalityLabel}
              </span>
              {typeof activeEntry?.data.dropHeightCm === 'number' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[11px] font-semibold text-[#92400E] font-mono tabular-nums">
                  <ArrowDownToLine className="w-3 h-3" />
                  Caída {activeEntry.data.dropHeightCm} cm
                </span>
              )}
            </div>
            <h2
              id="jump-detail-modal-title"
              className="font-display text-lg font-bold text-[#18181B]"
            >
              {def.title}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{def.description}</p>
          </div>

          <button
            type="button"
            data-testid="close-jump-detail-modal"
            onClick={onClose}
            aria-label="Cerrar detalle de salto"
            className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-50 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5">
          {/* Date Selector if multiple controls */}
          {matchingEntries.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#18181B]">
                <Calendar className="w-3.5 h-3.5 text-[#0F766E]" />
                <span className="capitalize">
                  {activeEntry ? formatFullDateEs(activeEntry.record.date) : ''}
                </span>
              </div>
              {matchingEntries.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {matchingEntries.map((entry) => {
                    const isSelected = entry.record.id === activeEntry?.record.id;
                    const hasVid = Boolean(entry.data.videoId || entry.data.videoUrl);
                    return (
                      <button
                        key={entry.record.id}
                        type="button"
                        onClick={() => setSelectedRecordId(entry.record.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#0F766E] border-[#0F766E] text-white'
                            : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {formatShortDateEs(entry.record.date)}
                        {hasVid && <Film className="w-3 h-3" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Video MP4 Player Section */}
          <div
            data-testid="jump-detail-video-section"
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Film className="w-4 h-4 text-[#0F766E] shrink-0" />
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Video del salto (MP4)
                </h3>
                {activeVideoName && (
                  <span className="text-[11px] text-slate-500 truncate max-w-[200px]">
                    · {activeVideoName}
                  </span>
                )}
              </div>

              {resolvedVideoSrc && !videoPlaybackError && !isTranscoding && (
                <div className="flex items-center gap-1">
                  <Gauge className="w-3.5 h-3.5 text-slate-400 mr-0.5" />
                  {[0.25, 0.5, 1].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      data-testid={`jump-video-speed-${rate}`}
                      onClick={() => setPlaybackRate(rate)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-mono tabular-nums font-semibold transition-colors cursor-pointer ${
                        playbackRate === rate
                          ? 'bg-[#0F766E] text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              )}

              {resolvedEmbed && (
                <a
                  href={resolvedEmbed.openUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-medium text-slate-600 hover:text-[#0F766E] hover:border-teal-200 transition-colors"
                >
                  <ExternalLink className="w-3 h-3" />
                  Abrir en {resolvedEmbed.provider}
                </a>
              )}
            </div>

            {videoLoading ? (
              <div className="rounded-xl bg-slate-950 border border-slate-800 px-5 py-10 text-center space-y-3">
                <Loader2 className="w-6 h-6 text-[#14B8A6] animate-spin mx-auto" />
                <p className="text-xs font-semibold text-white">
                  {videoLoadingStatus || 'Cargando video MP4...'}
                </p>
                {videoLoadingProgress > 0 && (
                  <div className="max-w-xs mx-auto space-y-1">
                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#14B8A6] rounded-full transition-all duration-300"
                        style={{ width: `${Math.max(8, videoLoadingProgress)}%` }}
                      />
                    </div>
                    <p className="text-[11px] font-mono tabular-nums text-teal-300">
                      {videoLoadingProgress}%
                    </p>
                  </div>
                )}
              </div>
            ) : isTranscoding ? (
              <div
                data-testid="jump-video-transcoding"
                className="rounded-xl bg-slate-950 border border-slate-800 px-5 py-10 text-center space-y-3"
              >
                <Loader2 className="w-6 h-6 text-[#14B8A6] animate-spin mx-auto" />
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-white">
                    {transcodeStatus || 'Optimizando video a formato compatible (H.264)...'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Esto ocurre solo una vez; después quedará guardado y se reproducirá al instante en PC y celular.
                  </p>
                </div>
                <div className="max-w-xs mx-auto space-y-1">
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#14B8A6] rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(8, transcodeProgress)}%` }}
                    />
                  </div>
                  {transcodeProgress > 0 && (
                    <p className="text-[11px] font-mono tabular-nums text-teal-300">
                      {transcodeProgress}%
                    </p>
                  )}
                </div>
              </div>
            ) : resolvedEmbed ? (
              <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-800 aspect-video">
                <iframe
                  key={resolvedEmbed.embedUrl}
                  data-testid="jump-embed-player"
                  src={resolvedEmbed.embedUrl}
                  title={`Video del salto - ${def.title}`}
                  allow="autoplay; fullscreen; picture-in-picture"
                  allowFullScreen
                  referrerPolicy="no-referrer"
                  className="w-full h-full border-0"
                />
              </div>
            ) : resolvedVideoSrc ? (
              <div className="space-y-2.5">
                <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-800">
                  <video
                    key={resolvedVideoSrc}
                    ref={videoRef}
                    data-testid="jump-mp4-player"
                    src={resolvedVideoSrc}
                    controls
                    playsInline
                    preload="auto"
                    onLoadedMetadata={() => {
                      setVideoPlaybackError(null);
                      if (videoRef.current) {
                        videoRef.current.playbackRate = playbackRate;
                      }
                    }}
                    onCanPlay={() => setVideoPlaybackError(null)}
                    onError={handleVideoError}
                    className="w-full max-h-[360px] object-contain bg-black"
                  />
                </div>

                {cloudSyncNotice && !videoPlaybackError && (
                  <p className="text-[11px] text-[#0F766E] font-medium bg-teal-50 border border-teal-200 rounded-lg px-3 py-1.5">
                    {cloudSyncNotice}
                  </p>
                )}

                {videoPlaybackError && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-start gap-2 text-xs text-amber-900 leading-relaxed">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>{videoPlaybackError}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isLocalBlobVideo && activeVideoId && (
                        <button
                          type="button"
                          onClick={() => void runLocalH264Conversion(activeVideoId)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-medium hover:bg-[#0D625B] transition-colors cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Reintentar conversión
                        </button>
                      )}
                      {isLocalBlobVideo && (
                        <a
                          href={resolvedVideoSrc}
                          download={activeVideoName || 'salto.mp4'}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18181B] text-white text-xs font-medium hover:bg-slate-800 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Descargar MP4
                        </a>
                      )}
                      {!isLocalBlobVideo && externalPlayback?.openUrl && (
                        <a
                          href={externalPlayback.openUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18181B] text-white text-xs font-medium hover:bg-slate-800 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Abrir enlace
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-6 text-center space-y-2.5">
                <VideoOff className="w-5 h-5 text-slate-400 mx-auto" />
                <div className="space-y-1">
                  <p className="text-xs font-medium text-slate-700">
                    {videoMissingLocal
                      ? 'Video MP4 pendiente de sincronización en la nube'
                      : 'Aún no hay un video MP4 adjunto para este salto'}
                  </p>
                  <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                    {videoMissingLocal
                      ? canUploadToCloud
                        ? 'Este video se subió antes de activar la nube. Súbelo aquí una sola vez (o ábrelo una vez en el PC original) para verlo en cualquier celular.'
                        : 'Este video aún no fue sincronizado a la nube. Pide a tu kinesiólogo que lo abra una vez en su PC o lo vuelva a subir para verlo en tu celular.'
                      : 'Cuando tu kinesiólogo cargue el video MP4 de esta prueba en tu ficha, podrás reproducirlo aquí incluso en cámara lenta (0.25x / 0.5x).'}
                  </p>
                </div>

                {videoMissingLocal && canUploadToCloud && activeVideoId && (
                  <div className="pt-1 flex flex-col items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D625B] transition-colors cursor-pointer">
                      <CloudUpload className="w-4 h-4" />
                      <span>Subir MP4 a la nube</span>
                      <input
                        type="file"
                        accept="video/mp4,.mp4"
                        data-testid="jump-modal-cloud-upload-input"
                        onChange={(e) => {
                          const f = e.target.files?.[0] ?? null;
                          void handleInlineCloudUpload(f);
                          e.target.value = '';
                        }}
                        className="sr-only"
                      />
                    </label>
                    {videoPlaybackError && (
                      <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 max-w-md">
                        {videoPlaybackError}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Metrics Section */}
          {activeEntry && (
            <div className="space-y-4">
              {def.stance === 'bipodal' ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                      {def.isRepeated3 ? (
                        <Repeat className="w-4 h-4 text-violet-600" />
                      ) : (
                        <Zap className="w-4 h-4 text-[#0F766E]" />
                      )}
                      <span>Resultados biomecánicos</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {elasticityIndex && (
                        <span
                          className={`px-2.5 py-0.5 rounded-md border text-[11px] font-mono tabular-nums font-semibold ${toneClasses(elasticityIndex.tone)}`}
                        >
                          IE {elasticityIndex.percent >= 0 ? '+' : ''}
                          {elasticityIndex.percent.toFixed(1).replace('.', ',')}%
                        </span>
                      )}
                      {armContribution && (
                        <span
                          className={`px-2.5 py-0.5 rounded-md border text-[11px] font-mono tabular-nums font-semibold ${toneClasses(armContribution.tone)}`}
                        >
                          IUB {armContribution.percent >= 0 ? '+' : ''}
                          {armContribution.percent.toFixed(1).replace('.', ',')}%
                        </span>
                      )}
                      {bilateralDeficit && (
                        <span
                          className={`px-2.5 py-0.5 rounded-md border text-[11px] font-mono tabular-nums font-semibold ${toneClasses(bilateralDeficit.tone)}`}
                        >
                          DBL {bilateralDeficit.percent >= 0 ? '+' : ''}
                          {bilateralDeficit.percent.toFixed(1).replace('.', ',')}%
                        </span>
                      )}
                    </div>
                  </div>
                  {renderSeriesDetail(bipodalSummary, def.isRepeated3 ? 'violet' : 'teal')}
                  {bipodalBio && <JumpSeriesBiomechanicsGrid biomechanics={bipodalBio} />}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2.5">
                      <p className="text-xs font-bold text-[#0F766E] uppercase tracking-wide">
                        Pierna izquierda
                      </p>
                      {renderSeriesDetail(leftSummary, 'teal')}
                      {leftBio && (
                        <JumpSeriesBiomechanicsGrid
                          biomechanics={leftBio}
                          sideLabel="Izquierda"
                          compact
                        />
                      )}
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2.5">
                      <p className="text-xs font-bold text-[#B45309] uppercase tracking-wide">
                        Pierna derecha
                      </p>
                      {renderSeriesDetail(rightSummary, 'amber')}
                      {rightBio && (
                        <JumpSeriesBiomechanicsGrid
                          biomechanics={rightBio}
                          sideLabel="Derecha"
                          compact
                        />
                      )}
                    </div>
                  </div>

                  {unilateralSymmetry && (
                    <div
                      className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-medium ${toneClasses(unilateralSymmetry.tone)}`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Scale className="w-4 h-4" />
                        {unilateralSymmetry.label}
                      </span>
                      <span className="font-mono tabular-nums font-bold">
                        Asimetría {unilateralSymmetry.asymmetryPct.toFixed(1).replace('.', ',')}% ·
                        LSI {unilateralSymmetry.lsiPct.toFixed(1).replace('.', ',')}%
                      </span>
                    </div>
                  )}

                  {bilateralDeficit && (
                    <div
                      className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-medium ${toneClasses(bilateralDeficit.tone)}`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Scale className="w-4 h-4" />
                        Déficit Bilateral (DBL) · {bilateralDeficit.label}
                      </span>
                      <span className="font-mono tabular-nums font-bold">
                        {bilateralDeficit.percent >= 0 ? '+' : ''}
                        {bilateralDeficit.percent.toFixed(1).replace('.', ',')}% (Bip{' '}
                        {formatCm(bilateralDeficit.bipodalCm)} vs Σ Uni{' '}
                        {formatCm(bilateralDeficit.unipodalSumCm)})
                      </span>
                    </div>
                  )}
                </div>
              )}

              {activeEntry.record.notes && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 leading-relaxed">
                  <span className="font-semibold text-[#18181B]">Observación kinésica: </span>
                  {activeEntry.record.notes}
                </div>
              )}
            </div>
          )}

          {/* Historical comparison table */}
          {matchingEntries.length > 1 && (
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Historial de esta prueba ({matchingEntries.length} controles)
              </h3>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
                {matchingEntries.map((entry) => {
                  const isActive = entry.record.id === activeEntry?.record.id;
                  const bi = summarizeJumpSeries(entry.data.bipodal, def.isRepeated3);
                  const l = summarizeJumpSeries(entry.data.left, def.isRepeated3);
                  const r = summarizeJumpSeries(entry.data.right, def.isRepeated3);
                  const hasVid = Boolean(entry.data.videoId || entry.data.videoUrl);
                  return (
                    <button
                      key={entry.record.id}
                      type="button"
                      onClick={() => setSelectedRecordId(entry.record.id)}
                      className={`w-full px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
                        isActive ? 'bg-teal-50/70' : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-medium text-[#18181B]">
                        <span>{formatShortDateEs(entry.record.date)}</span>
                        {hasVid && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-teal-100 text-[#0F766E] text-[10px] font-semibold">
                            <Film className="w-2.5 h-2.5" />
                            MP4
                          </span>
                        )}
                      </div>
                      <div className="font-mono tabular-nums text-slate-700">
                        {def.stance === 'bipodal' ? (
                          <span>
                            {formatCm(bi?.primaryCm)}
                            {bi?.primaryFlightMs ? ` · ${formatMs(bi.primaryFlightMs)}` : ''}
                          </span>
                        ) : (
                          <span>
                            I: {formatCm(l?.primaryCm)} · D: {formatCm(r?.primaryCm)}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
