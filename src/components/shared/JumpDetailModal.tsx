import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  Calendar,
  Film,
  Gauge,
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
  calculateUnilateralJumpSymmetry,
  formatFullDateEs,
  formatShortDateEs,
  getJumpProtocolDefinition,
  getResolvedJumpProtocols,
  summarizeJumpSeries,
} from '../../utils/clinicalMath';
import { getJumpVideoBlobUrl } from '../../utils/jumpVideoStorage';

interface JumpDetailModalProps {
  protocolId: JumpProtocolId;
  records: JumpAssessmentRecord[];
  initialRecordId?: string;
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
  protocolId,
  records,
  initialRecordId,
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
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoMissingLocal, setVideoMissingLocal] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const activeVideoId = activeEntry?.data.videoId;
  const activeVideoUrl = activeEntry?.data.videoUrl;
  const activeVideoName = activeEntry?.data.videoName;

  useEffect(() => {
    let cancelled = false;
    let objectUrlToRevoke: string | null = null;
    setVideoMissingLocal(false);
    setPlaybackRate(1);

    if (activeVideoId) {
      setVideoLoading(true);
      setResolvedVideoSrc(null);
      void getJumpVideoBlobUrl(activeVideoId).then((blobUrl) => {
        if (cancelled) {
          if (blobUrl) URL.revokeObjectURL(blobUrl);
          return;
        }
        setVideoLoading(false);
        if (blobUrl) {
          objectUrlToRevoke = blobUrl;
          setResolvedVideoSrc(blobUrl);
        } else if (activeVideoUrl) {
          setResolvedVideoSrc(activeVideoUrl);
        } else {
          setResolvedVideoSrc(null);
          setVideoMissingLocal(true);
        }
      });
    } else if (activeVideoUrl) {
      setVideoLoading(false);
      setResolvedVideoSrc(activeVideoUrl);
    } else {
      setVideoLoading(false);
      setResolvedVideoSrc(null);
    }

    return () => {
      cancelled = true;
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    };
  }, [activeVideoId, activeVideoUrl]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, resolvedVideoSrc]);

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

              {resolvedVideoSrc && (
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
            </div>

            {videoLoading ? (
              <div className="rounded-lg bg-slate-900/5 border border-slate-200 py-10 text-center text-xs text-slate-500">
                Cargando video MP4...
              </div>
            ) : resolvedVideoSrc ? (
              <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-800">
                <video
                  ref={videoRef}
                  data-testid="jump-mp4-player"
                  src={resolvedVideoSrc}
                  controls
                  playsInline
                  preload="metadata"
                  className="w-full max-h-[340px] object-contain bg-black"
                />
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-6 text-center space-y-1.5">
                <VideoOff className="w-5 h-5 text-slate-400 mx-auto" />
                <p className="text-xs font-medium text-slate-700">
                  {videoMissingLocal
                    ? 'Video MP4 guardado localmente en otro dispositivo'
                    : 'Aún no hay un video MP4 adjunto para este salto'}
                </p>
                <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                  {videoMissingLocal
                    ? 'Este video se cargó como archivo local en otro navegador. Para verlo en cualquier dispositivo, tu kinesiólogo puede adjuntar un enlace MP4 (https://) o volver a subirlo aquí.'
                    : 'Cuando tu kinesiólogo cargue el video MP4 de esta prueba en tu ficha, podrás reproducirlo aquí incluso en cámara lenta (0.25x / 0.5x).'}
                </p>
              </div>
            )}
          </div>

          {/* Metrics Section */}
          {activeEntry && (
            <div className="space-y-4">
              {def.stance === 'bipodal' ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                      {def.isRepeated3 ? (
                        <Repeat className="w-4 h-4 text-violet-600" />
                      ) : (
                        <Zap className="w-4 h-4 text-[#0F766E]" />
                      )}
                      <span>Resultados biomecánicos</span>
                    </div>
                    {armContribution && (
                      <span
                        className={`px-2.5 py-0.5 rounded-md border text-[11px] font-mono tabular-nums font-semibold ${toneClasses(armContribution.tone)}`}
                      >
                        {armContribution.percent >= 0 ? '+' : ''}
                        {armContribution.percent.toFixed(1).replace('.', ',')}% aporte brazos
                      </span>
                    )}
                  </div>
                  {renderSeriesDetail(bipodalSummary, def.isRepeated3 ? 'violet' : 'teal')}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2.5">
                      <p className="text-xs font-bold text-[#0F766E] uppercase tracking-wide">
                        Pierna izquierda
                      </p>
                      {renderSeriesDetail(leftSummary, 'teal')}
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2.5">
                      <p className="text-xs font-bold text-[#B45309] uppercase tracking-wide">
                        Pierna derecha
                      </p>
                      {renderSeriesDetail(rightSummary, 'amber')}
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
