import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownToLine,
  ArrowUpRight,
  Calendar,
  ChevronRight,
  Clock,
  Droplets,
  Dumbbell,
  Film,
  Flame,
  Gauge,
  HeartPulse,
  Repeat,
  Scale,
  Sparkles,
  Timer,
  X,
  Zap,
} from 'lucide-react';
import { useClinicalStore } from '../../context/ClinicalStoreContext';
import { BrandWatermark } from '../BrandLogo';
import { JumpDetailModal } from '../shared/JumpDetailModal';
import type {
  AppointmentModality,
  JumpAssessmentRecord,
  JumpProtocolData,
  JumpProtocolId,
  JumpProtocolStance,
  Patient,
} from '../../types/clinical';
import { useTodayIso } from '../../utils/useTodayIso';
import {
  DEFAULT_PLAN_SESSIONS,
  DEFAULT_WEEKLY_SESSIONS_TARGET,
  JUMP_PROTOCOL_CATALOG,
  buildDailyReadinessTrend,
  buildJumpTrend,
  calculateAbalakovContribution,
  calculateInternalLoadAu,
  calculatePainTrend,
  calculatePatientSessionMetrics,
  calculateUnilateralJumpSymmetry,
  calculateWaterGoalMl,
  describeEvaSeverity,
  describeHydrationStatus,
  describeInternalLoadZone,
  describeRpeLevel,
  describeWellnessStatus,
  formatFullDateEs,
  formatLitersEs,
  formatShortDateEs,
  getCheckInForDate,
  getEffectiveRpeForDate,
  getLatestDailyCheckIn,
  getResolvedJumpProtocols,
  getSessionDurationForDate,
  hasJumpProtocolValues,
  resolveEffectivePatientWeightKg,
  resolveLatestSessionInternalLoad,
  summarizeJumpSeries,
  type DailyReadinessTrendPoint,
} from '../../utils/clinicalMath';
import { JumpBiomechanicsPanel } from '../shared/JumpBiomechanicsPanel';

interface PatientProgressViewProps {
  patient: Patient;
}

function modalityLabel(modality?: AppointmentModality): string | null {
  if (modality === 'Consulta') return 'En consulta';
  if (modality === 'Domicilio') return 'A domicilio';
  if (modality === 'Online') return 'Online';
  return null;
}

function loadZoneBadgeClasses(tone: 'sky' | 'teal' | 'amber' | 'rose'): string {
  if (tone === 'sky') return 'bg-sky-50 border-sky-200 text-sky-800';
  if (tone === 'teal') return 'bg-teal-50 border-teal-200 text-[#0F766E]';
  if (tone === 'amber') return 'bg-amber-50 border-amber-200 text-[#92400E]';
  return 'bg-rose-50 border-rose-200 text-[#B91C1C]';
}

function jumpToneBadgeClasses(tone: 'emerald' | 'sky' | 'amber' | 'rose'): string {
  if (tone === 'emerald') return 'bg-emerald-50 border-emerald-200 text-[#15803D]';
  if (tone === 'sky') return 'bg-sky-50 border-sky-200 text-sky-800';
  if (tone === 'amber') return 'bg-amber-50 border-amber-200 text-[#92400E]';
  return 'bg-rose-50 border-rose-200 text-[#B91C1C]';
}

function formatCmValue(val?: number | null): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  return `${val.toFixed(1).replace('.', ',')} cm`;
}

function formatMsValue(val?: number | null): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  return `${Math.round(val)} ms`;
}

function formatCmDelta(curr?: number, prev?: number): string | null {
  if (
    typeof curr !== 'number' ||
    typeof prev !== 'number' ||
    !Number.isFinite(curr) ||
    !Number.isFinite(prev)
  ) {
    return null;
  }
  const diff = Number((curr - prev).toFixed(1));
  if (diff === 0) return 'Igual al control anterior';
  return `${diff > 0 ? '+' : ''}${diff.toFixed(1).replace('.', ',')} cm vs anterior`;
}

function RpeTooltipContent({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ payload?: DailyReadinessTrendPoint }>;
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm text-xs space-y-1">
      <p className="font-semibold text-[#18181B]">{label}</p>
      <p className="font-mono tabular-nums text-slate-700">
        Esfuerzo RPE: <span className="font-bold text-[#B45309]">{point.rpe ?? '—'}/10</span>
      </p>
      {point.internalLoadAu !== null && point.workDurationMinutes !== null && (
        <p className="font-mono tabular-nums text-[#92400E] bg-amber-50 border border-amber-200/80 rounded-md px-2 py-0.5 font-semibold">
          Carga interna: {point.internalLoadAu} UA ({point.workDurationMinutes} min)
        </p>
      )}
    </div>
  );
}

