import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Clock,
  Droplets,
  Flame,
  Gauge,
  HeartPulse,
  Lock,
  Minus,
  Moon,
  Plus,
  Smile,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { useClinicalStore } from '../../context/ClinicalStoreContext';
import { BrandLogo } from '../BrandLogo';
import type { Patient, WellnessScores } from '../../types/clinical';
import {
  RPE_SCALE_OPTIONS,
  WELLNESS_DIMENSIONS,
  calculateInternalLoadAu,
  calculateWaterGoalMl,
  calculateWellnessTotal,
  describeHydrationStatus,
  describeInternalLoadZone,
  describeRpeLevel,
  describeWellnessStatus,
  formatClinicalSaveError,
  formatLitersEs,
  formatShortDateEs,
  getCheckInForDate,
  getSessionDurationForDate,
  resolveLatestSessionInternalLoad,
  validateDailyCheckInInput,
} from '../../utils/clinicalMath';

interface DailyReadinessPanelProps {
  patient: Patient;
  todayIso: string;
}

type ActiveTestModal = 'wellness' | 'rpe' | null;

const DEFAULT_WELLNESS_DRAFT: WellnessScores = {
  sleep: 4,
  fatigue: 4,
  soreness: 4,
  stress: 4,
  mood: 4,
};

const DIMENSION_ICONS: Record<keyof WellnessScores, typeof Moon> = {
  sleep: Moon,
  fatigue: Zap,
  soreness: Activity,
  stress: Wind,
  mood: Smile,
};

function wellnessToneClasses(tone: 'emerald' | 'amber' | 'rose'): {
  badge: string;
  text: string;
} {
  if (tone === 'emerald') {
    return {
      badge: 'bg-emerald-50 border-emerald-200 text-[#15803D]',
      text: 'text-[#15803D]',
    };
  }
  if (tone === 'amber') {
    return {
      badge: 'bg-amber-50 border-amber-200 text-[#92400E]',
      text: 'text-[#B45309]',
    };
  }
  return {
    badge: 'bg-rose-50 border-rose-200 text-[#B91C1C]',
    text: 'text-[#B91C1C]',
  };
}

function rpeToneClasses(tone: 'teal' | 'sky' | 'amber' | 'rose', selected: boolean): string {
  if (!selected) {
    return 'bg-white border-slate-200 text-[#18181B] hover:border-slate-300 hover:bg-slate-50';
  }
  if (tone === 'sky') return 'bg-sky-600 border-sky-600 text-white shadow-xs';
  if (tone === 'teal') return 'bg-[#0F766E] border-[#0F766E] text-white shadow-xs';
  if (tone === 'amber') return 'bg-amber-500 border-amber-500 text-white shadow-xs';
  return 'bg-rose-600 border-rose-600 text-white shadow-xs';
}

function rpeBadgeClasses(tone: 'teal' | 'sky' | 'amber' | 'rose'): string {
  if (tone === 'sky') return 'bg-sky-50 border-sky-200 text-sky-800';
  if (tone === 'teal') return 'bg-teal-50 border-teal-200 text-[#0F766E]';
  if (tone === 'amber') return 'bg-amber-50 border-amber-200 text-[#92400E]';
  return 'bg-rose-50 border-rose-200 text-[#B91C1C]';
}

