import { useMemo } from 'react';
import { Calendar, ClipboardCheck, HeartPulse, ShieldAlert } from 'lucide-react';
import { useClinicalStore } from '../../context/ClinicalStoreContext';
import { BrandLogo, BrandWatermark } from '../BrandLogo';
import { PWAInstallButton } from '../shared/PWAInstallButton';
import type { EvaluationBodyComposition, Patient } from '../../types/clinical';
import {
  calculateAgeFromBirthDate,
  calculateBmi,
  calculateBodyCompositionSummary,
  calculateEvaluationDelta,
  calculatePatientSessionMetrics,
  describeBodyScore,
  describeVisceralFatLevel,
  formatBirthDateDisplayEs,
  formatShortDateEs,
  getDayShortFromIso,
  resolveEffectivePatientWeightKg,
} from '../../utils/clinicalMath';
import { useTodayIso } from '../../utils/useTodayIso';
import { JumpBiomechanicsPanel } from '../shared/JumpBiomechanicsPanel';

interface PatientProfileViewProps {
  patient: Patient;
}

interface UnifiedBodyComp extends EvaluationBodyComposition {
  date: string;
}

function hasBodyCompData(bc?: EvaluationBodyComposition): boolean {
  if (!bc) return false;
  return (
    bc.fatFreeMassKg !== undefined ||
    bc.bodyScore !== undefined ||
    bc.bodyFatPercent !== undefined ||
    bc.totalFatMassKg !== undefined ||
    bc.visceralFatLevel !== undefined ||
    bc.muscleMassKg !== undefined ||
    bc.musclePercent !== undefined ||
    bc.skeletalMuscleMassKg !== undefined ||
    bc.proteinMassKg !== undefined ||
    bc.proteinPercent !== undefined ||
    bc.bodyWaterKg !== undefined ||
    bc.bodyWaterPercent !== undefined ||
    bc.boneMineralMassKg !== undefined ||
    bc.boneMineralPercent !== undefined
  );
}

/**
 * Maps a BMI value (clamped to 14..38) to a 0..100% position on the visual 4-band scale
 * where bands are: <18.5 (0–25%), 18.5–25 (25–50%), 25–30 (50–75%), 30+ (75–100%).
 */
function getBmiMarkerPercent(bmiValue: number): number {
  if (bmiValue <= 14) return 2;
  if (bmiValue < 18.5) {
    return 2 + ((bmiValue - 14) / (18.5 - 14)) * 23;
  }
  if (bmiValue < 25) {
    return 25 + ((bmiValue - 18.5) / (25 - 18.5)) * 25;
  }
  if (bmiValue < 30) {
    return 50 + ((bmiValue - 25) / (30 - 25)) * 25;
  }
  return Math.min(98, 75 + ((bmiValue - 30) / 10) * 23);
}

