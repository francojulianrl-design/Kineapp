import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownToLine,
  Calendar,
  ChevronRight,
  Film,
  Link2,
  Loader2,
  Plus,
  Repeat,
  Scale,
  Timer,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import type {
  JumpAssessmentRecord,
  JumpProtocolData,
  JumpProtocolId,
  JumpProtocolModality,
  JumpProtocolStance,
  JumpSeriesData,
  Patient,
} from '../../types/clinical';
import {
  JUMP_PROTOCOL_CATALOG,
  VALID_JUMP_PROTOCOL_IDS,
  calculateAbalakovContribution,
  calculateUnilateralJumpSymmetry,
  formatFullDateEs,
  formatIsoDate,
  getJumpProtocolDefinition,
  getResolvedJumpProtocols,
  hasJumpProtocolValues,
  summarizeJumpSeries,
  validateJumpAssessmentInput,
  type JumpProtocolDefinition,
} from '../../utils/clinicalMath';
import {
  deleteCloudJumpVideo,
  deleteJumpVideo,
  isValidExternalVideoUrl,
  isValidMp4File,
  prepareAndUploadJumpVideo,
} from '../../utils/jumpVideoStorage';
import { JumpDetailModal } from '../shared/JumpDetailModal';
import { JumpBiomechanicsPanel } from '../shared/JumpBiomechanicsPanel';

interface PatientJumpTestsTabProps {
  patient: Patient;
  records: JumpAssessmentRecord[];
  weightKg?: number | null;
  onAddRecord: (
    data: Omit<JumpAssessmentRecord, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>,
  ) => Promise<void>;
  onDeleteRecord: (recordId: string) => Promise<void>;
}

interface SeriesDraft {
  jump1Cm: string;
  jump1FlightMs: string;
  jump2Cm: string;
  jump2FlightMs: string;
  jump3Cm: string;
  jump3FlightMs: string;
  contactTimeMs: string;
}

interface ProtocolDraft {
  dropHeightCm: string;
  bipodal: SeriesDraft;
  left: SeriesDraft;
  right: SeriesDraft;
  videoId?: string;
  videoUrl: string;
  videoName?: string;
  showUrlInput?: boolean;
}

type ProtocolsDraftMap = Record<JumpProtocolId, ProtocolDraft>;

const EMPTY_SERIES = (): SeriesDraft => ({
  jump1Cm: '',
  jump1FlightMs: '',
  jump2Cm: '',
  jump2FlightMs: '',
  jump3Cm: '',
  jump3FlightMs: '',
  contactTimeMs: '',
});

function createInitialDrafts(): ProtocolsDraftMap {
  const map = {} as ProtocolsDraftMap;
  for (const id of VALID_JUMP_PROTOCOL_IDS) {
    map[id] = {
      dropHeightCm: '',
      bipodal: EMPTY_SERIES(),
      left: EMPTY_SERIES(),
      right: EMPTY_SERIES(),
      videoUrl: '',
    };
  }
  return map;
}

function parseOptionalNumber(raw: string): number | undefined {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  return Number.isFinite(num) ? Math.round(num * 10) / 10 : NaN;
}

function parseOptionalInt(raw: string): number | undefined {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  return Number.isFinite(num) ? Math.round(num) : NaN;
}

function formatJumpSaveError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    const inner = String(parsed?.error ?? raw);
    if (/permission|insufficient/i.test(inner)) {
      return 'No se pudo guardar en la nube por permisos o validación de datos. Revisa que los valores estén dentro de rango e intenta nuevamente.';
    }
    if (/offline|network|unavailable/i.test(inner)) {
      return 'Sin conexión con la base de datos. Revisa tu internet e intenta nuevamente.';
    }
    if (inner.trim()) {
      return `No se pudo guardar el registro de saltos: ${inner}`;
    }
  } catch {
    // Plain error message
  }
  if (/permission|insufficient/i.test(raw)) {
    return 'No se pudo guardar en la nube por permisos o validación de datos. Revisa los valores ingresados e intenta nuevamente.';
  }
  return raw.trim()
    ? `No se pudo guardar el registro de saltos: ${raw}`
    : 'No se pudo guardar el registro de saltos. Revisa tu conexión e intenta nuevamente.';
}

function parseSeriesDraft(draft: SeriesDraft, isRepeated3: boolean): JumpSeriesData | undefined {
  const series: JumpSeriesData = {};
  const j1Cm = parseOptionalNumber(draft.jump1Cm);
  const j1Fl = parseOptionalInt(draft.jump1FlightMs);
  if (j1Cm !== undefined) series.jump1Cm = j1Cm;
  if (j1Fl !== undefined) series.jump1FlightMs = j1Fl;

  if (isRepeated3) {
    const j2Cm = parseOptionalNumber(draft.jump2Cm);
    const j2Fl = parseOptionalInt(draft.jump2FlightMs);
    const j3Cm = parseOptionalNumber(draft.jump3Cm);
    const j3Fl = parseOptionalInt(draft.jump3FlightMs);
    if (j2Cm !== undefined) series.jump2Cm = j2Cm;
    if (j2Fl !== undefined) series.jump2FlightMs = j2Fl;
    if (j3Cm !== undefined) series.jump3Cm = j3Cm;
    if (j3Fl !== undefined) series.jump3FlightMs = j3Fl;
  }

  const ct = parseOptionalInt(draft.contactTimeMs);
  if (ct !== undefined) series.contactTimeMs = ct;

  return Object.keys(series).length > 0 ? series : undefined;
}

