import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Clock,
  Dumbbell,
  Home,
  MapPin,
  Stethoscope,
  Video,
} from 'lucide-react';
import { useClinicalStore } from '../../context/ClinicalStoreContext';
import { BodySilhouetteCard } from './BodySilhouetteCard';
import type { Patient } from '../../types/clinical';
import {
  buildPatientWeeklyPlan,
  calculatePatientSessionMetrics,
  describeRelativeDaysEs,
  formatFullDateEs,
  formatIsoDate,
  formatShortDateEs,
  getDayShortFromIso,
  getUpcomingPatientAppointments,
  inferPatientSex,
  resolvePatientTreatmentZones,
  resolveSyncedPatientDiagnoses,
} from '../../utils/clinicalMath';

interface PatientTodayViewProps {
  patient: Patient;
}

export function PatientTodayView({ patient }: PatientTodayViewProps) {
  const {
    appointments,
    getEvaluations,
    getEvolutions,
    getExercises,
    getWorkoutLogs,
  } = useClinicalStore();
  const todayIso = useMemo(() => formatIsoDate(new Date()), []);

  const exercises = getExercises(patient.id).filter((e) => e.active);
  const logs = getWorkoutLogs(patient.id);
  const evolutions = getEvolutions(patient.id);
  const evaluations = getEvaluations(patient.id);

  const latestEvaluation = useMemo(() => {
    if (evaluations.length === 0) return null;
    return [...evaluations].sort((a, b) => b.date.localeCompare(a.date))[0];
  }, [evaluations]);

  const patientSex = useMemo(() => inferPatientSex(patient), [patient]);
  const treatmentZones = useMemo(
    () => resolvePatientTreatmentZones(patient, latestEvaluation?.romJointLabel),
    [patient, latestEvaluation?.romJointLabel],
  );
  const syncedDiagnoses = useMemo(
    () => resolveSyncedPatientDiagnoses(patient, evaluations),
    [patient, evaluations],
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

  const upcomingKineAppointments = useMemo(
    () => getUpcomingPatientAppointments(appointments, patient.id, todayIso),
    [appointments, patient.id, todayIso],
  );
  const nextAppointment = upcomingKineAppointments[0] ?? null;
  const followingAppointments = upcomingKineAppointments.slice(1, 4);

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

  const weeklyPlan = useMemo(
    () => buildPatientWeeklyPlan(todayIso, appointments, exercises, logs, patient.id),
    [todayIso, appointments, exercises, logs, patient.id],
  );

  const [selectedDayIso, setSelectedDayIso] = useState<string>(todayIso);

  useEffect(() => {
    setSelectedDayIso(todayIso);
  }, [patient.id, todayIso]);

  const selectedDay = useMemo(
    () =>
      weeklyPlan.find((d) => d.iso === selectedDayIso) ??
      weeklyPlan.find((d) => d.isToday) ??
      weeklyPlan[0],
    [weeklyPlan, selectedDayIso],
  );

  const firstName = patient.fullName.split(' ')[0];

  const renderDayTypeLabel = (kind: (typeof weeklyPlan)[number]['dayKind']) => {
    if (kind === 'kine') return 'Kine';
    if (kind === 'casa-gym') return 'Casa·Gym';
    if (kind === 'gym') return 'Gym';
    if (kind === 'casa') return 'Casa';
    return 'Libre';
  };

  const renderModalityIcon = (modality: string) => {
    if (modality === 'Online') return <Video className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />;
    if (modality === 'Domicilio') return <Home className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />;
    return <MapPin className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />;
  };

  return (
    <div className="space-y-5">
      {/* Top Overview: Silhouette Hero + Next Kinesiology Session Focus + Session Progress */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Greeting & Anatomical Silhouette Highlighting Treated Area */}
        <div className="lg:col-span-4">
          <BodySilhouetteCard
            firstName={firstName}
            sex={patientSex}
            zoneIds={treatmentZones.zoneIds}
            medicalDiagnosis={syncedDiagnoses.medicalDiagnosis}
            kinesicDiagnosis={syncedDiagnoses.kinesicDiagnosisAndPrognosis}
          />
        </div>

        {/* Right: Session Progress + Mis Sesiones Weekly Calendar */}
        <div className="lg:col-span-8 flex flex-col gap-5">
          {/* Card 1: Dedicated Session Progress Zone */}
          <div
            data-testid="patient-session-progress"
            className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4"
          >
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#18181B]">
                  Avance de tus sesiones
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ciclo kinésico de {sessionMetrics.planTotalSessions} sesiones
                </p>
              </div>
              <p className="font-mono tabular-nums text-base font-bold text-[#0F766E] shrink-0">
                {sessionMetrics.completedSessions} de {sessionMetrics.planTotalSessions}
              </p>
            </div>

            {sessionMetrics.planTotalSessions <= 15 ? (
              <div
                className="grid gap-1.5"
                style={{
                  gridTemplateColumns: `repeat(${sessionMetrics.planTotalSessions}, minmax(0, 1fr))`,
                }}
                role="progressbar"
                aria-label="Avance de sesiones kinésicas"
                aria-valuenow={sessionMetrics.completedSessions}
                aria-valuemin={0}
                aria-valuemax={sessionMetrics.planTotalSessions}
              >
                {Array.from({ length: sessionMetrics.planTotalSessions }).map((_, idx) => {
                  const completed = idx < sessionMetrics.completedSessions;
                  return (
                    <div
                      key={idx}
                      className={`h-2.5 rounded-sm transition-colors ${
                        completed ? 'bg-[#0F766E]' : 'bg-slate-100'
                      }`}
                    />
                  );
                })}
              </div>
            ) : (
              <div
                className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden"
                role="progressbar"
                aria-label="Avance de sesiones kinésicas"
                aria-valuenow={sessionMetrics.completedSessions}
                aria-valuemin={0}
                aria-valuemax={sessionMetrics.planTotalSessions}
              >
                <div
                  className="h-full bg-[#0F766E] rounded-full transition-all"
                  style={{ width: `${sessionProgressPercent}%` }}
                />
              </div>
            )}

            <div className="grid grid-cols-3 gap-4 pt-1 divide-x divide-slate-100">
              <div>
                <p className="text-[11px] text-slate-500">Completadas</p>
                <p className="font-mono tabular-nums text-lg font-bold text-[#0F766E] mt-0.5">
                  {sessionMetrics.completedSessions}
                </p>
                <p className="font-mono tabular-nums text-[11px] text-slate-400">
                  {sessionProgressPercent}% del plan
                </p>
              </div>
              <div className="pl-4">
                <p className="text-[11px] text-slate-500">Pendientes</p>
                <p className="font-mono tabular-nums text-lg font-bold text-[#18181B] mt-0.5">
                  {sessionMetrics.pendingSessions}
                </p>
                <p className="text-[11px] text-slate-400">
                  {sessionMetrics.pendingSessions === 0 ? 'Ciclo completo' : 'Por realizar'}
                </p>
              </div>
              <div className="pl-4">
                <p className="text-[11px] text-slate-500">Esta semana</p>
                <p className="font-mono tabular-nums text-lg font-bold text-[#18181B] mt-0.5">
                  {sessionMetrics.weeklyCompletedSessions}
                  <span className="text-xs font-normal text-slate-400">
                    /{sessionMetrics.weeklyTargetSessions}
                  </span>
                </p>
                <p className="text-[11px] text-slate-400">Meta semanal</p>
              </div>
            </div>
          </div>

          {/* Card 2: Mis Sesiones — Weekly Calendar focused on Next Kinesiology Session (Mon–Sun) */}
          <div
            data-testid="patient-my-sessions"
            className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4 flex-1"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#18181B]">
                  Mis Sesiones
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Próxima sesión kinésica y calendario semanal (Lunes a Domingo).
                </p>
              </div>
              {nextAppointment ? (
                <button
                  type="button"
                  onClick={() => {
                    if (weeklyPlan.some((d) => d.iso === nextAppointment.date)) {
                      setSelectedDayIso(nextAppointment.date);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50/80 text-xs font-semibold text-[#92400E] hover:bg-amber-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Stethoscope className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                  <span>Próxima sesión:</span>
                  <span className="font-mono tabular-nums text-[#18181B]">
                    {getDayShortFromIso(nextAppointment.date)}{' '}
                    {formatShortDateEs(nextAppointment.date)} · {nextAppointment.time}
                  </span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
                  Sin próxima sesión agendada
                </span>
              )}
            </div>

            <div className="grid grid-cols-7 gap-1.5 sm:gap-2" data-testid="patient-weekly-strip">
              {weeklyPlan.map((day) => {
                const isSelected = selectedDay?.iso === day.iso;
                const isKine = day.dayKind === 'kine';
                const isWorkout =
                  day.dayKind === 'casa' || day.dayKind === 'gym' || day.dayKind === 'casa-gym';
                const isDone =
                  day.completedLogCount > 0 ||
                  (isKine && day.kineAppointment?.status === 'Realizada');

                let surfaceClasses =
                  'bg-slate-50/70 text-slate-500 border-slate-200/80 hover:border-slate-300';
                if (isKine) {
                  surfaceClasses =
                    'bg-amber-50/90 text-[#92400E] border-amber-300 hover:border-amber-400';
                } else if (isWorkout) {
                  surfaceClasses =
                    'bg-teal-50/80 text-[#0F766E] border-teal-200 hover:border-teal-300';
                }

                const activeOutline = isSelected
                  ? 'ring-2 ring-[#18181B] ring-offset-1'
                  : day.isToday
                    ? 'ring-1 ring-[#18181B]/45'
                    : '';

                return (
                  <button
                    key={day.iso}
                    type="button"
                    data-day={day.dayShort}
                    data-day-kind={day.dayKind}
                    aria-pressed={isSelected}
                    aria-label={`${day.dayShort} ${day.dayNum}: ${
                      isKine
                        ? `Sesión kinésica ${day.kineAppointment?.time ?? ''}`
                        : isWorkout
                          ? `Entrenamiento ${renderDayTypeLabel(day.dayKind)}`
                          : 'Día libre'
                    }`}
                    onClick={() => setSelectedDayIso(day.iso)}
                    className={`flex flex-col items-center justify-between py-2.5 px-0.5 sm:px-1 min-h-[86px] min-w-0 overflow-hidden rounded-xl border text-center transition-all cursor-pointer ${surfaceClasses} ${activeOutline}`}
                  >
                    <span className="text-[11px] font-medium leading-none flex items-center gap-0.5">
                      {day.dayShort}
                    </span>

                    <span className="font-mono tabular-nums text-sm font-bold text-[#18181B] mt-1">
                      {day.dayNum}
                    </span>

                    <span className="mt-1.5 w-full inline-flex items-center justify-center gap-0.5 text-[10px] font-semibold leading-tight px-0.5">
                      {isKine && <Stethoscope className="w-2.5 h-2.5 shrink-0 hidden sm:inline" />}
                      {!isKine && day.dayKind === 'casa' && (
                        <Home className="w-2.5 h-2.5 shrink-0 hidden sm:inline" />
                      )}
                      {!isKine && (day.dayKind === 'gym' || day.dayKind === 'casa-gym') && (
                        <Dumbbell className="w-2.5 h-2.5 shrink-0 hidden sm:inline" />
                      )}
                      {day.dayKind === 'casa-gym' ? (
                        <>
                          <span className="sm:hidden">C/G</span>
                          <span className="hidden sm:inline truncate">Casa·Gym</span>
                        </>
                      ) : (
                        <span className="truncate">{renderDayTypeLabel(day.dayKind)}</span>
                      )}
                    </span>

                    <span className="font-mono tabular-nums text-[9.5px] sm:text-[10px] mt-0.5 h-3.5 flex items-center justify-center">
                      {isDone ? (
                        <Check className="w-3 h-3 text-[#0F766E]" aria-label="Realizado" />
                      ) : isKine && day.kineAppointment ? (
                        <span className="text-[#92400E]/90">{day.kineAppointment.time}</span>
                      ) : day.isToday ? (
                        <span className="text-[9px] font-sans font-semibold text-[#18181B]">
                          Hoy
                        </span>
                      ) : (
                        <span className="text-slate-300">·</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Legend & Selected Day Summary */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-xs bg-amber-100 border border-amber-400"
                    aria-hidden="true"
                  />
                  Sesión kine
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-xs bg-teal-100 border border-teal-400"
                    aria-hidden="true"
                  />
                  Casa / Gym
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3 h-3 text-[#0F766E]" aria-hidden="true" />
                  Realizado
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-xs border-2 border-[#18181B]"
                    aria-hidden="true"
                  />
                  Día seleccionado
                </span>
              </div>

              {selectedDay && (
                <div
                  data-testid="patient-selected-day-detail"
                  className={`px-3.5 py-2.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                    selectedDay.dayKind === 'kine'
                      ? 'bg-amber-50/70 border-amber-200 text-[#92400E]'
                      : selectedDay.dayKind === 'libre'
                        ? 'bg-slate-50 border-slate-200/80 text-slate-600'
                        : 'bg-teal-50/60 border-teal-200 text-[#0F766E]'
                  }`}
                >
                  <div className="font-medium">
                    <span className="font-semibold text-[#18181B]">
                      {selectedDay.isToday ? 'Hoy · ' : ''}
                      {selectedDay.dayShort} {formatShortDateEs(selectedDay.iso)}:
                    </span>{' '}
                    {selectedDay.dayKind === 'kine' && selectedDay.kineAppointment ? (
                      <span>
                        {selectedDay.kineAppointment.sessionType} a las{' '}
                        <span className="font-mono tabular-nums font-semibold">
                          {selectedDay.kineAppointment.time}
                        </span>{' '}
                        ({selectedDay.kineAppointment.modality} ·{' '}
                        {selectedDay.kineAppointment.status})
                      </span>
                    ) : selectedDay.dayKind !== 'libre' ? (
                      <span>
                        {selectedDay.scheduledExerciseTitles.length > 0
                          ? `${selectedDay.scheduledExerciseTitles.length} ${
                              selectedDay.scheduledExerciseTitles.length === 1
                                ? 'ejercicio agendado'
                                : 'ejercicios agendados'
                            } (${renderDayTypeLabel(selectedDay.dayKind)})`
                          : `Entrenamiento registrado (${renderDayTypeLabel(selectedDay.dayKind)})`}
                        {selectedDay.completedLogCount > 0
                          ? ` · ${selectedDay.completedLogCount} completado${
                              selectedDay.completedLogCount === 1 ? '' : 's'
                            }`
                          : ''}
                      </span>
                    ) : (
                      <span>Día libre de descanso activo y recuperación.</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Section: Próxima sesión de kinesiología */}
      <section
        data-testid="patient-next-kine-session"
        className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-[#B45309] flex items-center justify-center shrink-0">
              <Stethoscope className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-[#18181B] leading-tight">
                Próxima sesión de kinesiología
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tu siguiente cita agendada con tu kinesiólogo
              </p>
            </div>
          </div>

          {nextAppointment && (
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-semibold text-[#92400E]">
                {describeRelativeDaysEs(nextAppointment.date, todayIso)}
              </span>
              <span
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                  nextAppointment.status === 'Confirmada'
                    ? 'bg-emerald-50 text-[#15803D] border border-emerald-200'
                    : 'bg-slate-100 text-slate-700 border border-slate-200'
                }`}
              >
                {nextAppointment.status}
              </span>
            </div>
          )}
        </div>

        {nextAppointment ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-amber-50/45 border border-amber-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <p className="font-display text-lg sm:text-xl font-bold text-[#18181B]">
                  {formatFullDateEs(nextAppointment.date)}
                </p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#18181B]">
                    <Calendar className="w-3.5 h-3.5 text-[#B45309]" />
                    {nextAppointment.sessionType}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    {renderModalityIcon(nextAppointment.modality)}
                    {nextAppointment.modality}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    {nextAppointment.durationMinutes} min
                  </span>
                </div>
              </div>

              <div className="sm:text-right shrink-0 flex sm:flex-col items-baseline sm:items-end gap-2 sm:gap-0.5 pt-2 sm:pt-0 border-t sm:border-t-0 border-amber-200/60">
                <span className="text-[11px] uppercase tracking-wider font-semibold text-[#92400E]/80">
                  Hora
                </span>
                <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#18181B] leading-none">
                  {nextAppointment.time}
                </p>
              </div>
            </div>

            {nextAppointment.notes && (
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5">
                <span className="font-semibold text-[#18181B]">Indicaciones:</span>{' '}
                {nextAppointment.notes}
              </p>
            )}

            {followingAppointments.length > 0 && (
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-500 font-medium">Siguientes sesiones:</span>
                {followingAppointments.map((appt) => (
                  <span
                    key={appt.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 font-medium"
                  >
                    <span className="font-mono tabular-nums font-semibold text-[#18181B]">
                      {getDayShortFromIso(appt.date)} {formatShortDateEs(appt.date)} · {appt.time}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span>{appt.sessionType}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-4 py-5 text-center">
            <p className="text-sm font-semibold text-[#18181B]">Sin próxima sesión agendada</p>
            <p className="text-xs text-slate-500 mt-1">
              Coordina tu próxima cita con tu kinesiólogo para continuar con tu rehabilitación.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