export function PatientProfileView({ patient }: PatientProfileViewProps) {
  const {
    appointments,
    getEvaluations,
    getEvolutions,
    getBodyCompositions,
    getJumpAssessments,
  } = useClinicalStore();
  const evaluations = getEvaluations(patient.id);
  const evolutions = getEvolutions(patient.id);
  const bodyCompositions = getBodyCompositions(patient.id);
  const jumpAssessments = getJumpAssessments(patient.id);
  const todayIso = useTodayIso();

  const displayAge = calculateAgeFromBirthDate(patient.birthDate, todayIso) ?? patient.age;
  const initials = useMemo(() => {
    const parts = patient.fullName.trim().split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase();
  }, [patient.fullName]);

  // Pull the latest body composition from either initial/re-evaluations or standalone scale records
  const latestBodyComp = useMemo<UnifiedBodyComp | null>(() => {
    const candidates: UnifiedBodyComp[] = [];

    const standalone = calculateBodyCompositionSummary(bodyCompositions).latest;
    if (standalone && hasBodyCompData(standalone)) {
      candidates.push({ ...standalone, date: standalone.date });
    }

    for (const ev of evaluations) {
      if (ev.bodyComposition && hasBodyCompData(ev.bodyComposition)) {
        candidates.push({ ...ev.bodyComposition, date: ev.date });
      }
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.date.localeCompare(a.date));
    return candidates[0];
  }, [bodyCompositions, evaluations]);

  const effectiveWeightKg = useMemo(
    () =>
      resolveEffectivePatientWeightKg(patient, bodyCompositions, evaluations) ??
      latestBodyComp?.weightKg ??
      undefined,
    [patient, bodyCompositions, evaluations, latestBodyComp?.weightKg],
  );
  const effectiveHeightCm = patient.heightCm ?? latestBodyComp?.heightCm;
  const latestJump = useMemo(
    () =>
      [...jumpAssessments].sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
      )[0] ?? null,
    [jumpAssessments],
  );

  const bmi = useMemo(
    () => calculateBmi(effectiveWeightKg, effectiveHeightCm),
    [effectiveWeightKg, effectiveHeightCm],
  );

  const sessionMetrics = useMemo(
    () =>
      calculatePatientSessionMetrics(
        appointments,
        evolutions,
        patient.id,
        todayIso,
        patient.planTotalSessions ?? 10,
        patient.weeklyTargetSessions ?? 3,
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

  const planProgressPercent = useMemo(
    () =>
      Math.min(
        100,
        Math.round(
          (sessionMetrics.completedSessions / Math.max(1, sessionMetrics.planTotalSessions)) * 100,
        ),
      ),
    [sessionMetrics.completedSessions, sessionMetrics.planTotalSessions],
  );

  const evalDelta = useMemo(() => calculateEvaluationDelta(evaluations), [evaluations]);
  const latestEvo = useMemo(
    () => [...evolutions].sort((a, b) => b.date.localeCompare(a.date))[0] ?? null,
    [evolutions],
  );

  const scoreInfo =
    latestBodyComp?.bodyScore !== undefined ? describeBodyScore(latestBodyComp.bodyScore) : null;
  const visceralInfo =
    latestBodyComp?.visceralFatLevel !== undefined
      ? describeVisceralFatLevel(latestBodyComp.visceralFatLevel)
      : null;

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div>
        <h1 className="font-display text-2xl font-bold text-[#18181B] tracking-tight">
          Mi ficha clínica
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Tus medidas corporales, estado del plan de sesiones y recomendaciones de {patient.kinesiologistName}.
        </p>
      </div>

      {/* Primary Hero Dossier Card: Identity + Peso / Estatura / IMC + Plan */}
      <section
        aria-label="Resumen de ficha del paciente"
        className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
      >
        {/* Top Identity Row */}
        <div className="relative overflow-hidden p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <BrandWatermark
            variant="monochrome"
            className="w-36 h-36 opacity-[0.045] absolute -right-5 -top-5"
          />
          <div className="relative z-10 flex items-center gap-4 min-w-0">
            <div
              aria-hidden="true"
              className="w-12 h-12 rounded-xl bg-[#18181B] text-white font-display font-bold text-base flex items-center justify-center shrink-0"
            >
              {initials}
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-xl font-bold text-[#18181B] truncate">
                {patient.fullName}
              </h2>
              <p className="text-xs text-slate-500 mt-1 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span>RUT {patient.documentId}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {displayAge} años
                  {patient.birthDate ? ` (${formatBirthDateDisplayEs(patient.birthDate)})` : ''}
                </span>
                <span aria-hidden="true">·</span>
                <span>{patient.healthInsurance}</span>
                <span aria-hidden="true">·</span>
                <span>Código {patient.accessCode}</span>
              </p>
            </div>
          </div>

          <div className="relative z-10 sm:text-right shrink-0 pt-3 sm:pt-0 border-t sm:border-t-0 border-slate-100">
            <p className="text-xs text-slate-500">Fase de rehabilitación</p>
            <p className="text-sm font-semibold text-[#0F766E] mt-0.5">{patient.phase}</p>
            <div className="text-xs text-slate-500 mt-1 inline-flex items-center gap-1.5 sm:justify-end">
              <BrandLogo variant="light" size="xs" showWordmark={false} />
              <span>
                Kinesiólogo: <span className="font-medium text-[#18181B]">{patient.kinesiologistName}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Featured Anthropometry Band: Peso, Estatura & IMC */}
        <div
          data-testid="patient-anthropometry-strip"
          className="px-6 sm:px-7 py-5 bg-slate-50/70 border-y border-slate-100"
        >
          <div className="flex items-center justify-between gap-2 mb-4">
            <p className="text-xs font-semibold text-slate-600">
              Medidas corporales e Índice de Masa Corporal
            </p>
            {latestBodyComp && (
              <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                Actualizado {formatShortDateEs(latestBodyComp.date)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-0 sm:divide-x sm:divide-slate-200/80">
            {/* Peso */}
            <div className="sm:pr-6">
              <p className="text-xs text-slate-500">Peso corporal</p>
              <p className="mt-1.5 tabular-nums flex items-baseline gap-1.5">
                <span className="font-display text-3xl font-bold text-[#18181B]">
                  {effectiveWeightKg !== undefined ? effectiveWeightKg.toFixed(1) : '—'}
                </span>
                {effectiveWeightKg !== undefined && (
                  <span className="text-sm font-medium text-slate-500">kg</span>
                )}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {latestBodyComp?.fatFreeMassKg !== undefined
                  ? `Masa magra: ${latestBodyComp.fatFreeMassKg.toFixed(1)} kg`
                  : effectiveWeightKg !== undefined
                    ? 'Registrado en tu ficha clínica'
                    : 'Pendiente de medición'}
              </p>
            </div>

            {/* Estatura */}
            <div className="sm:px-6">
              <p className="text-xs text-slate-500">Estatura</p>
              <p className="mt-1.5 tabular-nums flex items-baseline gap-1.5">
                <span className="font-display text-3xl font-bold text-[#18181B]">
                  {effectiveHeightCm !== undefined ? Math.round(effectiveHeightCm) : '—'}
                </span>
                {effectiveHeightCm !== undefined && (
                  <span className="text-sm font-medium text-slate-500">cm</span>
                )}
              </p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                {effectiveHeightCm !== undefined
                  ? `${(effectiveHeightCm / 100).toFixed(2)} m`
                  : 'Pendiente de medición'}
              </p>
            </div>

            {/* IMC with clean clinical reference scale */}
            <div className="sm:pl-6">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-500">IMC</p>
                {bmi && (
                  <span className={`text-xs font-semibold ${bmi.colorClass}`}>
                    {bmi.category}
                  </span>
                )}
              </div>

              <p className="mt-1.5 tabular-nums flex items-baseline gap-1.5">
                <span className="font-display text-3xl font-bold text-[#18181B]">
                  {bmi ? bmi.value.toFixed(1) : '—'}
                </span>
                {bmi && <span className="text-xs font-medium text-slate-500">kg/m²</span>}
              </p>

              {bmi ? (
                <div className="mt-2.5">
                  <div className="relative h-1.5 rounded-full overflow-hidden flex bg-slate-200">
                    <div className="w-1/4 bg-amber-300" />
                    <div className="w-1/4 bg-emerald-500" />
                    <div className="w-1/4 bg-amber-400" />
                    <div className="w-1/4 bg-red-400" />
                    <span
                      aria-hidden="true"
                      style={{ left: `${getBmiMarkerPercent(bmi.value)}%` }}
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#18181B] ring-2 ring-white"
                    />
                  </div>
                  <div className="relative h-4 text-[10px] text-slate-400 tabular-nums mt-1">
                    <span className="absolute left-1/4 -translate-x-1/2">18.5</span>
                    <span className="absolute left-1/2 -translate-x-1/2">25.0</span>
                    <span className="absolute left-3/4 -translate-x-1/2">30.0</span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500 mt-1">
                  Se calcula con tu peso y estatura
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Clinical Diagnosis, Goal & Session Cycle Progress */}
        <div className="p-6 sm:p-7 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <p className="text-xs font-medium text-slate-500">Diagnóstico principal</p>
              <p className="text-sm font-semibold text-[#18181B] mt-1 leading-relaxed">
                {patient.diagnosis}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Meta actual de tu tratamiento</p>
              <p className="text-sm text-slate-700 mt-1 leading-relaxed">
                {patient.goals || 'Retorno progresivo y seguro a tus actividades habituales.'}
              </p>
            </div>
          </div>

          {/* Treatment Cycle Metrics (10-session Chilean cycle + next appointment) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-0 pt-5 border-t border-slate-100 sm:divide-x sm:divide-slate-100">
            <div className="sm:pr-6">
              <p className="text-xs text-slate-500">Sesiones completadas</p>
              <p className="mt-1 tabular-nums flex items-baseline gap-1.5">
                <span className="font-display text-2xl font-bold text-[#18181B]">
                  {sessionMetrics.completedSessions}
                </span>
                <span className="text-xs text-slate-500">
                  de {sessionMetrics.planTotalSessions}
                </span>
              </p>
              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2">
                <div
                  className="h-full bg-[#0F766E] rounded-full"
                  style={{ width: `${planProgressPercent}%` }}
                />
              </div>
            </div>

            <div className="sm:px-6">
              <p className="text-xs text-slate-500">Sesiones pendientes</p>
              <p className="mt-1 tabular-nums flex items-baseline gap-1.5">
                <span className="font-display text-2xl font-bold text-[#0F766E]">
                  {sessionMetrics.pendingSessions}
                </span>
                <span className="text-xs text-slate-500">por realizar</span>
              </p>
              <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
                Esta semana: {sessionMetrics.weeklyCompletedSessions} de{' '}
                {sessionMetrics.weeklyTargetSessions}
              </p>
            </div>

            <div className="sm:pl-6">
              <p className="text-xs text-slate-500">Próxima sesión kinésica</p>
              {sessionMetrics.nextAppointment ? (
                <>
                  <p className="mt-1 text-sm font-semibold text-[#18181B] tabular-nums flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-[#0F766E] shrink-0" />
                    <span>
                      {getDayShortFromIso(sessionMetrics.nextAppointment.date)}{' '}
                      {formatShortDateEs(sessionMetrics.nextAppointment.date)} ·{' '}
                      {sessionMetrics.nextAppointment.time}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {sessionMetrics.nextAppointment.sessionType} ·{' '}
                    {sessionMetrics.nextAppointment.modality === 'Consulta'
                      ? 'En consulta'
                      : sessionMetrics.nextAppointment.modality === 'Domicilio'
                        ? 'A domicilio'
                        : 'Online'}
                  </p>
                </>
              ) : (
                <p className="mt-1.5 text-sm text-slate-500">Sin hora agendada aún</p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Secondary 2-Column Section: Body Composition & Clinical Updates vs Patient Guidelines */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          {/* Xiaomi Scale Body Composition Summary (when recorded) */}
          {latestBodyComp && (
            <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#18181B]">
                    Composición corporal
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Último registro del {formatShortDateEs(latestBodyComp.date)}
                  </p>
                </div>
                {latestBodyComp.bodyScore !== undefined && scoreInfo && (
                  <p className="text-xs font-semibold tabular-nums">
                    <span className="text-slate-500 font-normal">Puntuación corporal: </span>
                    <span className={scoreInfo.colorClass}>
                      {Math.round(latestBodyComp.bodyScore)}/100 · {scoreInfo.label}
                    </span>
                  </p>
                )}
              </div>

              <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 text-xs tabular-nums">
                {latestBodyComp.bodyFatPercent !== undefined && (
                  <div>
                    <dt className="text-slate-500">Grasa corporal</dt>
                    <dd className="text-sm font-semibold text-[#18181B] mt-0.5">
                      {latestBodyComp.bodyFatPercent.toFixed(1)}%
                      {latestBodyComp.totalFatMassKg !== undefined
                        ? ` (${latestBodyComp.totalFatMassKg.toFixed(1)} kg)`
                        : ''}
                    </dd>
                  </div>
                )}

                {latestBodyComp.visceralFatLevel !== undefined && visceralInfo && (
                  <div>
                    <dt className="text-slate-500">Grasa visceral</dt>
                    <dd className="text-sm font-semibold mt-0.5">
                      <span className="text-[#18181B]">
                        Nivel {Math.round(latestBodyComp.visceralFatLevel)}
                      </span>{' '}
                      <span className={`text-xs font-medium ${visceralInfo.colorClass}`}>
                        · {visceralInfo.label}
                      </span>
                    </dd>
                  </div>
                )}

                {latestBodyComp.muscleMassKg !== undefined && (
                  <div>
                    <dt className="text-slate-500">Masa muscular</dt>
                    <dd className="text-sm font-semibold text-[#18181B] mt-0.5">
                      {latestBodyComp.muscleMassKg.toFixed(1)} kg
                      {latestBodyComp.musclePercent !== undefined
                        ? ` (${latestBodyComp.musclePercent.toFixed(1)}%)`
                        : ''}
                    </dd>
                  </div>
                )}

                {latestBodyComp.skeletalMuscleMassKg !== undefined && (
                  <div>
                    <dt className="text-slate-500">Músculo esquelético</dt>
                    <dd className="text-sm font-semibold text-[#18181B] mt-0.5">
                      {latestBodyComp.skeletalMuscleMassKg.toFixed(1)} kg
                    </dd>
                  </div>
                )}

                {(latestBodyComp.proteinMassKg !== undefined ||
                  latestBodyComp.proteinPercent !== undefined) && (
                  <div>
                    <dt className="text-slate-500">Proteínas</dt>
                    <dd className="text-sm font-semibold text-[#18181B] mt-0.5">
                      {latestBodyComp.proteinPercent !== undefined
                        ? `${latestBodyComp.proteinPercent.toFixed(1)}%`
                        : ''}
                      {latestBodyComp.proteinMassKg !== undefined
                        ? `${latestBodyComp.proteinPercent !== undefined ? ' · ' : ''}${latestBodyComp.proteinMassKg.toFixed(1)} kg`
                        : ''}
                    </dd>
                  </div>
                )}

                {(latestBodyComp.bodyWaterPercent !== undefined ||
                  latestBodyComp.bodyWaterKg !== undefined) && (
                  <div>
                    <dt className="text-slate-500">Hidratación corporal</dt>
                    <dd className="text-sm font-semibold text-[#18181B] mt-0.5">
                      {latestBodyComp.bodyWaterPercent !== undefined
                        ? `${latestBodyComp.bodyWaterPercent.toFixed(1)}%`
                        : ''}
                      {latestBodyComp.bodyWaterKg !== undefined
                        ? `${latestBodyComp.bodyWaterPercent !== undefined ? ' · ' : ''}${latestBodyComp.bodyWaterKg.toFixed(1)} kg`
                        : ''}
                    </dd>
                  </div>
                )}

                {(latestBodyComp.boneMineralMassKg !== undefined ||
                  latestBodyComp.boneMineralPercent !== undefined) && (
                  <div>
                    <dt className="text-slate-500">Mineral óseo</dt>
                    <dd className="text-sm font-semibold text-[#18181B] mt-0.5">
                      {latestBodyComp.boneMineralMassKg !== undefined
                        ? `${latestBodyComp.boneMineralMassKg.toFixed(1)} kg`
                        : ''}
                      {latestBodyComp.boneMineralPercent !== undefined
                        ? `${latestBodyComp.boneMineralMassKg !== undefined ? ' · ' : ''}${latestBodyComp.boneMineralPercent.toFixed(1)}%`
                        : ''}
                    </dd>
                  </div>
                )}
              </dl>
            </section>
          )}

          {/* Latest Session & Evaluation Summary */}
          {(latestEvo || evalDelta.latest) && (
            <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
              <div className="flex items-center gap-2.5">
                <ClipboardCheck className="w-5 h-5 text-[#0F766E]" />
                <h2 className="font-display text-base font-semibold text-[#18181B]">
                  Seguimiento de tu kinesiólogo
                </h2>
              </div>

              {latestEvo && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-slate-500 tabular-nums">
                    Última sesión ({formatShortDateEs(latestEvo.date)} · Sesión #{latestEvo.sessionNumber})
                  </p>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    {latestEvo.nextPlan || latestEvo.mobilityNotes || latestEvo.treatmentPerformed}
                  </p>
                </div>
              )}

              {evalDelta.latest && (
                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <p className="text-xs font-medium text-slate-500 tabular-nums">
                    Última evaluación ({formatShortDateEs(evalDelta.latest.date)}) ·{' '}
                    {evalDelta.latest.romJointLabel}
                  </p>
                  <div className="grid grid-cols-3 gap-4 tabular-nums">
                    <div>
                      <p className="text-xs text-slate-500">Rango articular</p>
                      <p className="text-lg font-bold text-[#18181B] mt-0.5">
                        {evalDelta.latest.romDegrees}°
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Fuerza Daniels</p>
                      <p className="text-lg font-bold text-[#18181B] mt-0.5">
                        {evalDelta.latest.strengthDaniels}/5
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Funcionalidad</p>
                      <p className="text-lg font-bold text-[#0F766E] mt-0.5">
                        {evalDelta.latest.functionalScore}%
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Latest Jump Biomechanics Profile in Patient Ficha */}
          {latestJump && (
            <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#18181B]">
                    Evaluación biomecánica de saltos
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Último control ({formatShortDateEs(latestJump.date)}) · Potencia, impulso, índices neuromusculares y reactividad
                  </p>
                </div>
              </div>
              <JumpBiomechanicsPanel
                record={latestJump}
                weightKg={effectiveWeightKg}
                audience="patient"
              />
            </section>
          )}
        </div>

        {/* Recovery Tips & Safety Guidelines */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <HeartPulse className="w-5 h-5 text-[#0F766E]" />
              <h2 className="font-display text-base font-semibold text-[#18181B]">
                Guía para casa y gimnasio
              </h2>
            </div>
            <ul className="space-y-3.5 text-sm text-slate-600 leading-relaxed">
              <li>
                <span className="font-semibold text-[#18181B]">01. Regla del semáforo de dolor: </span>
                Un malestar leve (EVA 0 a 3/10) que cede dentro de 24 horas es seguro. Si supera 5/10, reduce carga o repeticiones.
              </li>
              <li>
                <span className="font-semibold text-[#18181B]">02. Calidad antes que peso: </span>
                Prioriza el tempo controlado y la alineación articular indicada en los tips de cada ejercicio.
              </li>
              <li>
                <span className="font-semibold text-[#18181B]">03. Constancia breve gana: </span>
                15 minutos bien ejecutados varios días a la semana generan mayor adaptación tisular que una sesión extrema aislada.
              </li>
            </ul>
          </section>

          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-5 h-5 text-[#B45309]" />
              <h2 className="font-display text-base font-semibold text-[#18181B]">
                Cuándo avisar a tu kinesiólogo
              </h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Registra una nota al completar tu ejercicio o escribe a {patient.kinesiologistName} si notas inflamación persistente al día siguiente, dolor punzante agudo (EVA ≥ 7/10) o sensación de inestabilidad articular.
            </p>
          </section>

          <PWAInstallButton variant="banner" />
        </div>
      </div>
    </div>
  );
}