export function PatientProgressView({ patient }: PatientProgressViewProps) {
  const {
    appointments,
    getBodyCompositions,
    getDailyCheckIns,
    getEvolutions,
    getEvaluations,
    getJumpAssessments,
    getWorkoutLogs,
  } = useClinicalStore();
  const todayIso = useTodayIso();
  const [showAllSessions, setShowAllSessions] = useState(false);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [jumpStanceTab, setJumpStanceTab] = useState<JumpProtocolStance>('bipodal');
  const [selectedJumpProtocolId, setSelectedJumpProtocolId] = useState<JumpProtocolId | null>(null);

  useEffect(() => {
    setSelectedSessionId(null);
    setSelectedJumpProtocolId(null);
    setShowAllSessions(false);
  }, [patient.id]);

  useEffect(() => {
    if (!selectedSessionId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedSessionId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedSessionId]);

  const evolutions = getEvolutions(patient.id);
  const evaluations = getEvaluations(patient.id);
  const bodyCompositions = getBodyCompositions(patient.id);
  const jumpRecords = getJumpAssessments(patient.id);
  const logs = getWorkoutLogs(patient.id);
  const dailyCheckIns = getDailyCheckIns(patient.id);

  const effectiveWeightKg = useMemo(
    () => resolveEffectivePatientWeightKg(patient, bodyCompositions, evaluations),
    [patient, bodyCompositions, evaluations],
  );

  const sortedJumpRecords = useMemo(
    () =>
      [...jumpRecords].sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
      ),
    [jumpRecords],
  );
  const latestJump = sortedJumpRecords[0] ?? null;
  const jumpTrend = useMemo(() => buildJumpTrend(jumpRecords), [jumpRecords]);
  const hasSjTrend = useMemo(
    () => jumpTrend.some((pt) => pt.sjHipCm !== null),
    [jumpTrend],
  );

  // Resolve the latest & previous entry per protocol across all recorded evaluations
  const latestByProtocol = useMemo(() => {
    const map = new Map<
      JumpProtocolId,
      {
        latest: { record: JumpAssessmentRecord; data: JumpProtocolData };
        previous?: { record: JumpAssessmentRecord; data: JumpProtocolData };
      }
    >();
    for (const rec of sortedJumpRecords) {
      const resolved = getResolvedJumpProtocols(rec);
      for (const def of JUMP_PROTOCOL_CATALOG) {
        const data = resolved[def.id];
        if (!data || !hasJumpProtocolValues(data)) continue;
        const existing = map.get(def.id);
        if (!existing) {
          map.set(def.id, { latest: { record: rec, data } });
        } else if (!existing.previous) {
          existing.previous = { record: rec, data };
        }
      }
    }
    return map;
  }, [sortedJumpRecords]);

  const jumpStanceCounts = useMemo(() => {
    let bipodal = 0;
    let unipodal = 0;
    for (const def of JUMP_PROTOCOL_CATALOG) {
      if (latestByProtocol.has(def.id)) {
        if (def.stance === 'bipodal') bipodal += 1;
        else unipodal += 1;
      }
    }
    return { bipodal, unipodal };
  }, [latestByProtocol]);

  const visibleJumpProtocols = useMemo(
    () =>
      JUMP_PROTOCOL_CATALOG.filter(
        (def) => def.stance === jumpStanceTab && latestByProtocol.has(def.id),
      ),
    [jumpStanceTab, latestByProtocol],
  );

  const waterGoalMl = useMemo(
    () => calculateWaterGoalMl(patient.weightKg),
    [patient.weightKg],
  );
  const waterGoalLiters = Number((waterGoalMl / 1000).toFixed(2));

  const painTrend = useMemo(
    () => calculatePainTrend(evaluations, evolutions, logs),
    [evaluations, evolutions, logs],
  );

  const readinessTrend = useMemo(
    () => buildDailyReadinessTrend(dailyCheckIns, logs, waterGoalMl, 14, evolutions),
    [dailyCheckIns, logs, waterGoalMl, evolutions],
  );
  const hasWellnessData = useMemo(
    () => readinessTrend.some((p) => p.wellnessTotal !== null),
    [readinessTrend],
  );
  const hasRpeData = useMemo(
    () => readinessTrend.some((p) => p.rpe !== null),
    [readinessTrend],
  );
  const hasHydrationData = useMemo(
    () => readinessTrend.some((p) => p.waterMl > 0),
    [readinessTrend],
  );

  const latestCheckIn = useMemo(
    () => getLatestDailyCheckIn(dailyCheckIns),
    [dailyCheckIns],
  );
  const todayCheckIn = useMemo(
    () => getCheckInForDate(dailyCheckIns, todayIso),
    [dailyCheckIns, todayIso],
  );
  const latestWellnessStatus = useMemo(
    () =>
      typeof latestCheckIn?.wellnessTotal === 'number'
        ? describeWellnessStatus(latestCheckIn.wellnessTotal)
        : null,
    [latestCheckIn?.wellnessTotal],
  );
  const latestRpeMeta = useMemo(
    () =>
      typeof latestCheckIn?.rpe === 'number' ? describeRpeLevel(latestCheckIn.rpe) : null,
    [latestCheckIn?.rpe],
  );
  const todayHydration = useMemo(
    () =>
      describeHydrationStatus(
        todayCheckIn?.waterMl ?? 0,
        todayCheckIn?.waterGoalMl ?? waterGoalMl,
      ),
    [todayCheckIn?.waterMl, todayCheckIn?.waterGoalMl, waterGoalMl],
  );

  const todayWorkMinutes = useMemo(
    () => getSessionDurationForDate(evolutions, todayIso),
    [evolutions, todayIso],
  );
  const latestInternalLoad = useMemo(
    () => resolveLatestSessionInternalLoad(dailyCheckIns, evolutions, logs, todayIso),
    [dailyCheckIns, evolutions, logs, todayIso],
  );

  const sessionMetrics = useMemo(
    () =>
      calculatePatientSessionMetrics(
        appointments,
        evolutions,
        patient.id,
        todayIso,
        patient.planTotalSessions ?? DEFAULT_PLAN_SESSIONS,
        patient.weeklyTargetSessions ?? DEFAULT_WEEKLY_SESSIONS_TARGET,
      ),
    [
      appointments,
      evolutions,
      patient.id,
      todayIso,
      patient.planTotalSessions,
      patient.weeklyTargetSessions,
    ],
  );
  const sessionProgressPercent = useMemo(
    () =>
      Math.min(
        100,
        Math.round(
          (sessionMetrics.completedSessions / Math.max(1, sessionMetrics.planTotalSessions)) * 100,
        ),
      ),
    [sessionMetrics.completedSessions, sessionMetrics.planTotalSessions],
  );

  const sortedSessions = useMemo(
    () =>
      [...evolutions].sort(
        (a, b) => b.date.localeCompare(a.date) || b.sessionNumber - a.sessionNumber,
      ),
    [evolutions],
  );
  const avgWorkMinutes = useMemo(() => {
    const withDuration = sortedSessions.filter(
      (s) => typeof s.workDurationMinutes === 'number' && s.workDurationMinutes >= 5,
    );
    if (withDuration.length === 0) return null;
    const sum = withDuration.reduce((acc, s) => acc + (s.workDurationMinutes ?? 0), 0);
    return Math.round(sum / withDuration.length);
  }, [sortedSessions]);

  const visibleSessions = showAllSessions ? sortedSessions : sortedSessions.slice(0, 4);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#18181B]">Tu progreso real</h1>
        <p className="text-sm text-slate-600 mt-1">
          Gráficos actualizados automáticamente con tu bienestar diario, esfuerzo percibido, carga interna de tus sesiones, hidratación y evolución de dolor.
        </p>
      </div>

      {/* 2x2 Independent Progress Charts Grid */}
      <div
        data-testid="patient-readiness-charts"
        className="grid grid-cols-1 lg:grid-cols-2 gap-6"
      >
        {/* Chart 1: Test Wellness (Independent) */}
        <section
          data-testid="chart-wellness"
          className="bg-white border border-slate-200 rounded-2xl p-6"
        >
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-[#18181B]">
                Test Wellness
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tu estado diario de recuperación y bienestar (escala 5–25).
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0F766E] bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-lg font-mono tabular-nums whitespace-nowrap shrink-0">
              <HeartPulse className="w-3.5 h-3.5" />
              {typeof latestCheckIn?.wellnessTotal === 'number' && latestWellnessStatus
                ? `${latestCheckIn.wellnessTotal}/25 · ${latestWellnessStatus.label}`
                : 'Sin registro'}
            </span>
          </div>

          {!hasWellnessData ? (
            <p className="text-sm text-slate-500 py-10 text-center">
              Responde tu Test Wellness en "Mi Rutina" para ver tu evolución diaria aquí.
            </p>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={readinessTrend}
                  margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="wellnessGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0F766E" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#0F766E" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 12 }} tickLine={false} />
                  <YAxis
                    domain={[5, 25]}
                    ticks={[5, 10, 15, 20, 25]}
                    tick={{ fill: '#64748B', fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    formatter={(val) => [`${val ?? '—'}/25`, 'Test Wellness']}
                    contentStyle={{ borderRadius: '12px', borderColor: '#E2E8F0', fontSize: '12px' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="wellnessTotal"
                    stroke="#0F766E"
                    strokeWidth={2.5}
                    fill="url(#wellnessGrad)"
                    dot={{ r: 3.5, fill: '#0F766E' }}
                    connectNulls
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Chart 2: Esfuerzo Percibido RPE + Highlighted Carga Interna de la Sesión */}
        <section
          data-testid="chart-rpe"
          className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-start justify-between gap-3 mb-3.5">
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold text-[#18181B]">
                  Esfuerzo Percibido (RPE)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Intensidad percibida (Borg 1–10) y carga interna de la sesión.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#92400E] bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg font-mono tabular-nums whitespace-nowrap shrink-0">
                <Gauge className="w-3.5 h-3.5 text-[#D97706]" />
                {typeof latestCheckIn?.rpe === 'number' && latestRpeMeta
                  ? `RPE ${latestCheckIn.rpe}/10 · ${latestRpeMeta.label}`
                  : 'Sin registro'}
              </span>
            </div>

            {/* Highlighted Session Internal Load Banner (Auto-generated from RPE × workDurationMinutes) */}
            <div
              data-testid="chart-rpe-internal-load"
              className="mb-4 rounded-xl bg-amber-50/80 border border-amber-200/90 px-4 py-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-white border border-amber-200 text-[#D97706] flex items-center justify-center shrink-0">
                    <Flame className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#92400E]">
                      Carga interna de la sesión
                      {latestInternalLoad
                        ? latestInternalLoad.isToday
                          ? ' · Hoy'
                          : ` · ${formatShortDateEs(latestInternalLoad.date)}`
                        : ''}
                    </p>
                    {latestInternalLoad ? (
                      <p className="text-xs text-slate-700 font-mono tabular-nums mt-0.5">
                        RPE <span className="font-bold text-[#18181B]">{latestInternalLoad.rpe}/10</span> ×{' '}
                        <span className="font-bold text-[#18181B]">
                          {latestInternalLoad.workDurationMinutes} min
                        </span>
                        {latestInternalLoad.sessionNumber
                          ? ` (Sesión #${latestInternalLoad.sessionNumber})`
                          : ''}
                      </p>
                    ) : todayWorkMinutes !== null ? (
                      <p className="text-xs text-slate-700 mt-0.5">
                        Sesión de hoy registrada (<span className="font-mono font-semibold">{todayWorkMinutes} min</span>) · Responde tu RPE para ver tu carga interna.
                      </p>
                    ) : (
                      <p className="text-xs text-slate-600 mt-0.5">
                        Se genera automáticamente (<span className="font-mono">RPE × tiempo</span>) cuando tu kinesiólogo complete la sesión de hoy.
                      </p>
                    )}
                  </div>
                </div>

                {latestInternalLoad && (
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      data-testid="chart-rpe-internal-load-value"
                      className="font-mono tabular-nums text-2xl font-bold text-[#18181B] leading-none"
                    >
                      {latestInternalLoad.loadAu}
                      <span className="text-xs font-semibold text-[#92400E] ml-1">UA</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${loadZoneBadgeClasses(latestInternalLoad.zone.tone)}`}
                    >
                      {latestInternalLoad.zone.label}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {!hasRpeData ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              Registra tu esfuerzo percibido (RPE) en "Mi Rutina" para ver tu curva diaria aquí.
            </p>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={readinessTrend}
                  margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="rpeGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#D97706" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#D97706" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 12 }} tickLine={false} />
                  <YAxis
                    domain={[0, 10]}
                    ticks={[0, 2, 4, 6, 8, 10]}
                    tick={{ fill: '#64748B', fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip content={<RpeTooltipContent />} />
                  <Area
                    type="monotone"
                    dataKey="rpe"
                    stroke="#D97706"
                    strokeWidth={2.5}
                    fill="url(#rpeGrad)"
                    dot={{ r: 3.5, fill: '#D97706' }}
                    connectNulls
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Chart 3: Daily Hydration (Liters vs Daily Target) */}
        <section
          data-testid="chart-hydration"
          className="bg-white border border-slate-200 rounded-2xl p-6"
        >
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-[#18181B]">
                Hidratación diaria (Litros)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Agua registrada cada día comparada con tu meta diaria ({formatLitersEs(waterGoalMl)}).
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-800 bg-sky-50 border border-sky-200 px-2.5 py-1 rounded-lg font-mono tabular-nums whitespace-nowrap shrink-0">
              <Droplets className="w-3.5 h-3.5 text-sky-600" />
              Hoy: {formatLitersEs(todayCheckIn?.waterMl ?? 0)} · {todayHydration.label}
            </span>
          </div>

          {!hasHydrationData ? (
            <p className="text-sm text-slate-500 py-10 text-center">
              Registra tus vasos de agua en "Mi Rutina" para ver tu historial de hidratación.
            </p>
          ) : (
            <>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={readinessTrend}
                    margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 12 }} tickLine={false} />
                    <YAxis
                      domain={[0, Math.max(3, Math.ceil(waterGoalLiters + 0.5))]}
                      tick={{ fill: '#64748B', fontSize: 12 }}
                      tickLine={false}
                      axisLine={false}
                      unit=" L"
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(2, 132, 199, 0.06)' }}
                      formatter={(val) => [
                        `${Number(val ?? 0).toFixed(2).replace('.', ',')} L`,
                        'Hidratación',
                      ]}
                      contentStyle={{ borderRadius: '12px', borderColor: '#E2E8F0', fontSize: '12px' }}
                    />
                    <ReferenceLine
                      y={waterGoalLiters}
                      stroke="#0F766E"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                    />
                    <Bar
                      dataKey="waterLiters"
                      fill="#0284C7"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={32}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#0284C7]" aria-hidden="true" />
                  Ingesta diaria (L)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 border-t-2 border-dashed border-[#0F766E]" aria-hidden="true" />
                  Meta diaria ({formatLitersEs(waterGoalMl)})
                </span>
              </div>
            </>
          )}
        </section>

        {/* Chart 4: Pain Evolution (EVA 0-10) */}
        <section
          data-testid="chart-pain-eva"
          className="bg-white border border-slate-200 rounded-2xl p-6"
        >
          <h2 className="font-display text-base font-semibold text-[#18181B]">
            Evolución de tu dolor (EVA 0–10)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Mientras más baja la curva, mejor tolerancia a la carga y al movimiento.
          </p>

          {painTrend.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">
              Registra tu primer ejercicio en "Mi Rutina" para comenzar a graficar tu evolución.
            </p>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={painTrend} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="painGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0F766E" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#0F766E" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 12 }} tickLine={false} />
                  <YAxis domain={[0, 10]} tick={{ fill: '#64748B', fontSize: 12 }} tickLine={false} axisLine={false} />
                  <Tooltip
                    formatter={(val) => [`${val ?? 0}/10`, 'Dolor EVA']}
                    contentStyle={{ borderRadius: '12px', borderColor: '#E2E8F0', fontSize: '12px' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="painEva"
                    stroke="#0F766E"
                    strokeWidth={2.5}
                    fill="url(#painGrad)"
                    dot={{ r: 3.5, fill: '#0F766E' }}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Evaluación de Saltos y Potencia (Batería completa 16 protocolos + Video MP4) */}
      <section
        data-testid="patient-jump-progress"
        className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#18181B]">
              Evaluación de Saltos y Potencia
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Toca cualquier salto para revisar su altura, tiempo de vuelo, historial y ver tu video MP4.
            </p>
          </div>
          {latestJump && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-teal-50 border border-teal-200 text-xs font-medium text-[#0F766E] font-mono tabular-nums whitespace-nowrap shrink-0">
              <Calendar className="w-3.5 h-3.5" />
              Último control: {formatShortDateEs(latestJump.date)}
            </span>
          )}
        </div>

        {!latestJump ? (
          <p className="text-sm text-slate-500 py-8 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
            Tu kinesiólogo aún no ha subido mediciones de salto (Bipodales o Unipodales) a tu ficha.
          </p>
        ) : (
          <div className="space-y-5">
            {/* Bipodal / Unipodal Segmented Switch */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="progress-jump-tab-bipodal"
                onClick={() => setJumpStanceTab('bipodal')}
                className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  jumpStanceTab === 'bipodal'
                    ? 'bg-[#0F766E] border-[#0F766E] text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                Saltos Bipodales ({jumpStanceCounts.bipodal})
              </button>
              <button
                type="button"
                data-testid="progress-jump-tab-unipodal"
                onClick={() => setJumpStanceTab('unipodal')}
                className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  jumpStanceTab === 'unipodal'
                    ? 'bg-[#0F766E] border-[#0F766E] text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                Saltos Unipodales · Izq / Der ({jumpStanceCounts.unipodal})
              </button>
            </div>

            {visibleJumpProtocols.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                Aún no tienes saltos {jumpStanceTab === 'bipodal' ? 'bipodales' : 'unipodales'} registrados en tu ficha.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {visibleJumpProtocols.map((def) => {
                  const bundle = latestByProtocol.get(def.id)!;
                  const pData = bundle.latest.data;
                  const prevData = bundle.previous?.data;
                  const hasVideo = Boolean(pData.videoId || pData.videoUrl);

                  const bi = summarizeJumpSeries(pData.bipodal, def.isRepeated3);
                  const prevBi = summarizeJumpSeries(prevData?.bipodal, def.isRepeated3);
                  const l = summarizeJumpSeries(pData.left, def.isRepeated3);
                  const r = summarizeJumpSeries(pData.right, def.isRepeated3);
                  const sym =
                    def.stance === 'unipodal'
                      ? calculateUnilateralJumpSymmetry(
                          l?.primaryCm ?? undefined,
                          r?.primaryCm ?? undefined,
                        )
                      : null;

                  const cmjHipSameRec =
                    def.id === 'cmj_free'
                      ? getResolvedJumpProtocols(bundle.latest.record).cmj_hip?.bipodal?.jump1Cm
                      : undefined;
                  const abk =
                    def.id === 'cmj_free'
                      ? calculateAbalakovContribution(cmjHipSameRec, bi?.primaryCm ?? undefined)
                      : null;

                  const iconWrapClass =
                    def.accent === 'sky'
                      ? 'bg-sky-50 border-sky-200 text-sky-700'
                      : def.accent === 'violet' || def.accent === 'indigo'
                        ? 'bg-violet-50 border-violet-200 text-violet-700'
                        : def.accent === 'amber'
                          ? 'bg-amber-50 border-amber-200 text-[#B45309]'
                          : def.accent === 'emerald'
                            ? 'bg-emerald-50 border-emerald-200 text-[#15803D]'
                            : 'bg-teal-50 border-teal-200 text-[#0F766E]';

                  return (
                    <button
                      key={def.id}
                      type="button"
                      data-testid={`open-jump-detail-${def.id}`}
                      onClick={() => setSelectedJumpProtocolId(def.id)}
                      className="group text-left rounded-xl border border-slate-200/90 bg-slate-50/55 hover:bg-white hover:border-[#0F766E]/55 p-4 flex flex-col justify-between gap-3 transition-all cursor-pointer"
                    >
                      {/* Top Header */}
                      <div className="space-y-2 w-full">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span
                              className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${iconWrapClass}`}
                            >
                              {def.isDrop ? (
                                <ArrowDownToLine className="w-4 h-4" />
                              ) : def.isRepeated3 ? (
                                <Repeat className="w-4 h-4" />
                              ) : def.stance === 'unipodal' ? (
                                <Scale className="w-4 h-4" />
                              ) : def.arms === 'free' ? (
                                <ArrowUpRight className="w-4 h-4" />
                              ) : (
                                <Zap className="w-4 h-4" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold text-[#18181B] leading-snug">
                                {def.title}
                              </h3>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                <span className="text-[10px] font-medium text-slate-600 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                                  {def.modalityLabel}
                                </span>
                                {typeof pData.dropHeightCm === 'number' && (
                                  <span className="text-[10px] font-mono tabular-nums font-semibold text-[#92400E] bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                                    Caída {pData.dropHeightCm} cm
                                  </span>
                                )}
                                {hasVideo && (
                                  <span
                                    data-testid={`jump-card-video-badge-${def.id}`}
                                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#0F766E] bg-teal-50 border border-teal-200 px-1.5 py-0.5 rounded"
                                  >
                                    <Film className="w-2.5 h-2.5" />
                                    Video MP4
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <span className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200/90 text-[11px] font-semibold text-[#0F766E] group-hover:bg-[#0F766E] group-hover:text-white group-hover:border-[#0F766E] transition-colors shrink-0">
                            Abrir
                            <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                          </span>
                        </div>
                      </div>

                      {/* Metrics Body */}
                      {def.stance === 'bipodal' && !def.isRepeated3 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-200/70 w-full">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <p className="font-mono tabular-nums text-2xl font-bold text-[#18181B]">
                              {formatCmValue(bi?.primaryCm)}
                            </p>
                            {bi?.primaryFlightMs !== null && bi?.primaryFlightMs !== undefined && (
                              <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums font-medium text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
                                <Timer className="w-3 h-3 text-[#0F766E]" />
                                {formatMsValue(bi.primaryFlightMs)}
                              </span>
                            )}
                          </div>
                          {abk ? (
                            <span
                              className={`text-xs font-semibold px-2 py-0.5 rounded-md border font-mono tabular-nums ${jumpToneBadgeClasses(abk.tone)}`}
                            >
                              {abk.percent >= 0 ? '+' : ''}
                              {abk.percent.toFixed(1).replace('.', ',')}% brazos
                            </span>
                          ) : bi?.rsi !== null && bi?.rsi !== undefined ? (
                            <span className="text-xs font-mono tabular-nums font-semibold text-[#92400E] bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                              RSI {bi.rsi.toFixed(2).replace('.', ',')}
                            </span>
                          ) : formatCmDelta(bi?.primaryCm ?? undefined, prevBi?.primaryCm ?? undefined) ? (
                            <span className="text-xs font-mono tabular-nums font-semibold text-[#0F766E] bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-md">
                              {formatCmDelta(bi?.primaryCm ?? undefined, prevBi?.primaryCm ?? undefined)}
                            </span>
                          ) : null}
                        </div>
                      )}

                      {def.stance === 'bipodal' && def.isRepeated3 && bi && (
                        <div className="space-y-2 pt-2.5 border-t border-slate-200/70 w-full">
                          <div className="grid grid-cols-3 gap-2">
                            {([1, 2, 3] as const).map((idx) => {
                              const jumpObj = bi.jumps.find((j) => j.index === idx);
                              const bestHeight = bi.bestCm ?? 0;
                              const pct =
                                jumpObj?.cm && bestHeight > 0
                                  ? Math.round((jumpObj.cm / bestHeight) * 100)
                                  : 0;
                              return (
                                <div
                                  key={idx}
                                  className="rounded-lg bg-white border border-slate-200/80 px-2 py-1.5 text-center"
                                >
                                  <p className="text-[10px] font-medium text-slate-500">Salto {idx}</p>
                                  <p className="font-mono tabular-nums text-xs font-bold text-[#18181B]">
                                    {formatCmValue(jumpObj?.cm)}
                                  </p>
                                  {jumpObj?.flightMs !== undefined && (
                                    <p className="font-mono tabular-nums text-[10px] text-slate-500">
                                      {formatMsValue(jumpObj.flightMs)}
                                    </p>
                                  )}
                                  <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden mt-1">
                                    <div
                                      className="h-full bg-violet-600 rounded-full"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-700 bg-white border border-slate-200/80 rounded-lg px-2.5 py-1">
                            {bi.avgCm !== null && (
                              <span>
                                Prom: <strong className="text-[#18181B]">{formatCmValue(bi.avgCm)}</strong>
                              </span>
                            )}
                            {bi.avgFlightMs !== null && (
                              <span>
                                Vuelo: <strong className="text-[#18181B]">{formatMsValue(bi.avgFlightMs)}</strong>
                              </span>
                            )}
                            {bi.rsi !== null && (
                              <span>
                                RSI: <strong className="text-violet-700">{bi.rsi.toFixed(2).replace('.', ',')}</strong>
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {def.stance === 'unipodal' && (
                        <div className="space-y-2 pt-2.5 border-t border-slate-200/70 w-full">
                          {(() => {
                            const lVal = l?.primaryCm ?? undefined;
                            const rVal = r?.primaryCm ?? undefined;
                            const maxSide = Math.max(lVal ?? 0, rVal ?? 0, 1);
                            return (
                              <div className="grid grid-cols-2 gap-2.5">
                                <div className="rounded-lg bg-white border border-slate-200/80 p-2">
                                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                                    <span>Izquierda</span>
                                    <span className="font-mono tabular-nums font-bold text-xs text-[#18181B]">
                                      {formatCmValue(lVal)}
                                    </span>
                                  </div>
                                  {l?.primaryFlightMs !== null && l?.primaryFlightMs !== undefined && (
                                    <p className="text-[10px] font-mono tabular-nums text-slate-500 mt-0.5 flex items-center gap-1">
                                      <Timer className="w-2.5 h-2.5 text-[#0F766E]" />
                                      {formatMsValue(l.primaryFlightMs)}
                                      {def.isRepeated3 ? ' prom.' : ''}
                                    </p>
                                  )}
                                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1.5">
                                    <div
                                      className="h-full bg-[#0F766E] rounded-full"
                                      style={{
                                        width: `${lVal ? Math.round((lVal / maxSide) * 100) : 0}%`,
                                      }}
                                    />
                                  </div>
                                </div>
                                <div className="rounded-lg bg-white border border-slate-200/80 p-2">
                                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                                    <span>Derecha</span>
                                    <span className="font-mono tabular-nums font-bold text-xs text-[#18181B]">
                                      {formatCmValue(rVal)}
                                    </span>
                                  </div>
                                  {r?.primaryFlightMs !== null && r?.primaryFlightMs !== undefined && (
                                    <p className="text-[10px] font-mono tabular-nums text-slate-500 mt-0.5 flex items-center gap-1">
                                      <Timer className="w-2.5 h-2.5 text-[#D97706]" />
                                      {formatMsValue(r.primaryFlightMs)}
                                      {def.isRepeated3 ? ' prom.' : ''}
                                    </p>
                                  )}
                                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1.5">
                                    <div
                                      className="h-full bg-[#D97706] rounded-full"
                                      style={{
                                        width: `${rVal ? Math.round((rVal / maxSide) * 100) : 0}%`,
                                      }}
                                    />
                                  </div>
                                </div>
                              </div>
                            );
                          })()}

                          {sym && (
                            <div
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium flex flex-wrap items-center justify-between gap-1.5 ${jumpToneBadgeClasses(sym.tone)}`}
                            >
                              <span>{sym.label}</span>
                              <span className="font-mono tabular-nums font-bold">
                                Asim. {sym.asymmetryPct.toFixed(1).replace('.', ',')}% · LSI{' '}
                                {sym.lsiPct.toFixed(1).replace('.', ',')}%
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* 4-section Biomechanical Performance Profile (Direct, Force/Power, Neuromuscular Indices, Reactive) */}
            <JumpBiomechanicsPanel
              record={latestJump}
              weightKg={effectiveWeightKg}
              audience="patient"
            />

            {latestJump.notes && (
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-4 py-3 leading-relaxed">
                <span className="font-semibold text-[#18181B]">Observación kinésica: </span>
                {latestJump.notes}
              </p>
            )}

            {/* Evolution Chart (shown when >= 2 evaluations exist) */}
            {jumpTrend.length >= 2 && (
              <div
                data-testid="jump-evolution-chart"
                className="pt-4 border-t border-slate-100 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-[#18181B]">
                    Evolución de altura de salto (cm)
                  </h3>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                    {hasSjTrend && (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#15803D]" />
                        Squat Jump (SJ)
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#0F766E]" />
                      CMJ cadera
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7]" />
                      Abalakov (ABK)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#7C3AED]" />
                      Prom. 3 saltos
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#D97706]" />
                      Drop Jump
                    </span>
                  </div>
                </div>

                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={jumpTrend}
                      margin={{ top: 8, right: 16, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 12 }} tickLine={false} />
                      <YAxis
                        tick={{ fill: '#64748B', fontSize: 12 }}
                        tickLine={false}
                        axisLine={false}
                        unit=" cm"
                      />
                      <Tooltip
                        formatter={(val, name) => {
                          const labelMap: Record<string, string> = {
                            sjHipCm: 'Squat Jump (SJ)',
                            cmjStandardCm: 'CMJ cadera',
                            abalakovCm: 'Abalakov (ABK)',
                            rjAvgCm: 'Prom. 3 saltos',
                            djHipCm: 'Drop Jump cadera',
                          };
                          return [
                            `${Number(val ?? 0).toFixed(1).replace('.', ',')} cm`,
                            labelMap[String(name)] ?? String(name),
                          ];
                        }}
                        contentStyle={{ borderRadius: '12px', borderColor: '#E2E8F0', fontSize: '12px' }}
                      />
                      {hasSjTrend && (
                        <Line
                          type="monotone"
                          dataKey="sjHipCm"
                          stroke="#15803D"
                          strokeWidth={2.2}
                          dot={{ r: 3.5, fill: '#15803D' }}
                          connectNulls
                          isAnimationActive={false}
                        />
                      )}
                      <Line
                        type="monotone"
                        dataKey="cmjStandardCm"
                        stroke="#0F766E"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: '#0F766E' }}
                        connectNulls
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="abalakovCm"
                        stroke="#0284C7"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: '#0284C7' }}
                        connectNulls
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="rjAvgCm"
                        stroke="#7C3AED"
                        strokeWidth={2.2}
                        strokeDasharray="4 3"
                        dot={{ r: 3.5, fill: '#7C3AED' }}
                        connectNulls
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="djHipCm"
                        stroke="#D97706"
                        strokeWidth={2.2}
                        dot={{ r: 3.5, fill: '#D97706' }}
                        connectNulls
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Resumen de tus sesiones kinésicas */}
      <section
        data-testid="patient-sessions-summary"
        className="relative overflow-hidden bg-white border border-slate-200 rounded-2xl p-6"
      >
        <BrandWatermark
          variant="monochrome"
          className="w-32 h-32 opacity-[0.04] absolute -right-4 -bottom-5"
        />
        <div className="relative z-10 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#18181B]">
                Resumen de tus sesiones kinésicas
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Avance de tu plan, tiempo trabajado, carga interna y detalle clínico de cada atención.
              </p>
            </div>
            {sessionMetrics.nextAppointment && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-teal-50 border border-teal-200 text-xs font-medium text-[#0F766E] font-mono tabular-nums">
                <Calendar className="w-3.5 h-3.5" />
                Próxima: {formatShortDateEs(sessionMetrics.nextAppointment.date)} ·{' '}
                {sessionMetrics.nextAppointment.time}
              </span>
            )}
          </div>

          {/* 3-Metric Clinical Session Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-5 border-b border-slate-100">
            <div className="rounded-xl bg-slate-50/80 border border-slate-200/80 p-4">
              <p className="text-xs text-slate-500">Sesiones realizadas</p>
              <p className="font-mono tabular-nums text-xl font-bold text-[#0F766E] mt-1">
                {sessionMetrics.completedSessions}{' '}
                <span className="text-sm font-normal text-slate-400">
                  de {sessionMetrics.planTotalSessions}
                </span>
              </p>
              <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden mt-2" aria-hidden="true">
                <div
                  className="h-full bg-[#0F766E] rounded-full transition-all"
                  style={{ width: `${sessionProgressPercent}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5 font-mono tabular-nums">
                {sessionMetrics.pendingSessions === 0
                  ? 'Plan de sesiones completado'
                  : `Pendientes: ${sessionMetrics.pendingSessions} sesiones`}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50/80 border border-slate-200/80 p-4">
              <p className="text-xs text-slate-500">Tiempo promedio de trabajo</p>
              <p className="font-mono tabular-nums text-xl font-bold text-[#18181B] mt-1">
                {avgWorkMinutes !== null ? `${avgWorkMinutes} min` : '—'}
              </p>
              <p className="text-[11px] text-slate-500 mt-1.5 font-mono tabular-nums">
                {sortedSessions[0]?.workDurationMinutes
                  ? `Última sesión: ${sortedSessions[0].workDurationMinutes} min`
                  : 'Registrado por tu kinesiólogo'}
              </p>
            </div>

            <div className="rounded-xl bg-amber-50/70 border border-amber-200/90 p-4">
              <p className="text-xs font-medium text-[#92400E]">Última carga interna</p>
              {latestInternalLoad ? (
                <>
                  <p className="font-mono tabular-nums text-xl font-bold text-[#18181B] mt-1">
                    {latestInternalLoad.loadAu}{' '}
                    <span className="text-xs font-semibold text-[#92400E]">UA</span>
                  </p>
                  <p className="text-[11px] text-slate-600 mt-1.5 font-mono tabular-nums">
                    RPE {latestInternalLoad.rpe}/10 × {latestInternalLoad.workDurationMinutes} min ·{' '}
                    {latestInternalLoad.zone.label}
                  </p>
                </>
              ) : (
                <>
                  <p className="font-mono tabular-nums text-xl font-bold text-slate-400 mt-1">—</p>
                  <p className="text-[11px] text-slate-500 mt-1.5">
                    Pendiente de RPE y tiempo de trabajo
                  </p>
                </>
              )}
            </div>
          </div>

          {/* Compact Session Number List (Opens full session card in modal) */}
          {sortedSessions.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              Aún no hay sesiones kinésicas registradas en tu historial.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {visibleSessions.map((evo) => (
                  <button
                    key={evo.id}
                    type="button"
                    data-testid={`open-session-card-${evo.id}`}
                    onClick={() => setSelectedSessionId(evo.id)}
                    className="group w-full rounded-xl border border-slate-200/90 bg-slate-50/55 hover:bg-white hover:border-[#0F766E]/45 px-4 py-3.5 flex items-center justify-between gap-3 text-left transition-all cursor-pointer"
                  >
                    <span className="font-display text-sm sm:text-base font-bold text-[#18181B] tabular-nums">
                      Sesión #{evo.sessionNumber}
                    </span>

                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200/90 text-xs font-semibold text-[#0F766E] group-hover:bg-[#0F766E] group-hover:text-white group-hover:border-[#0F766E] transition-colors shrink-0">
                      Abrir
                      <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </button>
                ))}
              </div>

              {sortedSessions.length > 4 && (
                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={() => setShowAllSessions((v) => !v)}
                    className="text-xs font-semibold text-[#0F766E] hover:text-[#115E59] hover:underline underline-offset-2 cursor-pointer"
                  >
                    {showAllSessions
                      ? 'Mostrar menos sesiones'
                      : `Ver todas las sesiones (${sortedSessions.length})`}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Session Detail Modal (Full clinical card for selected session) */}
      {(() => {
        const selectedSession = selectedSessionId
          ? sortedSessions.find((s) => s.id === selectedSessionId) ?? null
          : null;
        if (!selectedSession) return null;

        const sev = describeEvaSeverity(selectedSession.painEva);
        const modText = modalityLabel(selectedSession.modality);
        const sessionRpe = getEffectiveRpeForDate(dailyCheckIns, logs, selectedSession.date);
        const sessionLoadAu = calculateInternalLoadAu(
          sessionRpe,
          selectedSession.workDurationMinutes,
        );
        const sessionLoadZone =
          sessionLoadAu !== null ? describeInternalLoadZone(sessionLoadAu) : null;
        const therapies = selectedSession.therapiesUsed ?? [];
        const performedExercises = selectedSession.exercisesPerformed ?? [];

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="session-detail-modal-title"
            data-testid="session-detail-modal"
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setSelectedSessionId(null);
              }
            }}
          >
            <article className="bg-white w-full sm:max-w-xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4 shadow-xl">
              <div
                className="w-10 h-1 bg-slate-300 rounded-full mx-auto -mt-1 mb-1 sm:hidden"
                aria-hidden="true"
              />

              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-slate-100">
                <div className="min-w-0">
                  <h2
                    id="session-detail-modal-title"
                    className="font-display text-lg font-bold text-[#18181B] tabular-nums"
                  >
                    Sesión #{selectedSession.sessionNumber}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {formatFullDateEs(selectedSession.date)}
                    </span>
                    {modText && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-700">{modText}</span>
                      </>
                    )}
                    {typeof selectedSession.workDurationMinutes === 'number' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#0F766E]">
                          <Clock className="w-3.5 h-3.5" />
                          {selectedSession.workDurationMinutes} min
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="close-session-detail-modal"
                  onClick={() => setSelectedSessionId(null)}
                  aria-label="Cerrar detalle de sesión"
                  className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Clinical Card Body */}
              <div className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {sessionLoadAu !== null && sessionLoadZone && (
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono tabular-nums text-xs font-bold ${loadZoneBadgeClasses(sessionLoadZone.tone)}`}
                      >
                        <Flame className="w-3.5 h-3.5" />
                        {sessionLoadAu} UA · {sessionLoadZone.label}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-mono tabular-nums text-xs font-semibold ${sev.colorClass}`}
                    >
                      EVA {selectedSession.painEva}/10
                    </span>
                  </div>
                  {sessionRpe !== null && typeof selectedSession.workDurationMinutes === 'number' && (
                    <span className="font-mono tabular-nums text-[11px] text-slate-500">
                      RPE {sessionRpe}/10 × {selectedSession.workDurationMinutes} min
                    </span>
                  )}
                </div>

                {(selectedSession.treatmentPerformed || selectedSession.mobilityNotes) && (
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {selectedSession.treatmentPerformed || selectedSession.mobilityNotes}
                  </p>
                )}

                {(therapies.length > 0 || performedExercises.length > 0) && (
                  <div className="space-y-2 pt-1 text-xs text-slate-600">
                    {therapies.length > 0 && (
                      <p className="flex items-start gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#0F766E] shrink-0 mt-0.5" />
                        <span>
                          <span className="font-semibold text-slate-800">Terapia:</span>{' '}
                          {therapies.join(', ')}
                        </span>
                      </p>
                    )}
                    {performedExercises.length > 0 && (
                      <p className="flex items-start gap-1.5">
                        <Dumbbell className="w-3.5 h-3.5 text-[#0F766E] shrink-0 mt-0.5" />
                        <span>
                          <span className="font-semibold text-slate-800">
                            {performedExercises.length} ejercicio
                            {performedExercises.length === 1 ? '' : 's'}:
                          </span>{' '}
                          {performedExercises.map((ex) => ex.name).join(' · ')}
                        </span>
                      </p>
                    )}
                  </div>
                )}

                {selectedSession.nextPlan && (
                  <p className="text-xs text-slate-600 pt-2.5 border-t border-slate-200/80">
                    <span className="font-semibold text-[#18181B]">Próximo paso: </span>
                    {selectedSession.nextPlan}
                  </p>
                )}
              </div>

              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedSessionId(null)}
                  className="px-4 py-2 min-h-[40px] rounded-xl bg-[#18181B] text-white text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </article>
          </div>
        );
      })()}

      {/* Jump Protocol Detail + MP4 Video Player Modal */}
      {selectedJumpProtocolId && (
        <JumpDetailModal
          patientId={patient.id}
          protocolId={selectedJumpProtocolId}
          records={jumpRecords}
          weightKg={effectiveWeightKg}
          onClose={() => setSelectedJumpProtocolId(null)}
        />
      )}
    </div>
  );
}