function parseProtocolDraft(def: JumpProtocolDefinition, draft: ProtocolDraft): JumpProtocolData | undefined {
  const data: JumpProtocolData = {};
  if (def.stance === 'bipodal') {
    const bi = parseSeriesDraft(draft.bipodal, def.isRepeated3);
    if (bi) data.bipodal = bi;
  } else {
    const l = parseSeriesDraft(draft.left, def.isRepeated3);
    const r = parseSeriesDraft(draft.right, def.isRepeated3);
    if (l) data.left = l;
    if (r) data.right = r;
  }

  if (def.isDrop) {
    const dh = parseOptionalNumber(draft.dropHeightCm);
    if (dh !== undefined) data.dropHeightCm = dh;
  }

  if (draft.videoId) data.videoId = draft.videoId;
  if (draft.videoUrl.trim()) data.videoUrl = draft.videoUrl.trim();
  if (draft.videoName) data.videoName = draft.videoName;

  if (
    !data.bipodal &&
    !data.left &&
    !data.right &&
    !data.videoId &&
    !data.videoUrl
  ) {
    return undefined;
  }
  return data;
}

function formatCm(val?: number | null): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  return `${val.toFixed(1).replace('.', ',')} cm`;
}

function formatMs(val?: number | null): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  return `${Math.round(val)} ms`;
}

function badgeToneClasses(tone: 'emerald' | 'amber' | 'rose' | 'sky'): string {
  if (tone === 'emerald') return 'bg-emerald-50 border-emerald-200 text-[#15803D]';
  if (tone === 'sky') return 'bg-sky-50 border-sky-200 text-sky-800';
  if (tone === 'amber') return 'bg-amber-50 border-amber-200 text-[#92400E]';
  return 'bg-rose-50 border-rose-200 text-[#B91C1C]';
}

const MODALITY_GROUPS: ReadonlyArray<{
  modality: JumpProtocolModality;
  heading: string;
  subtitle: string;
}> = [
  {
    modality: 'single',
    heading: '1 Salto vertical (SJ, CMJ y Abalakov)',
    subtitle: 'Squat Jump concéntrico (SJ), CMJ manos en cadera y brazos libres (Abalakov).',
  },
  {
    modality: 'repeated3',
    heading: '3 Saltos repetidos continuos',
    subtitle: 'Resistencia a la potencia y rigidez muscular en 3 saltos seguidos.',
  },
  {
    modality: 'drop1',
    heading: '1 Salto bajando de una altura (Drop Jump)',
    subtitle: 'Caída desde cajón / altura + rebote explosivo inmediato.',
  },
  {
    modality: 'drop3',
    heading: '3 Saltos bajando de una altura (Drop Jump × 3)',
    subtitle: 'Caída desde altura seguida de 3 saltos reactivos continuos.',
  },
];

const BIPODAL_TOTAL_COUNT = JUMP_PROTOCOL_CATALOG.filter((p) => p.stance === 'bipodal').length;
const UNIPODAL_TOTAL_COUNT = JUMP_PROTOCOL_CATALOG.filter((p) => p.stance === 'unipodal').length;