export function DailyReadinessPanel({ patient, todayIso }: DailyReadinessPanelProps) {
  const { getDailyCheckIns, getEvolutions, getWorkoutLogs, upsertDailyCheckIn } = useClinicalStore();

  const checkIns = getDailyCheckIns(patient.id);
  const evolutions = getEvolutions(patient.id);
  const workoutLogs = getWorkoutLogs(patient.id);
  const todayCheckIn = useMemo(
    () => getCheckInForDate(checkIns, todayIso),
    [checkIns, todayIso],
  );
  const todayWorkMinutes = useMemo(
    () => getSessionDurationForDate(evolutions, todayIso),
    [evolutions, todayIso],
  );
  const latestInternalLoad = useMemo(
    () => resolveLatestSessionInternalLoad(checkIns, evolutions, workoutLogs, todayIso),
    [checkIns, evolutions, workoutLogs, todayIso],
  );
  const waterGoalMl = useMemo(
    () => todayCheckIn?.waterGoalMl ?? calculateWaterGoalMl(patient.weightKg),
    [todayCheckIn?.waterGoalMl, patient.weightKg],
  );
  const waterMl = todayCheckIn?.waterMl ?? 0;
  const hydration = useMemo(
    () => describeHydrationStatus(waterMl, waterGoalMl),
    [waterMl, waterGoalMl],
  );

  // Active modal state ('wellness' | 'rpe' | null)
  const [activeModal, setActiveModal] = useState<ActiveTestModal>(null);

  // Wellness draft state
  const [wellnessDraft, setWellnessDraft] = useState<WellnessScores>(
    todayCheckIn?.wellness ?? DEFAULT_WELLNESS_DRAFT,
  );
  const [wellnessSavedNotice, setWellnessSavedNotice] = useState<boolean>(false);

  // RPE draft state
  const [rpeDraft, setRpeDraft] = useState<number>(todayCheckIn?.rpe ?? 5);
  const [rpeSavedNotice, setRpeSavedNotice] = useState<boolean>(false);

  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setWellnessDraft(todayCheckIn?.wellness ?? DEFAULT_WELLNESS_DRAFT);
    setRpeDraft(todayCheckIn?.rpe ?? 5);
    setActiveModal(null);
    setWellnessSavedNotice(false);
    setRpeSavedNotice(false);
    setFormError(null);
  }, [patient.id, todayIso]);

  useEffect(() => {
    if (todayCheckIn?.wellness) {
      setWellnessDraft(todayCheckIn.wellness);
    }
  }, [todayCheckIn?.wellness]);

  useEffect(() => {
    if (typeof todayCheckIn?.rpe === 'number') {
      setRpeDraft(todayCheckIn.rpe);
    }
  }, [todayCheckIn?.rpe]);

  useEffect(() => {
    if (!activeModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveModal(null);
        setFormError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal]);

  const draftWellnessTotal = useMemo(
    () => calculateWellnessTotal(wellnessDraft),
    [wellnessDraft],
  );
  const draftWellnessStatus = useMemo(
    () => describeWellnessStatus(draftWellnessTotal),
    [draftWellnessTotal],
  );

  const savedWellnessTotal = todayCheckIn?.wellnessTotal;
  const savedWellnessStatus = useMemo(
    () =>
      typeof savedWellnessTotal === 'number'
        ? describeWellnessStatus(savedWellnessTotal)
        : null,
    [savedWellnessTotal],
  );

  const isWellnessAnsweredToday = typeof savedWellnessTotal === 'number';
  const isRpeAnsweredToday = typeof todayCheckIn?.rpe === 'number';

  const openWellnessModal = () => {
    if (isWellnessAnsweredToday) return;
    setWellnessDraft(DEFAULT_WELLNESS_DRAFT);
    setFormError(null);
    setActiveModal('wellness');
  };

  const openRpeModal = () => {
    if (isRpeAnsweredToday) return;
    setRpeDraft(5);
    setFormError(null);
    setActiveModal('rpe');
  };

  const draftRpeMeta = useMemo(() => describeRpeLevel(rpeDraft), [rpeDraft]);
  const savedRpeMeta = useMemo(
    () => (typeof todayCheckIn?.rpe === 'number' ? describeRpeLevel(todayCheckIn.rpe) : null),
    [todayCheckIn?.rpe],
  );
  const todayInternalLoadAu = useMemo(
    () => calculateInternalLoadAu(todayCheckIn?.rpe, todayWorkMinutes),
    [todayCheckIn?.rpe, todayWorkMinutes],
  );
  const todayInternalLoadZone = useMemo(
    () => (todayInternalLoadAu !== null ? describeInternalLoadZone(todayInternalLoadAu) : null),
    [todayInternalLoadAu],
  );
  const draftInternalLoadAu = useMemo(
    () => calculateInternalLoadAu(rpeDraft, todayWorkMinutes),
    [rpeDraft, todayWorkMinutes],
  );
  const draftInternalLoadZone = useMemo(
    () => (draftInternalLoadAu !== null ? describeInternalLoadZone(draftInternalLoadAu) : null),
    [draftInternalLoadAu],
  );

  const handleAdjustWater = async (deltaMl: number) => {
    const nextMl = Math.max(0, Math.min(10000, waterMl + deltaMl));
    if (nextMl === waterMl) return;
    setFormError(null);
    try {
      await upsertDailyCheckIn(patient.id, todayIso, {
        waterMl: nextMl,
        waterGoalMl,
      });
    } catch (error) {
      setFormError(
        formatClinicalSaveError(error, 'No se pudo actualizar tu hidratación. Intenta nuevamente.'),
      );
    }
  };

  const handleSaveWellness = async () => {
    if (isWellnessAnsweredToday) {
      setActiveModal(null);
      return;
    }
    const err = validateDailyCheckInInput({
      date: todayIso,
      wellness: wellnessDraft,
      waterMl,
      waterGoalMl,
    });
    if (err) {
      setFormError(err);
      return;
    }
    setFormError(null);
    try {
      await upsertDailyCheckIn(patient.id, todayIso, {
        wellness: wellnessDraft,
        waterGoalMl,
      });
      setActiveModal(null);
      setWellnessSavedNotice(true);
      window.setTimeout(() => setWellnessSavedNotice(false), 4500);
    } catch (error) {
      setFormError(
        formatClinicalSaveError(error, 'No se pudo guardar tu bienestar de hoy. Intenta nuevamente.'),
      );
    }
  };

  const handleSaveRpe = async () => {
    if (isRpeAnsweredToday) {
      setActiveModal(null);
      return;
    }
    const err = validateDailyCheckInInput({
      date: todayIso,
      rpe: rpeDraft,
      waterMl,
      waterGoalMl,
    });
    if (err) {
      setFormError(err);
      return;
    }
    setFormError(null);
    try {
      await upsertDailyCheckIn(patient.id, todayIso, {
        rpe: rpeDraft,
        waterGoalMl,
      });
      setActiveModal(null);
      setRpeSavedNotice(true);
      window.setTimeout(() => setRpeSavedNotice(false), 4500);
    } catch (error) {
      setFormError(
        formatClinicalSaveError(error, 'No se pudo guardar tu RPE de hoy. Intenta nuevamente.'),
      );
    }
  };

  const glassesCount = Math.round(waterMl / 250);
  const goalGlassesCount = Math.round(waterGoalMl / 250);

  return (
    <section
      data-testid="patient-daily-readiness"
      aria-label="Chequeo diario de bienestar, esfuerzo e hidratación"
      className="space-y-4"
    >
      {/* 1. Daily Hydration Bar (Instant sync with Hoy hero card) */}
      <div
        data-testid="routine-hydration-card"
        className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
              <Droplets className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-[#18181B] leading-tight">
                Hidratación de hoy
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Suma cada vaso o botella y revisa tu avance en tu resumen diario.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              data-testid="routine-hydration-status"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold ${
                hydration.tone === 'emerald'
                  ? 'bg-emerald-50 border-emerald-200 text-[#15803D]'
                  : hydration.tone === 'sky'
                    ? 'bg-sky-50 border-sky-200 text-sky-800'
                    : 'bg-amber-50 border-amber-200 text-[#92400E]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  hydration.tone === 'emerald'
                    ? 'bg-emerald-500'
                    : hydration.tone === 'sky'
                      ? 'bg-sky-500'
                      : 'bg-amber-500'
                }`}
                aria-hidden="true"
              />
              {hydration.label}
            </span>
            <span
              data-testid="routine-hydration-value"
              className="font-mono tabular-nums text-sm sm:text-base font-bold text-[#18181B]"
            >
              {formatLitersEs(waterMl)}{' '}
              <span className="text-xs font-normal text-slate-400">
                / {formatLitersEs(waterGoalMl)}
              </span>
            </span>
          </div>
        </div>

        {/* Visual Water Fill Bar */}
        <div className="space-y-1.5">
          <div
            className="w-full h-3 bg-slate-100 rounded-full overflow-hidden border border-slate-200/70"
            role="progressbar"
            aria-label="Progreso diario de hidratación"
            aria-valuenow={hydration.percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                hydration.tone === 'emerald'
                  ? 'bg-emerald-500'
                  : hydration.tone === 'sky'
                    ? 'bg-sky-500'
                    : 'bg-amber-400'
              }`}
              style={{ width: `${hydration.percent}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
            <span>
              {glassesCount} de {goalGlassesCount} vasos (250 ml)
            </span>
            <span className="font-semibold text-[#18181B]">{hydration.percent}% de tu meta</span>
          </div>
        </div>

        {/* Tactile 1-Tap Controls */}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            data-testid="water-add-250"
            onClick={() => void handleAdjustWater(250)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            +250 ml (1 vaso)
          </button>
          <button
            type="button"
            data-testid="water-add-500"
            onClick={() => void handleAdjustWater(500)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl bg-sky-50 border border-sky-200 text-sky-800 text-xs font-semibold hover:bg-sky-100 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            +500 ml (Botella)
          </button>
          <button
            type="button"
            data-testid="water-sub-250"
            disabled={waterMl <= 0}
            onClick={() => void handleAdjustWater(-250)}
            aria-label="Restar 250 ml de agua"
            className="inline-flex items-center justify-center gap-1 px-3 py-2 min-h-[42px] rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
            -250 ml
          </button>
        </div>
      </div>

      {/* 2. Compact Daily Tests Launch Cards (Open Modal on Click) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Card A: Test Wellness */}
        <div
          data-testid="routine-wellness-card"
          className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 text-[#0F766E] flex items-center justify-center shrink-0">
                  <HeartPulse className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-sm sm:text-base font-bold text-[#18181B] leading-tight">
                    Test Wellness
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Sueño, energía, estado muscular, calma y ánimo.
                  </p>
                </div>
              </div>

              {isWellnessAnsweredToday && savedWellnessStatus ? (
                <span
                  data-testid="routine-wellness-score"
                  className={`px-2.5 py-1 rounded-lg border font-mono tabular-nums text-xs font-bold shrink-0 ${wellnessToneClasses(savedWellnessStatus.tone).badge}`}
                >
                  {savedWellnessTotal}/25 · {savedWellnessStatus.label}
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 shrink-0">
                  Pendiente hoy
                </span>
              )}
            </div>

            {wellnessSavedNotice && (
              <p
                role="status"
                className="text-xs font-medium text-[#15803D] bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2"
              >
                Test Wellness guardado ({savedWellnessTotal}/25). Bloqueado por hoy; se renueva mañana.
              </p>
            )}

            {todayCheckIn?.wellness && (
              <div className="grid grid-cols-5 gap-1.5">
                {WELLNESS_DIMENSIONS.map((dim) => {
                  const val = todayCheckIn.wellness?.[dim.key] ?? 0;
                  return (
                    <div
                      key={dim.key}
                      className="rounded-xl bg-slate-50 border border-slate-200/80 px-1.5 py-1.5 text-center"
                    >
                      <p className="text-[10px] font-medium text-slate-500 truncate">
                        {dim.shortLabel}
                      </p>
                      <p className="font-mono tabular-nums text-xs font-bold text-[#18181B] mt-0.5">
                        {val}/5
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
            <p className="text-[11px] text-slate-500">
              {isWellnessAnsweredToday
                ? 'Respondido hoy · Se renueva mañana'
                : '5 preguntas rápidas (20 seg)'}
            </p>
            <button
              type="button"
              data-testid="open-wellness-test-btn"
              disabled={isWellnessAnsweredToday}
              aria-disabled={isWellnessAnsweredToday}
              onClick={openWellnessModal}
              className={`inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[42px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isWellnessAnsweredToday
                  ? 'bg-slate-100 border border-slate-200 text-slate-500 cursor-not-allowed'
                  : 'bg-[#0F766E] text-white hover:bg-[#115E59] cursor-pointer'
              }`}
            >
              {isWellnessAnsweredToday ? (
                <>
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  Respondido hoy
                </>
              ) : (
                <>
                  <BrandLogo variant="dark" size="btn" showWordmark={false} />
                  Responder test
                </>
              )}
            </button>
          </div>
        </div>

        {/* Card B: Test de Percepción de Esfuerzo (RPE) */}
        <div
          data-testid="routine-rpe-card"
          className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-[#B45309] flex items-center justify-center shrink-0">
                  <Gauge className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-sm sm:text-base font-bold text-[#18181B] leading-tight">
                    Percepción de Esfuerzo (RPE)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    ¿Qué tan exigente sentiste tu rutina o sesión de hoy?
                  </p>
                </div>
              </div>

              {isRpeAnsweredToday && savedRpeMeta ? (
                <span
                  data-testid="routine-rpe-score"
                  className={`px-2.5 py-1 rounded-lg border font-mono tabular-nums text-xs font-bold shrink-0 ${rpeBadgeClasses(savedRpeMeta.tone)}`}
                >
                  {todayCheckIn?.rpe}/10 · {savedRpeMeta.label}
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 shrink-0">
                  Pendiente hoy
                </span>
              )}
            </div>

            {rpeSavedNotice && (
              <p
                role="status"
                className="text-xs font-medium text-[#15803D] bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2"
              >
                Esfuerzo RPE guardado ({todayCheckIn?.rpe}/10). Bloqueado por hoy; se renueva mañana.
              </p>
            )}

            {isRpeAnsweredToday && savedRpeMeta && (
              <div className="space-y-1.5">
                <div className="grid grid-cols-10 gap-1" aria-hidden="true">
                  {RPE_SCALE_OPTIONS.map((opt) => {
                    const filled = opt.value <= (todayCheckIn?.rpe ?? 0);
                    const barColor =
                      opt.tone === 'sky'
                        ? 'bg-sky-500'
                        : opt.tone === 'teal'
                          ? 'bg-[#0F766E]'
                          : opt.tone === 'amber'
                            ? 'bg-amber-500'
                            : 'bg-rose-500';
                    return (
                      <div
                        key={opt.value}
                        className={`h-2 rounded-xs ${filled ? barColor : 'bg-slate-100'}`}
                      />
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-500">
                  Zona <span className="font-semibold text-[#18181B]">{savedRpeMeta.zone}</span> ·{' '}
                  {savedRpeMeta.label}
                </p>
              </div>
            )}

            {/* Highlighted Session Internal Load Callout (RPE × work duration) */}
            <div
              data-testid="routine-rpe-internal-load"
              className="rounded-xl bg-amber-50/80 border border-amber-200/90 px-3.5 py-3 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-[#92400E]">
                  <Flame className="w-3.5 h-3.5 text-[#D97706]" />
                  Carga interna de la sesión
                </span>
                {todayInternalLoadZone ? (
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[10.5px] font-semibold ${rpeBadgeClasses(todayInternalLoadZone.tone)}`}
                  >
                    {todayInternalLoadZone.label}
                  </span>
                ) : latestInternalLoad ? (
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[10.5px] font-semibold ${rpeBadgeClasses(latestInternalLoad.zone.tone)}`}
                  >
                    {latestInternalLoad.zone.label}
                  </span>
                ) : null}
              </div>

              {todayInternalLoadAu !== null && todayWorkMinutes !== null ? (
                <div className="flex flex-wrap items-baseline justify-between gap-2 pt-0.5">
                  <p className="font-mono tabular-nums text-xl font-bold text-[#18181B]">
                    {todayInternalLoadAu}{' '}
                    <span className="text-xs font-semibold text-[#92400E]">UA</span>
                  </p>
                  <p className="font-mono tabular-nums text-[11px] text-slate-700">
                    Hoy · RPE {todayCheckIn?.rpe}/10 × {todayWorkMinutes} min
                  </p>
                </div>
              ) : todayWorkMinutes !== null ? (
                <p className="text-xs text-slate-700 leading-snug">
                  Sesión de hoy registrada (<span className="font-mono font-semibold">{todayWorkMinutes} min</span>).
                  Responde tu RPE para calcular tu carga interna automáticamente.
                </p>
              ) : latestInternalLoad ? (
                <div className="flex flex-wrap items-baseline justify-between gap-2 pt-0.5">
                  <p className="font-mono tabular-nums text-lg font-bold text-[#18181B]">
                    {latestInternalLoad.loadAu}{' '}
                    <span className="text-xs font-semibold text-[#92400E]">UA</span>
                  </p>
                  <p className="font-mono tabular-nums text-[11px] text-slate-600">
                    {formatShortDateEs(latestInternalLoad.date)} · RPE {latestInternalLoad.rpe}/10 ×{' '}
                    {latestInternalLoad.workDurationMinutes} min
                  </p>
                </div>
              ) : (
                <p className="text-[11px] text-slate-600 leading-snug">
                  Se calcula automáticamente (<span className="font-mono">RPE × tiempo</span>) cuando tu kinesiólogo complete la sesión de hoy.
                </p>
              )}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
            <p className="text-[11px] text-slate-500">
              {isRpeAnsweredToday
                ? 'Respondido hoy · Se renueva mañana'
                : 'Escala visual Borg 1–10'}
            </p>
            <button
              type="button"
              data-testid="open-rpe-test-btn"
              disabled={isRpeAnsweredToday}
              aria-disabled={isRpeAnsweredToday}
              onClick={openRpeModal}
              className={`inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[42px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isRpeAnsweredToday
                  ? 'bg-slate-100 border border-slate-200 text-slate-500 cursor-not-allowed'
                  : 'bg-[#0F766E] text-white hover:bg-[#115E59] cursor-pointer'
              }`}
            >
              {isRpeAnsweredToday ? (
                <>
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  Respondido hoy
                </>
              ) : (
                <>
                  <BrandLogo variant="dark" size="btn" showWordmark={false} />
                  Responder test
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Modal 1: Test Wellness Interactive Questions */}
      {activeModal === 'wellness' && !isWellnessAnsweredToday && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="wellness-modal-title"
          data-testid="wellness-test-modal"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setActiveModal(null);
              setFormError(null);
            }
          }}
        >
          <div className="bg-white w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-slate-200 p-5 sm:p-6">
            <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4 sm:hidden" aria-hidden="true" />

            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 text-[#0F766E] flex items-center justify-center shrink-0">
                  <HeartPulse className="w-4 h-4" />
                </span>
                <div>
                  <h2 id="wellness-modal-title" className="font-display text-lg font-bold text-[#18181B]">
                    Test Wellness
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Elige del 1 al 5 cómo siente tu cuerpo hoy.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  setFormError(null);
                }}
                aria-label="Cerrar Test Wellness"
                className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-[#B91C1C]"
              >
                {formError}
              </div>
            )}

            <div className="mt-5 space-y-4">
              {WELLNESS_DIMENSIONS.map((dim) => {
                const Icon = DIMENSION_ICONS[dim.key];
                const currentValue = wellnessDraft[dim.key];
                const currentLevelText = dim.levels[currentValue - 1];

                return (
                  <div key={dim.key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18181B]">
                        <Icon className="w-3.5 h-3.5 text-[#0F766E]" />
                        {dim.label}
                      </span>
                      <span className="text-xs font-medium text-[#0F766E]">
                        {currentLevelText}{' '}
                        <span className="font-mono tabular-nums text-slate-400">
                          ({currentValue}/5)
                        </span>
                      </span>
                    </div>

                    <div
                      role="radiogroup"
                      aria-label={dim.label}
                      className="grid grid-cols-5 gap-1.5"
                    >
                      {([1, 2, 3, 4, 5] as const).map((score) => {
                        const selected = currentValue === score;
                        return (
                          <button
                            key={score}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            data-testid={`wellness-${dim.key}-${score}`}
                            onClick={() =>
                              setWellnessDraft((prev) => ({
                                ...prev,
                                [dim.key]: score,
                              }))
                            }
                            className={`min-h-[46px] rounded-xl border font-mono tabular-nums text-sm font-bold transition-all cursor-pointer flex flex-col items-center justify-center px-1 ${
                              selected
                                ? 'bg-[#0F766E] border-[#0F766E] text-white shadow-xs'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-teal-300 hover:bg-teal-50/40'
                            }`}
                          >
                            <span>{score}</span>
                            <span
                              className={`text-[9px] font-sans font-medium leading-tight truncate max-w-full ${
                                selected ? 'text-teal-100' : 'text-slate-400'
                              }`}
                            >
                              {score === 1
                                ? 'Bajo'
                                : score === 3
                                  ? 'Medio'
                                  : score === 5
                                    ? 'Óptimo'
                                    : '·'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                Una vez guardado, este test no podrá editarse hoy y se renovará mañana.
              </p>

              {/* Live Wellness Result + Save CTA */}
              <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">Puntaje total</p>
                  <p
                    className={`font-mono tabular-nums text-base font-bold ${wellnessToneClasses(draftWellnessStatus.tone).text}`}
                  >
                    {draftWellnessTotal}/25 · {draftWellnessStatus.label}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{draftWellnessStatus.detail}</p>
                </div>

                <div className="flex items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal(null);
                      setFormError(null);
                    }}
                    className="px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    data-testid="save-wellness-btn"
                    onClick={() => void handleSaveWellness()}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#0F766E] text-white hover:bg-[#115E59] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <BrandLogo variant="dark" size="btn" showWordmark={false} />
                    Guardar Test
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Test de Percepción de Esfuerzo (RPE) Interactive Scale */}
      {activeModal === 'rpe' && !isRpeAnsweredToday && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rpe-modal-title"
          data-testid="rpe-test-modal"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setActiveModal(null);
              setFormError(null);
            }
          }}
        >
          <div className="bg-white w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-slate-200 p-5 sm:p-6">
            <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4 sm:hidden" aria-hidden="true" />

            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-[#B45309] flex items-center justify-center shrink-0">
                  <Gauge className="w-4 h-4" />
                </span>
                <div>
                  <h2 id="rpe-modal-title" className="font-display text-lg font-bold text-[#18181B]">
                    Percepción de Esfuerzo (RPE)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Selecciona del 1 al 10 qué tan intensa sentiste tu rutina o sesión hoy.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  setFormError(null);
                }}
                aria-label="Cerrar Test RPE"
                className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-[#B91C1C]"
              >
                {formError}
              </div>
            )}

            <div className="mt-5 space-y-4">
              <div
                role="radiogroup"
                aria-label="Escala de percepción de esfuerzo RPE 1 a 10"
                className="grid grid-cols-5 gap-2"
              >
                {RPE_SCALE_OPTIONS.map((opt) => {
                  const selected = rpeDraft === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      data-testid={`rpe-opt-${opt.value}`}
                      onClick={() => setRpeDraft(opt.value)}
                      className={`min-h-[58px] rounded-xl border px-1.5 py-2 flex flex-col items-center justify-center text-center transition-all cursor-pointer ${rpeToneClasses(opt.tone, selected)}`}
                    >
                      <span className="font-mono tabular-nums text-base font-bold leading-none">
                        {opt.value}
                      </span>
                      <span
                        className={`text-[9.5px] font-medium leading-tight mt-1 truncate max-w-full ${
                          selected ? 'text-white/90' : 'text-slate-500'
                        }`}
                      >
                        {opt.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-4 py-3 flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[#18181B]">
                    RPE {draftRpeMeta.value}/10 · {draftRpeMeta.label}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Zona de carga: {draftRpeMeta.zone}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold ${rpeBadgeClasses(draftRpeMeta.tone)}`}
                >
                  {draftRpeMeta.zone}
                </span>
              </div>

              {/* Live Session Internal Load Preview inside RPE Test Modal */}
              <div
                data-testid="rpe-modal-internal-load"
                className="rounded-xl bg-amber-50/80 border border-amber-200 px-4 py-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#92400E]">
                    <Flame className="w-3.5 h-3.5 text-[#D97706]" />
                    Carga interna de la sesión
                  </span>
                  {draftInternalLoadZone && (
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${rpeBadgeClasses(draftInternalLoadZone.tone)}`}
                    >
                      {draftInternalLoadZone.label}
                    </span>
                  )}
                </div>

                {draftInternalLoadAu !== null && draftInternalLoadZone && todayWorkMinutes !== null ? (
                  <>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-mono tabular-nums text-2xl font-bold text-[#18181B]">
                        {draftInternalLoadAu}{' '}
                        <span className="text-sm font-semibold text-[#92400E]">UA</span>
                      </p>
                      <p className="inline-flex items-center gap-1 font-mono tabular-nums text-xs font-medium text-slate-700">
                        <Clock className="w-3.5 h-3.5 text-[#0F766E]" />
                        RPE {rpeDraft}/10 × {todayWorkMinutes} min
                      </p>
                    </div>
                    <p className="text-[11px] text-slate-600">{draftInternalLoadZone.detail}</p>
                  </>
                ) : (
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Cuando tu kinesiólogo registre el tiempo de trabajo de la sesión de hoy, aquí se calculará automáticamente tu carga interna (<span className="font-mono font-semibold">RPE × minutos = UA</span>).
                  </p>
                )}
              </div>

              <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                Una vez guardado, este test no podrá editarse hoy y se renovará mañana.
              </p>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    setFormError(null);
                  }}
                  className="px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  data-testid="save-rpe-btn"
                  onClick={() => void handleSaveRpe()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#0F766E] text-white hover:bg-[#115E59] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <BrandLogo variant="dark" size="btn" showWordmark={false} />
                  Guardar Test
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