export function PatientJumpTestsTab({
  patient,
  records,
  weightKg,
  onAddRecord,
  onDeleteRecord,
}: PatientJumpTestsTabProps) {
  const effectiveWeightKg = weightKg ?? patient.weightKg ?? null;
  const todayIso = useMemo(() => formatIsoDate(new Date()), []);
  const [showForm, setShowForm] = useState(false);
  const [formStanceTab, setFormStanceTab] = useState<JumpProtocolStance>('bipodal');
  const [viewStanceTab, setViewStanceTab] = useState<JumpProtocolStance>('bipodal');

  const [date, setDate] = useState(todayIso);
  const [drafts, setDrafts] = useState<ProtocolsDraftMap>(() => createInitialDrafts());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [videoUploadingId, setVideoUploadingId] = useState<JumpProtocolId | null>(null);
  const [videoUploadStatus, setVideoUploadStatus] = useState<string>('');
  const [videoUploadProgress, setVideoUploadProgress] = useState<number>(0);
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [activeDetailModal, setActiveDetailModal] = useState<{
    protocolId: JumpProtocolId;
    recordId?: string;
  } | null>(null);

  const sortedRecords = useMemo(
    () =>
      [...records].sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
      ),
    [records],
  );

  const latest = sortedRecords[0] ?? null;
  const latestResolved = useMemo(
    () => (latest ? getResolvedJumpProtocols(latest) : {}),
    [latest],
  );

  const parsedDraftProtocols = useMemo(() => {
    const result: Partial<Record<JumpProtocolId, JumpProtocolData>> = {};
    for (const def of JUMP_PROTOCOL_CATALOG) {
      const parsed = parseProtocolDraft(def, drafts[def.id]);
      if (parsed) result[def.id] = parsed;
    }
    return result;
  }, [drafts]);

  const filledCounts = useMemo(() => {
    let bipodal = 0;
    let unipodal = 0;
    for (const def of JUMP_PROTOCOL_CATALOG) {
      if (hasJumpProtocolValues(parsedDraftProtocols[def.id])) {
        if (def.stance === 'bipodal') bipodal += 1;
        else unipodal += 1;
      }
    }
    return { bipodal, unipodal };
  }, [parsedDraftProtocols]);

  const latestCounts = useMemo(() => {
    let bipodal = 0;
    let unipodal = 0;
    for (const def of JUMP_PROTOCOL_CATALOG) {
      if (hasJumpProtocolValues(latestResolved[def.id])) {
        if (def.stance === 'bipodal') bipodal += 1;
        else unipodal += 1;
      }
    }
    return { bipodal, unipodal };
  }, [latestResolved]);

  const updateSeriesField = (
    protocolId: JumpProtocolId,
    side: 'bipodal' | 'left' | 'right',
    field: keyof SeriesDraft,
    value: string,
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [protocolId]: {
        ...prev[protocolId],
        [side]: {
          ...prev[protocolId][side],
          [field]: value,
        },
      },
    }));
  };

  const updateProtocolMeta = (
    protocolId: JumpProtocolId,
    patch: Partial<ProtocolDraft>,
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [protocolId]: {
        ...prev[protocolId],
        ...patch,
      },
    }));
  };

  const handleVideoFileChange = async (
    protocolId: JumpProtocolId,
    file: File | null,
  ) => {
    if (!file) return;
    const mp4Err = isValidMp4File(file);
    if (mp4Err) {
      setError(mp4Err);
      return;
    }
    setError(null);
    setVideoUploadingId(protocolId);
    setVideoUploadStatus('Preparando MP4 para todos los dispositivos...');
    setVideoUploadProgress(4);
    try {
      const previousVideoId = drafts[protocolId].videoId;
      const saved = await prepareAndUploadJumpVideo(patient.id, file, {
        onStatus: (msg) => setVideoUploadStatus(msg),
        onProgress: (pct) => setVideoUploadProgress(pct),
      });
      if (previousVideoId) {
        void deleteJumpVideo(previousVideoId);
        void deleteCloudJumpVideo(patient.id, previousVideoId);
      }
      updateProtocolMeta(protocolId, {
        videoId: saved.videoId,
        videoName: saved.videoName,
        videoUrl: '',
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo adjuntar ni sincronizar el video MP4.',
      );
    } finally {
      setVideoUploadingId(null);
      setVideoUploadStatus('');
      setVideoUploadProgress(0);
    }
  };

  const handleRemoveVideo = (protocolId: JumpProtocolId) => {
    const existingId = drafts[protocolId].videoId;
    if (existingId) {
      void deleteJumpVideo(existingId);
      void deleteCloudJumpVideo(patient.id, existingId);
    }
    updateProtocolMeta(protocolId, {
      videoId: undefined,
      videoName: undefined,
      videoUrl: '',
    });
  };

  const resetForm = (cleanupUnsavedVideos = false) => {
    if (cleanupUnsavedVideos) {
      for (const id of VALID_JUMP_PROTOCOL_IDS) {
        const vid = drafts[id].videoId;
        if (vid) {
          void deleteJumpVideo(vid);
          void deleteCloudJumpVideo(patient.id, vid);
        }
      }
    }
    setDate(todayIso);
    setDrafts(createInitialDrafts());
    setNotes('');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    for (const def of JUMP_PROTOCOL_CATALOG) {
      const rawUrl = drafts[def.id].videoUrl.trim();
      if (rawUrl && !isValidExternalVideoUrl(rawUrl)) {
        setError(
          `${def.shortTitle}: el enlace de video MP4 debe comenzar con https:// y tener máximo 500 caracteres.`,
        );
        return;
      }
    }

    const payload: Omit<JumpAssessmentRecord, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'> = {
      date,
      protocols: parsedDraftProtocols,
      notes: notes.trim() || undefined,
    };

    const validationError = validateJumpAssessmentInput(payload);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    setIsSaving(true);
    try {
      await onAddRecord(payload);
      resetForm(false);
      setShowForm(false);
      setSavedNotice(
        'Test de saltos y videos MP4 guardados y sincronizados en Progreso del paciente.',
      );
      window.setTimeout(() => setSavedNotice(null), 5000);
    } catch (err) {
      setError(formatJumpSaveError(err));
    } finally {
      setIsSaving(false);
    }
  };

  const renderSeriesInputs = (
    def: JumpProtocolDefinition,
    side: 'bipodal' | 'left' | 'right',
    series: SeriesDraft,
  ) => {
    const maxHeight = def.stance === 'unipodal' ? 90 : 120;
    const cmPlaceholder = def.stance === 'unipodal' ? '15.6' : '28.4';
    const msPlaceholder = def.stance === 'unipodal' ? '357' : '481';

    if (!def.isRepeated3) {
      return (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor={`jmp-${def.id}-${side}-1-cm`}
                className="block text-[11px] font-medium text-slate-600 mb-0.5"
              >
                Altura (cm)
              </label>
              <input
                id={`jmp-${def.id}-${side}-1-cm`}
                type="text"
                inputMode="decimal"
                value={series.jump1Cm}
                onChange={(e) => updateSeriesField(def.id, side, 'jump1Cm', e.target.value)}
                placeholder={cmPlaceholder}
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
              />
            </div>
            <div>
              <label
                htmlFor={`jmp-${def.id}-${side}-1-ms`}
                className="block text-[11px] font-medium text-slate-600 mb-0.5"
              >
                Vuelo (ms)
              </label>
              <input
                id={`jmp-${def.id}-${side}-1-ms`}
                type="text"
                inputMode="numeric"
                value={series.jump1FlightMs}
                onChange={(e) => updateSeriesField(def.id, side, 'jump1FlightMs', e.target.value)}
                placeholder={msPlaceholder}
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
              />
            </div>
          </div>

          {def.isDrop && (
            <div>
              <label
                htmlFor={`jmp-${def.id}-${side}-ct`}
                className="block text-[11px] font-medium text-slate-600 mb-0.5"
              >
                Tiempo contacto (ms · opc.)
              </label>
              <input
                id={`jmp-${def.id}-${side}-ct`}
                type="text"
                inputMode="numeric"
                value={series.contactTimeMs}
                onChange={(e) => updateSeriesField(def.id, side, 'contactTimeMs', e.target.value)}
                placeholder="Ej. 210"
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
              />
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-2">
        <div className="grid grid-cols-3 gap-1.5">
          {([1, 2, 3] as const).map((idx) => {
            const cmKey = `jump${idx}Cm` as keyof SeriesDraft;
            const msKey = `jump${idx}FlightMs` as keyof SeriesDraft;
            return (
              <div
                key={idx}
                className="rounded-lg bg-white border border-slate-200/90 p-2 space-y-1.5"
              >
                <p className="text-[10px] font-semibold text-slate-600 text-center">Salto {idx}</p>
                <input
                  id={`jmp-${def.id}-${side}-${idx}-cm`}
                  aria-label={`${def.shortTitle} ${side} salto ${idx} cm`}
                  type="text"
                  inputMode="decimal"
                  value={series[cmKey]}
                  onChange={(e) => updateSeriesField(def.id, side, cmKey, e.target.value)}
                  placeholder="cm"
                  className="w-full px-1.5 py-1 text-xs font-mono tabular-nums bg-slate-50/60 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                />
                <input
                  id={`jmp-${def.id}-${side}-${idx}-ms`}
                  aria-label={`${def.shortTitle} ${side} salto ${idx} ms`}
                  type="text"
                  inputMode="numeric"
                  value={series[msKey]}
                  onChange={(e) => updateSeriesField(def.id, side, msKey, e.target.value)}
                  placeholder="ms"
                  className="w-full px-1.5 py-1 text-xs font-mono tabular-nums bg-slate-50/60 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                />
              </div>
            );
          })}
        </div>
        <div>
          <label
            htmlFor={`jmp-${def.id}-${side}-ct`}
            className="block text-[11px] font-medium text-slate-600 mb-0.5"
          >
            Contacto promedio (ms · opc. para RSI)
          </label>
          <input
            id={`jmp-${def.id}-${side}-ct`}
            type="text"
            inputMode="numeric"
            value={series.contactTimeMs}
            onChange={(e) => updateSeriesField(def.id, side, 'contactTimeMs', e.target.value)}
            placeholder="Ej. 215"
            className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
          />
        </div>
      </div>
    );
  };

  const renderProtocolInputCard = (def: JumpProtocolDefinition) => {
    const draft = drafts[def.id];
    const parsed = parsedDraftProtocols[def.id];
    const biSum = summarizeJumpSeries(parsed?.bipodal, def.isRepeated3);
    const lSum = summarizeJumpSeries(parsed?.left, def.isRepeated3);
    const rSum = summarizeJumpSeries(parsed?.right, def.isRepeated3);
    const sym =
      def.stance === 'unipodal'
        ? calculateUnilateralJumpSymmetry(lSum?.primaryCm ?? undefined, rSum?.primaryCm ?? undefined)
        : null;

    const hasVideo = Boolean(draft.videoId || draft.videoUrl.trim());
    const isUploading = videoUploadingId === def.id;

    return (
      <div
        key={def.id}
        data-testid={`jump-input-card-${def.id}`}
        className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col justify-between gap-3"
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                <span
                  className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                    def.arms === 'hips'
                      ? 'bg-teal-50 border-teal-200 text-[#0F766E]'
                      : 'bg-sky-50 border-sky-200 text-sky-800'
                  }`}
                >
                  {def.armsLabel}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-medium text-slate-600">
                  {def.modalityLabel}
                </span>
              </div>
              <h4 className="text-sm font-semibold text-[#18181B] leading-snug">{def.title}</h4>
            </div>
          </div>

          {def.isDrop && (
            <div className="flex items-center gap-2 rounded-lg bg-amber-50/70 border border-amber-200/80 px-3 py-2">
              <ArrowDownToLine className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
              <label
                htmlFor={`jmp-${def.id}-drop-cm`}
                className="text-[11px] font-medium text-[#92400E] whitespace-nowrap"
              >
                Altura caída (cm):
              </label>
              <input
                id={`jmp-${def.id}-drop-cm`}
                type="text"
                inputMode="decimal"
                value={draft.dropHeightCm}
                onChange={(e) => updateProtocolMeta(def.id, { dropHeightCm: e.target.value })}
                placeholder={def.stance === 'bipodal' ? '30' : '20'}
                className="w-20 px-2 py-1 text-xs font-mono tabular-nums bg-white border border-amber-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-400/30 focus:border-amber-500"
              />
            </div>
          )}

          {def.stance === 'bipodal' ? (
            renderSeriesInputs(def, 'bipodal', draft.bipodal)
          ) : (
            <div className="grid grid-cols-1 gap-2.5">
              <div className="rounded-lg bg-white/80 border border-slate-200 p-2.5 space-y-2">
                <p className="text-[11px] font-bold text-[#0F766E] uppercase tracking-wide">
                  Pierna izquierda
                </p>
                {renderSeriesInputs(def, 'left', draft.left)}
              </div>
              <div className="rounded-lg bg-white/80 border border-slate-200 p-2.5 space-y-2">
                <p className="text-[11px] font-bold text-[#B45309] uppercase tracking-wide">
                  Pierna derecha
                </p>
                {renderSeriesInputs(def, 'right', draft.right)}
              </div>
            </div>
          )}

          {/* Live Calculated Badges */}
          {def.stance === 'bipodal' && def.isRepeated3 && biSum && (
            <div className="px-2.5 py-1.5 rounded-lg bg-violet-50 border border-violet-200 text-[11px] font-mono tabular-nums text-violet-900 flex flex-wrap items-center justify-between gap-1.5">
              {biSum.avgCm !== null && (
                <span>
                  Prom: <strong>{formatCm(biSum.avgCm)}</strong>
                </span>
              )}
              {biSum.avgFlightMs !== null && (
                <span>
                  Vuelo: <strong>{formatMs(biSum.avgFlightMs)}</strong>
                </span>
              )}
              {biSum.fatiguePct !== null && (
                <span>
                  Caída: <strong>{biSum.fatiguePct.toFixed(1).replace('.', ',')}%</strong>
                </span>
              )}
              {biSum.rsi !== null && (
                <span>
                  RSI: <strong>{biSum.rsi.toFixed(2).replace('.', ',')}</strong>
                </span>
              )}
            </div>
          )}

          {sym && (
            <div
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium flex flex-wrap items-center justify-between gap-1.5 ${badgeToneClasses(sym.tone)}`}
            >
              <span>{sym.label}</span>
              <span className="font-mono tabular-nums font-bold">
                Asim. {sym.asymmetryPct.toFixed(1).replace('.', ',')}% · LSI{' '}
                {sym.lsiPct.toFixed(1).replace('.', ',')}%
              </span>
            </div>
          )}
        </div>

        {/* MP4 Video Attachment Bar */}
        <div className="pt-2.5 border-t border-slate-200/80 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                isUploading
                  ? 'bg-teal-50 border-teal-200 text-[#0F766E] cursor-wait'
                  : hasVideo
                    ? 'bg-teal-50 border-teal-200 text-[#0F766E] cursor-pointer'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer'
              }`}
            >
              {isUploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>
                {isUploading
                  ? `Subiendo (${videoUploadProgress}%)...`
                  : hasVideo
                    ? 'Cambiar MP4'
                    : 'Adjuntar video MP4'}
              </span>
              <input
                type="file"
                accept="video/mp4,.mp4"
                disabled={Boolean(videoUploadingId)}
                data-testid={`jump-video-input-${def.id}`}
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  void handleVideoFileChange(def.id, f);
                  e.target.value = '';
                }}
                className="sr-only"
              />
            </label>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  updateProtocolMeta(def.id, { showUrlInput: !draft.showUrlInput })
                }
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                title="Pegar enlace MP4 (https://)"
              >
                <Link2 className="w-3 h-3" />
                Enlace
              </button>
              {hasVideo && (
                <button
                  type="button"
                  onClick={() => handleRemoveVideo(def.id)}
                  aria-label="Quitar video MP4"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-rose-700 hover:bg-rose-50 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  Quitar
                </button>
              )}
            </div>
          </div>

          {isUploading && (
            <div className="space-y-1">
              <p className="text-[11px] text-[#0F766E] font-medium truncate">
                {videoUploadStatus || 'Optimizando y subiendo a la nube...'}
              </p>
              <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#0F766E] rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(8, videoUploadProgress)}%` }}
                />
              </div>
            </div>
          )}

          {hasVideo && !isUploading && (
            <p
              data-testid={`jump-video-attached-${def.id}`}
              className="text-[11px] text-[#0F766E] font-medium flex items-center gap-1.5 truncate"
            >
              <Film className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {draft.videoName
                  ? `${draft.videoName} (en la nube)`
                  : draft.videoUrl
                    ? 'Enlace MP4 externo adjunto'
                    : 'Video MP4 en la nube'}
              </span>
            </p>
          )}

          {draft.showUrlInput && (
            <input
              type="url"
              value={draft.videoUrl}
              onChange={(e) => {
                const nextUrl = e.target.value;
                updateProtocolMeta(def.id, {
                  videoUrl: nextUrl,
                  videoId: nextUrl.trim() ? undefined : draft.videoId,
                  videoName: nextUrl.trim()
                    ? 'Video MP4 externo'
                    : draft.videoId
                      ? draft.videoName
                      : undefined,
                });
              }}
              placeholder="https://.../salto.mp4"
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
            />
          )}
        </div>
      </div>
    );
  };

  const visibleLatestProtocols = useMemo(
    () =>
      JUMP_PROTOCOL_CATALOG.filter(
        (def) => def.stance === viewStanceTab && hasJumpProtocolValues(latestResolved[def.id]),
      ),
    [viewStanceTab, latestResolved],
  );

  return (
    <section data-testid="dossier-jump-tests-tab" className="space-y-6">
      {/* Header & Action Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold text-[#18181B]">
            Evaluación de Saltos y Potencia
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Batería completa de 16 saltos (Bipodal y Unipodal · manos en cintura y brazos libres · 1 salto, 3 saltos y bajando de altura) con altura (cm), tiempo de vuelo (ms) y video MP4 por salto para {patient.fullName}.
          </p>
        </div>

        <button
          type="button"
          data-testid="toggle-jump-form-btn"
          onClick={() => {
            if (showForm) {
              resetForm(true);
            }
            setShowForm((prev) => !prev);
            setError(null);
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            showForm
              ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
          }`}
        >
          {showForm ? (
            <>
              <X className="w-3.5 h-3.5" />
              Cerrar formulario
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" />
              Registrar Test de Saltos
            </>
          )}
        </button>
      </div>

      {savedNotice && (
        <div
          role="status"
          data-testid="jump-saved-notice"
          className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-[#15803D] flex items-center justify-between gap-2"
        >
          <span>{savedNotice}</span>
          <button
            type="button"
            onClick={() => setSavedNotice(null)}
            aria-label="Cerrar aviso"
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Recording Form (Full 16-Protocol Battery + Per-Jump MP4 Uploader) */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          noValidate
          data-testid="jump-assessment-form"
          className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="font-display text-base font-semibold text-[#18181B]">
                Nuevo registro de saltos y videos MP4
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Completa las pruebas realizadas hoy (Bipodal y/o Unipodal) y adjunta el video MP4 de cada salto si deseas que el paciente lo revise en su Progreso.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="jump-date" className="text-xs font-medium text-slate-600">
                Fecha
              </label>
              <input
                id="jump-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-white text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
              />
            </div>
          </div>

          {/* Stance Segmented Switch */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="jump-form-tab-bipodal"
              onClick={() => setFormStanceTab('bipodal')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                formStanceTab === 'bipodal'
                  ? 'bg-[#0F766E] border-[#0F766E] text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Saltos Bipodales ({BIPODAL_TOTAL_COUNT})
              {filledCounts.bipodal > 0 && (
                <span className="ml-2 px-1.5 py-0.5 rounded bg-white/20 font-mono tabular-nums text-[10px]">
                  {filledCounts.bipodal}/{BIPODAL_TOTAL_COUNT}
                </span>
              )}
            </button>

            <button
              type="button"
              data-testid="jump-form-tab-unipodal"
              onClick={() => setFormStanceTab('unipodal')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                formStanceTab === 'unipodal'
                  ? 'bg-[#0F766E] border-[#0F766E] text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Saltos Unipodales · Izq / Der ({UNIPODAL_TOTAL_COUNT})
              {filledCounts.unipodal > 0 && (
                <span className="ml-2 px-1.5 py-0.5 rounded bg-white/20 font-mono tabular-nums text-[10px]">
                  {filledCounts.unipodal}/{UNIPODAL_TOTAL_COUNT}
                </span>
              )}
            </button>
          </div>

          {/* 4 Modality Groups (2 protocol cards each = 8 per tab) */}
          <div className="space-y-5">
            {MODALITY_GROUPS.map((group) => {
              const groupProtocols = JUMP_PROTOCOL_CATALOG.filter(
                (p) => p.stance === formStanceTab && p.modality === group.modality,
              );
              return (
                <div key={group.modality} className="space-y-2.5">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                      {group.heading}
                    </h4>
                    <p className="text-[11px] text-slate-500">{group.subtitle}</p>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                    {groupProtocols.map((def) => renderProtocolInputCard(def))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Notes */}
          <div>
            <label htmlFor="jump-notes" className="block text-xs font-medium text-slate-700 mb-1">
              Observaciones clínicas (opcional)
            </label>
            <textarea
              id="jump-notes"
              rows={2}
              maxLength={400}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Aterrizaje estable en Drop Jump bipodal y unipodal, sin valgo dinámico."
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs font-medium text-[#B91C1C] bg-rose-50 border border-rose-200 rounded-lg px-3 py-2"
            >
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                resetForm(true);
                setShowForm(false);
              }}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              data-testid="save-jump-assessment-btn"
              disabled={isSaving || videoUploadingId !== null}
              className="px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {isSaving ? 'Guardando...' : 'Guardar Test de Saltos'}
            </button>
          </div>
        </form>
      )}

      {/* Latest Control Summary Grid (Clickable Cards to inspect metrics & MP4 video) */}
      {latest && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#18181B]">
                Último control registrado
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 capitalize">
                {formatFullDateEs(latest.date)} · Haz clic en cualquier salto para ver detalle y video MP4
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewStanceTab('bipodal')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  viewStanceTab === 'bipodal'
                    ? 'bg-[#0F766E] border-[#0F766E] text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                Bipodal ({latestCounts.bipodal})
              </button>
              <button
                type="button"
                onClick={() => setViewStanceTab('unipodal')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  viewStanceTab === 'unipodal'
                    ? 'bg-[#0F766E] border-[#0F766E] text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                Unipodal ({latestCounts.unipodal})
              </button>
            </div>
          </div>

          {visibleLatestProtocols.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
              No se registraron saltos {viewStanceTab === 'bipodal' ? 'bipodales' : 'unipodales'} en el último control.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
              {visibleLatestProtocols.map((def) => {
                const pData = latestResolved[def.id]!;
                const bi = summarizeJumpSeries(pData.bipodal, def.isRepeated3);
                const l = summarizeJumpSeries(pData.left, def.isRepeated3);
                const r = summarizeJumpSeries(pData.right, def.isRepeated3);
                const sym =
                  def.stance === 'unipodal'
                    ? calculateUnilateralJumpSymmetry(
                        l?.primaryCm ?? undefined,
                        r?.primaryCm ?? undefined,
                      )
                    : null;
                const abk =
                  def.id === 'cmj_free'
                    ? calculateAbalakovContribution(
                        latestResolved.cmj_hip?.bipodal?.jump1Cm,
                        bi?.primaryCm ?? undefined,
                      )
                    : null;
                const hasVid = Boolean(pData.videoId || pData.videoUrl);

                return (
                  <button
                    key={def.id}
                    type="button"
                    data-testid={`kine-jump-card-${def.id}`}
                    onClick={() =>
                      setActiveDetailModal({ protocolId: def.id, recordId: latest.id })
                    }
                    className="text-left rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-teal-50/35 hover:border-[#0F766E]/45 p-4 flex flex-col justify-between gap-2.5 transition-colors cursor-pointer group"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-500 truncate">
                          {def.armsLabel}
                        </span>
                        {hasVid ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-teal-100 text-[#0F766E] text-[10px] font-semibold shrink-0">
                            <Film className="w-3 h-3" />
                            MP4
                          </span>
                        ) : def.isRepeated3 ? (
                          <Repeat className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                        ) : def.stance === 'unipodal' ? (
                          <Scale className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                        ) : (
                          <Zap className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                        )}
                      </div>
                      <p className="text-xs font-bold text-[#18181B] leading-snug">
                        {def.shortTitle}
                      </p>
                      {typeof pData.dropHeightCm === 'number' && (
                        <p className="text-[10px] font-mono tabular-nums text-[#92400E]">
                          Caída desde {pData.dropHeightCm} cm
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-200/70 space-y-1">
                      {def.stance === 'bipodal' ? (
                        <>
                          <p className="font-mono tabular-nums text-xl font-bold text-[#18181B]">
                            {formatCm(bi?.primaryCm)}
                            {def.isRepeated3 && bi?.primaryCm !== null && (
                              <span className="text-[10px] font-normal text-slate-400 ml-1">
                                prom.
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-slate-600 flex items-center gap-1">
                            <Timer className="w-3 h-3 text-[#0F766E]" />
                            {formatMs(bi?.primaryFlightMs)}
                            {abk
                              ? ` · ${abk.percent >= 0 ? '+' : ''}${abk.percent.toFixed(0)}%`
                              : ''}
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="font-mono tabular-nums text-xs font-bold text-[#18181B]">
                            I: {formatCm(l?.primaryCm)} · D: {formatCm(r?.primaryCm)}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-slate-600">
                            {sym
                              ? `Asim. ${sym.asymmetryPct.toFixed(1).replace('.', ',')}% · LSI ${sym.lsiPct.toFixed(0)}%`
                              : `Vuelo I: ${formatMs(l?.primaryFlightMs)} · D: ${formatMs(r?.primaryFlightMs)}`}
                          </p>
                        </>
                      )}

                      <div className="flex items-center justify-end text-[11px] font-semibold text-[#0F766E] pt-0.5">
                        <span>Abrir</span>
                        <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Full 4-section Biomechanics Summary (Direct, Force/Power, Neuromuscular Indices & Reactive) */}
          <JumpBiomechanicsPanel
            record={latest}
            weightKg={effectiveWeightKg}
            audience="kinesiologist"
          />
        </div>
      )}

      {/* Chronological History */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-[#18181B]">
          Historial de evaluaciones de salto ({sortedRecords.length})
        </h3>

        {sortedRecords.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-10 px-4 text-center space-y-2">
            <Activity className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-700">
              Aún no hay evaluaciones de salto registradas
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Haz clic en &ldquo;Registrar Test de Saltos&rdquo; para cargar cualquier salto Bipodal o Unipodal con su video MP4 y mostrarlo en el Progreso del paciente.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {sortedRecords.map((rec) => {
              const resolved = getResolvedJumpProtocols(rec);
              const presentIds = VALID_JUMP_PROTOCOL_IDS.filter((id) =>
                hasJumpProtocolValues(resolved[id]),
              );
              return (
                <article
                  key={rec.id}
                  data-testid={`jump-history-item-${rec.id}`}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/70">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#18181B]">
                      <Calendar className="w-3.5 h-3.5 text-[#0F766E]" />
                      <span className="capitalize">{formatFullDateEs(rec.date)}</span>
                      <span className="text-[11px] font-normal text-slate-500">
                        · {presentIds.length} {presentIds.length === 1 ? 'prueba' : 'pruebas'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onDeleteRecord(rec.id)}
                      aria-label="Eliminar registro de saltos"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs text-slate-500 hover:text-[#B91C1C] hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Eliminar
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                    {presentIds.map((pid) => {
                      const def = getJumpProtocolDefinition(pid);
                      const pData = resolved[pid]!;
                      const bi = summarizeJumpSeries(pData.bipodal, def.isRepeated3);
                      const l = summarizeJumpSeries(pData.left, def.isRepeated3);
                      const r = summarizeJumpSeries(pData.right, def.isRepeated3);
                      const hasVid = Boolean(pData.videoId || pData.videoUrl);

                      return (
                        <button
                          key={pid}
                          type="button"
                          onClick={() =>
                            setActiveDetailModal({ protocolId: pid, recordId: rec.id })
                          }
                          className="text-left rounded-lg bg-white border border-slate-200/80 hover:border-[#0F766E]/50 px-3 py-2 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[11px] font-semibold text-slate-700 truncate">
                              {def.shortTitle}
                            </span>
                            {hasVid && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-teal-50 text-[#0F766E] text-[10px] font-semibold shrink-0">
                                <Film className="w-2.5 h-2.5" />
                                MP4
                              </span>
                            )}
                          </div>
                          <p className="font-mono tabular-nums text-xs font-bold text-[#18181B] mt-1">
                            {def.stance === 'bipodal'
                              ? `${formatCm(bi?.primaryCm)}${bi?.primaryFlightMs ? ` · ${formatMs(bi.primaryFlightMs)}` : ''}`
                              : `I: ${formatCm(l?.primaryCm)} · D: ${formatCm(r?.primaryCm)}`}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {rec.notes && (
                    <p className="text-xs text-slate-600 leading-relaxed pt-1">
                      <span className="font-semibold text-slate-800">Notas:</span> {rec.notes}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {activeDetailModal && (
        <JumpDetailModal
          patientId={patient.id}
          protocolId={activeDetailModal.protocolId}
          records={records}
          initialRecordId={activeDetailModal.recordId}
          weightKg={effectiveWeightKg}
          canUploadToCloud={true}
          onClose={() => setActiveDetailModal(null)}
        />
      )}
    </section>
  );
}
