import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dumbbell,
  Home,
  Repeat,
  Stethoscope,
  Video,
  X,
} from 'lucide-react';
import { useClinicalStore } from '../../context/ClinicalStoreContext';
import { BrandLogo } from '../BrandLogo';
import { ExerciseVideoList, ExerciseVideoPlayer } from '../shared/ExerciseVideoPlayer';
import { DailyReadinessPanel } from './DailyReadinessPanel';
import type { Patient, PrescribedExercise, WorkoutLocation } from '../../types/clinical';
import { useTodayIso } from '../../utils/useTodayIso';
import {
  buildExercisesByDateMap,
  buildMonthlyCalendarGrid,
  describeEvaSeverity,
  formatClinicalSaveError,
  formatFullDateEs,
  formatMonthYearEs,
  formatShortDateEs,
  getBlockedSessionDatesForPatient,
  getExerciseVideos,
  groupExercisesIntoRoutines,
  validateWorkoutLogInput,
} from '../../utils/clinicalMath';

interface PatientRoutineViewProps {
  patient: Patient;
}

const WEEKDAY_HEADERS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function locationChipClasses(location: PrescribedExercise['location']): string {
  if (location === 'Casa') {
    return 'bg-teal-50 border-teal-200 text-[#0F766E]';
  }
  if (location === 'Gimnasio') {
    return 'bg-slate-100 border-slate-300 text-[#18181B]';
  }
  return 'bg-sky-50 border-sky-200 text-sky-800';
}

export function PatientRoutineView({ patient }: PatientRoutineViewProps) {
  const { appointments, getExercises, getWorkoutLogs, logWorkout } = useClinicalStore();
  const todayIso = useTodayIso();

  const [todayYear, todayMonth] = useMemo(() => {
    const [y, m] = todayIso.split('-').map(Number);
    return [y, m - 1];
  }, [todayIso]);

  const [viewYear, setViewYear] = useState(todayYear);
  const [viewMonth, setViewMonth] = useState(todayMonth);
  const [selectedDateIso, setSelectedDateIso] = useState<string>(todayIso);

  useEffect(() => {
    setViewYear(todayYear);
    setViewMonth(todayMonth);
    setSelectedDateIso(todayIso);
  }, [patient.id, todayIso, todayYear, todayMonth]);

  const exercises = getExercises(patient.id).filter((e) => e.active);
  const logs = getWorkoutLogs(patient.id);

  const kineSessionsByDate = useMemo(
    () => getBlockedSessionDatesForPatient(appointments, patient.id),
    [appointments, patient.id],
  );

  const calendarCells = useMemo(
    () => buildMonthlyCalendarGrid(viewYear, viewMonth),
    [viewYear, viewMonth],
  );

  const visibleCalendarDates = useMemo(() => {
    const dates = calendarCells.map((c) => c.iso);
    if (selectedDateIso && !dates.includes(selectedDateIso)) {
      dates.push(selectedDateIso);
    }
    return dates;
  }, [calendarCells, selectedDateIso]);

  const exercisesByDate = useMemo(
    () => buildExercisesByDateMap(exercises, undefined, visibleCalendarDates),
    [exercises, visibleCalendarDates],
  );

  const logsByDate = useMemo(() => {
    const map = new Map<string, typeof logs>();
    for (const log of logs) {
      const list = map.get(log.date) ?? [];
      list.push(log);
      map.set(log.date, list);
    }
    return map;
  }, [logs]);

  const monthTrainingDaysCount = useMemo(() => {
    let count = 0;
    for (const cell of calendarCells) {
      if (!cell.inCurrentMonth) continue;
      if ((exercisesByDate.get(cell.iso)?.length ?? 0) > 0) {
        count += 1;
      }
    }
    return count;
  }, [calendarCells, exercisesByDate]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    setViewYear(todayYear);
    setViewMonth(todayMonth);
    setSelectedDateIso(todayIso);
  };

  const selectedKineAppts = kineSessionsByDate.get(selectedDateIso) ?? [];
  const selectedDayExercises = exercisesByDate.get(selectedDateIso) ?? [];
  const selectedDayRoutines = useMemo(
    () => groupExercisesIntoRoutines(selectedDayExercises),
    [selectedDayExercises],
  );
  const selectedDayHasVideo = useMemo(
    () => selectedDayRoutines.some((g) => g.hasAnyVideo),
    [selectedDayRoutines],
  );
  const selectedDayLogs = logsByDate.get(selectedDateIso) ?? [];
  const selectedDayCompletedIds = useMemo(
    () => new Set(selectedDayLogs.map((l) => l.exerciseId)),
    [selectedDayLogs],
  );
  const extraSelectedDayLogs = useMemo(() => {
    const scheduledIds = new Set(selectedDayExercises.map((ex) => ex.id));
    return selectedDayLogs.filter((l) => !scheduledIds.has(l.exerciseId));
  }, [selectedDayExercises, selectedDayLogs]);

  // Day workout modal state (unified view of all exercises for the selected day)
  const [isDayWorkoutOpen, setIsDayWorkoutOpen] = useState(false);

  // Inline post-workout check-in state (inside the Day Workout Modal)
  const [checkingExercise, setCheckingExercise] = useState<PrescribedExercise | null>(null);
  const [logTargetDate, setLogTargetDate] = useState<string>(todayIso);
  const [logLocation, setLogLocation] = useState<WorkoutLocation>('Casa');
  const [logPain, setLogPain] = useState(2);
  const [logRpe, setLogRpe] = useState(6);
  const [logSets, setLogSets] = useState(3);
  const [logNotes, setLogNotes] = useState('');
  const [logError, setLogError] = useState<string | null>(null);
  const [justLoggedBanner, setJustLoggedBanner] = useState<string | null>(null);

  useEffect(() => {
    setIsDayWorkoutOpen(false);
    setCheckingExercise(null);
    setLogError(null);
  }, [patient.id, selectedDateIso]);

  useEffect(() => {
    if (!isDayWorkoutOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (checkingExercise) {
          setCheckingExercise(null);
          setLogError(null);
        } else {
          setIsDayWorkoutOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDayWorkoutOpen, checkingExercise]);

  const openCheckIn = (ex: PrescribedExercise, targetDateIso: string = todayIso) => {
    if (checkingExercise?.id === ex.id) {
      setCheckingExercise(null);
      setLogError(null);
      return;
    }
    setCheckingExercise(ex);
    setLogTargetDate(targetDateIso);
    setLogLocation(ex.location === 'Gimnasio' ? 'Gimnasio' : 'Casa');
    setLogSets(ex.sets);
    setLogPain(2);
    setLogRpe(6);
    setLogNotes('');
    setLogError(null);
  };

  const handleSubmitWorkout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkingExercise) return;

    const err = validateWorkoutLogInput({
      painEva: logPain,
      rpe: logRpe,
      completedSets: logSets,
      notes: logNotes,
    });
    if (err) {
      setLogError(err);
      return;
    }

    setLogError(null);
    try {
      await logWorkout(patient.id, {
        exerciseId: checkingExercise.id,
        exerciseTitle: checkingExercise.title,
        date: logTargetDate,
        location: logLocation,
        painEva: logPain,
        rpe: logRpe,
        completedSets: logSets,
        notes: logNotes.trim(),
      });

      const title = checkingExercise.title;
      setCheckingExercise(null);
      setJustLoggedBanner(
        `Registraste "${title}" (EVA ${logPain}/10 · RPE ${logRpe}/10). Tu kinesiólogo ya puede ver tu avance.`,
      );
      window.setTimeout(() => setJustLoggedBanner(null), 5000);
    } catch (error) {
      setLogError(
        formatClinicalSaveError(error, 'No se pudo registrar tu ejercicio. Intenta nuevamente.'),
      );
    }
  };

  const painSev = describeEvaSeverity(logPain);
  const isSelectedToday = selectedDateIso === todayIso;
  const completedScheduledCount = useMemo(
    () => selectedDayExercises.filter((ex) => selectedDayCompletedIds.has(ex.id)).length,
    [selectedDayExercises, selectedDayCompletedIds],
  );
  const allDayCompleted =
    selectedDayExercises.length > 0 && completedScheduledCount === selectedDayExercises.length;
  const dayCompletionPct =
    selectedDayExercises.length > 0
      ? Math.round((completedScheduledCount / selectedDayExercises.length) * 100)
      : 0;
  const dayUniqueLocations = useMemo(
    () => Array.from(new Set(selectedDayExercises.map((ex) => ex.location))),
    [selectedDayExercises],
  );

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#18181B] tracking-tight">
            Mi Rutina
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Selecciona un día en el calendario para abrir tu entrenamiento completo y registra tus controles diarios.
          </p>
        </div>
        <div className="hidden sm:flex items-center gap-2 pt-0.5 shrink-0">
          <BrandLogo variant="monochrome" size="sm" showWordmark={false} className="opacity-65" />
        </div>
      </div>

      {justLoggedBanner && (
        <div
          role="status"
          className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-[#15803D] flex items-center justify-between gap-3"
        >
          <span className="font-medium">{justLoggedBanner}</span>
          <button
            type="button"
            onClick={() => setJustLoggedBanner(null)}
            aria-label="Cerrar confirmación"
            className="p-1 text-[#15803D] hover:bg-emerald-100 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Section 1: Monthly Home & Gym Exercise Calendar & Day Exercises (First View) */}
      <section
        data-testid="patient-routine-calendar"
        className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
      >
        {/* Calendar Top Bar */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden bg-white">
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="Mes anterior del calendario de rutina"
                className="p-2 text-slate-600 hover:bg-slate-50 hover:text-[#18181B]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goToday}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border-x border-slate-200 hover:bg-slate-50"
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="Mes siguiente del calendario de rutina"
                className="p-2 text-slate-600 hover:bg-slate-50 hover:text-[#18181B]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <h2 className="font-display text-base sm:text-lg font-bold text-[#18181B] tracking-tight">
              {formatMonthYearEs(viewYear, viewMonth)}
            </h2>
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F766E] tabular-nums">
            <Dumbbell className="w-3.5 h-3.5" />
            {monthTrainingDaysCount}{' '}
            {monthTrainingDaysCount === 1 ? 'día de rutina' : 'días de rutina'}
          </span>
        </div>

        {/* Weekday Header (Monday - Sunday) */}
        <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/70">
          {WEEKDAY_HEADERS.map((day) => (
            <div
              key={day}
              className="py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Monthly Grid Cells */}
        <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
          {calendarCells.map((cell) => {
            const kineAppts = kineSessionsByDate.get(cell.iso) ?? [];
            const isKineDay = kineAppts.length > 0;
            const dayExs = exercisesByDate.get(cell.iso) ?? [];
            const dayLogs = logsByDate.get(cell.iso) ?? [];
            const hasCompleted = dayLogs.length > 0;
            const isToday = cell.iso === todayIso;
            const isSelected = cell.iso === selectedDateIso;

            const hasCasa = dayExs.some((ex) => ex.location === 'Casa' || ex.location === 'Ambos');
            const hasGym = dayExs.some(
              (ex) => ex.location === 'Gimnasio' || ex.location === 'Ambos',
            );

            const mobileKindLabel = isKineDay
              ? dayExs.length > 0
                ? 'Kine+Ej'
                : 'Kine'
              : hasCasa && hasGym
                ? 'C/G'
                : hasGym
                  ? 'Gym'
                  : hasCasa
                    ? 'Casa'
                    : null;

            return (
              <button
                key={cell.iso}
                type="button"
                data-date={cell.iso}
                aria-pressed={isSelected}
                aria-label={`${formatFullDateEs(cell.iso)}, ${
                  isKineDay && dayExs.length > 0
                    ? `sesión de kinesiología a las ${kineAppts[0].time} y ${dayExs.length} ejercicios agendados`
                    : isKineDay
                      ? `sesión de kinesiología a las ${kineAppts[0].time}`
                      : dayExs.length === 0
                        ? 'sin nada agendado'
                        : `${dayExs.length} ${dayExs.length === 1 ? 'ejercicio agendado' : 'ejercicios agendados'}`
                }`}
                onClick={() => setSelectedDateIso(cell.iso)}
                className={`min-h-[60px] sm:min-h-[92px] p-1.5 sm:p-2.5 text-left flex flex-col justify-between transition-colors relative focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#0F766E]/45 cursor-pointer ${
                  isKineDay
                    ? 'bg-amber-50/55 hover:bg-amber-50/85'
                    : cell.inCurrentMonth
                      ? 'bg-white hover:bg-slate-50/90'
                      : 'bg-slate-50/40 text-slate-400 hover:bg-slate-50'
                } ${
                  isSelected
                    ? isKineDay
                      ? 'ring-2 ring-inset ring-amber-500'
                      : 'ring-2 ring-inset ring-[#0F766E]'
                    : ''
                }`}
              >
                {/* Top row: Day number + status */}
                <div className="flex items-center justify-between gap-0.5 w-full">
                  <span
                    className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-xs font-semibold tabular-nums ${
                      isToday
                        ? 'bg-[#18181B] text-white'
                        : isKineDay
                          ? 'text-[#92400E]'
                          : cell.inCurrentMonth
                            ? 'text-[#18181B]'
                            : 'text-slate-400'
                    }`}
                  >
                    {cell.dayNum}
                  </span>

                  {hasCompleted ? (
                    <span
                      title="Entrenamiento registrado"
                      className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-100 text-[#15803D]"
                    >
                      <Check className="w-2.5 h-2.5" />
                    </span>
                  ) : dayExs.length > 0 ? (
                    <span className="hidden sm:inline text-[10px] font-semibold text-[#0F766E] tabular-nums">
                      {dayExs.length} ej.
                    </span>
                  ) : null}
                </div>

                {/* Mobile compact indicator (< sm) */}
                <div className="mt-1 sm:hidden w-full">
                  {mobileKindLabel && (
                    <span
                      className={`block w-full text-center px-1 py-0.5 rounded text-[9px] font-semibold leading-tight truncate ${
                        isKineDay
                          ? 'bg-amber-100 text-[#92400E]'
                          : hasGym && !hasCasa
                            ? 'bg-slate-200/80 text-[#18181B]'
                            : 'bg-teal-100/80 text-[#0F766E]'
                      }`}
                    >
                      {mobileKindLabel}
                    </span>
                  )}
                </div>

                {/* Desktop / Tablet exercise/routine chips (sm+) */}
                <div className="hidden sm:block mt-1.5 space-y-1 w-full">
                  {isKineDay && (
                    <div className="px-1.5 py-0.5 rounded-md bg-amber-100/80 border border-amber-200/90 text-[10px] font-medium text-[#92400E] leading-tight truncate">
                      <span className="font-semibold">Kine</span>{' '}
                      <span className="tabular-nums opacity-90">{kineAppts[0].time}</span>
                    </div>
                  )}
                  {dayExs.length > 0 &&
                    (() => {
                      const dayGroups = groupExercisesIntoRoutines(dayExs);
                      const maxVisible = isKineDay ? 1 : 2;
                      return (
                        <>
                          {dayGroups.slice(0, maxVisible).map((grp) => (
                            <div
                              key={grp.key}
                              className={`px-1.5 py-0.5 rounded-md border text-[10px] font-medium truncate flex items-center gap-1 ${locationChipClasses(grp.location)}`}
                              title={`${grp.routineTitle} (${grp.location})`}
                            >
                              {grp.scheduleMode === 'daily' && (
                                <Repeat className="w-2.5 h-2.5 shrink-0 opacity-80" />
                              )}
                              <span className="truncate">{grp.routineTitle}</span>
                            </div>
                          ))}
                          {dayGroups.length > maxVisible && (
                            <p className="text-[10px] font-medium text-slate-500 pl-1 tabular-nums">
                              +{dayGroups.length - maxVisible} más
                            </p>
                          )}
                        </>
                      );
                    })()}
                </div>
              </button>
            );
          })}
        </div>

        {/* Calendar Legend */}
        <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-teal-100 border border-teal-300" aria-hidden="true" />
            Casa
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-slate-200 border border-slate-300" aria-hidden="true" />
            Gimnasio
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-sky-100 border border-sky-300" aria-hidden="true" />
            Ambos
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#92400E]">
            <span className="w-2.5 h-2.5 rounded-xs bg-amber-100 border border-amber-300" aria-hidden="true" />
            Sesión kine
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#15803D]">
            <Check className="w-3 h-3" aria-hidden="true" />
            Completado
          </span>
        </div>

        {/* Selected Day Detail Panel */}
        <div
          data-testid="patient-routine-day-detail"
          className="p-4 sm:p-5 border-t border-slate-200 bg-slate-50/40 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#0F766E] shrink-0" />
              <h3 className="font-display text-sm sm:text-base font-bold text-[#18181B]">
                {formatFullDateEs(selectedDateIso)}
              </h3>
              {selectedDateIso === todayIso && (
                <span className="px-2 py-0.5 rounded-md bg-[#18181B] text-white text-[10px] font-semibold">
                  Hoy
                </span>
              )}
            </div>
            {selectedDayExercises.length > 0 && (
              <span className="text-xs font-medium text-[#0F766E] tabular-nums">
                {selectedDayExercises.length}{' '}
                {selectedDayExercises.length === 1
                  ? 'ejercicio agendado'
                  : 'ejercicios agendados'}
              </span>
            )}
          </div>

          {selectedKineAppts.length > 0 && (
            <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-100 text-[#B45309] flex items-center justify-center shrink-0">
                  <Stethoscope className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#92400E]">
                    Sesión de kinesiología agendada
                  </p>
                  {selectedKineAppts.map((appt) => (
                    <p key={appt.id} className="text-sm font-bold text-[#18181B] mt-0.5">
                      {appt.sessionType} ·{' '}
                      <span className="font-mono tabular-nums">{appt.time}</span> ({appt.modality} ·{' '}
                      {appt.status})
                    </p>
                  ))}
                  {selectedDayExercises.length > 0 && (
                    <p className="text-xs text-[#92400E]/90 mt-1">
                      También tienes tareas o ejercicios diarios indicados por tu kinesiólogo para realizar hoy.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {selectedDayExercises.length === 0 && extraSelectedDayLogs.length === 0 ? (
            selectedKineAppts.length === 0 ? (
              <div className="rounded-xl bg-white border border-slate-200/90 px-4 py-5 text-center">
                <p className="text-sm font-semibold text-[#18181B]">Sin nada agendado</p>
                <p className="text-xs text-slate-500 mt-1">
                  No tienes ejercicios programados para casa o gimnasio este día.
                </p>
              </div>
            ) : null
          ) : (
            <div className="space-y-3">
              {selectedDayExercises.length > 0 && (
                <div
                  data-testid="day-workout-summary-card"
                  className={`rounded-xl bg-white border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    allDayCompleted ? 'border-emerald-300 bg-emerald-50/20' : 'border-slate-200'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span className="font-semibold text-[#18181B]">
                        {dayUniqueLocations.join(' · ')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums font-semibold text-[#0F766E]">
                        {completedScheduledCount} de {selectedDayExercises.length}{' '}
                        {selectedDayExercises.length === 1 ? 'completado' : 'completados'}
                      </span>
                      {selectedDayHasVideo && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-semibold text-[#0F766E]">
                            <Video className="w-3 h-3" />
                            Con video
                          </span>
                        </>
                      )}
                      {allDayCompleted && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-semibold text-[#15803D]">
                            <BrandLogo variant="light" size="xs" showWordmark={false} />
                            Jornada lista
                          </span>
                        </>
                      )}
                    </div>

                    <div>
                      <p className="font-display text-sm sm:text-base font-bold text-[#18181B]">
                        {selectedDayRoutines.length === 1 && selectedDayRoutines[0].routineId
                          ? selectedDayRoutines[0].routineTitle
                          : isSelectedToday
                            ? 'Entrenamiento de hoy'
                            : 'Entrenamiento del día'}
                      </p>
                      <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                        {selectedDayExercises.map((ex) => ex.title).join(' · ')}
                      </p>
                    </div>

                    <div className="w-full max-w-xs h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          allDayCompleted ? 'bg-emerald-600' : 'bg-[#0F766E]'
                        }`}
                        style={{ width: `${dayCompletionPct}%` }}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    data-testid="open-day-workout-btn"
                    onClick={() => setIsDayWorkoutOpen(true)}
                    className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl text-xs sm:text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      allDayCompleted
                        ? 'bg-white border border-emerald-600 text-[#15803D] hover:bg-emerald-50'
                        : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
                    }`}
                  >
                    <BrandLogo
                      variant={allDayCompleted ? 'light' : 'dark'}
                      size="btn"
                      showWordmark={false}
                    />
                    {isSelectedToday ? 'Ver entrenamiento de hoy' : 'Ver entrenamiento del día'}
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {extraSelectedDayLogs.length > 0 && (
                <div className="pt-1 space-y-2">
                  <p className="text-xs font-semibold text-slate-500">
                    Otros ejercicios registrados este día
                  </p>
                  {extraSelectedDayLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl bg-emerald-50/40 border border-emerald-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 font-medium text-[#18181B]">
                        <BrandLogo variant="light" size="xs" showWordmark={false} />
                        <span>{log.exerciseTitle}</span>
                        <span className="text-slate-500">· {log.location}</span>
                      </div>
                      <span className="font-mono tabular-nums text-[#15803D] font-semibold">
                        {log.completedSets} series · EVA {log.painEva}/10 · RPE {log.rpe}/10
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Section 2: Daily Readiness Hub (Hydration + Test Wellness + Test RPE) */}
      <DailyReadinessPanel patient={patient} todayIso={todayIso} />

      {/* Unified Day Workout Modal (All exercises for selected day + inline completion) */}
      {isDayWorkoutOpen && selectedDayExercises.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="day-workout-modal-title"
          data-testid="day-workout-modal"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsDayWorkoutOpen(false);
              setCheckingExercise(null);
              setLogError(null);
            }
          }}
        >
          <div className="bg-white w-full sm:max-w-2xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 overflow-hidden">
            {/* Sticky Modal Header */}
            <div className="p-5 sm:p-6 pb-4 border-b border-slate-200 shrink-0 space-y-3">
              <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto -mt-1 mb-2 sm:hidden" aria-hidden="true" />
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1 font-medium text-[#0F766E]">
                      <Calendar className="w-3.5 h-3.5" />
                      {formatFullDateEs(selectedDateIso)}
                    </span>
                    {isSelectedToday && (
                      <span className="px-2 py-0.5 rounded-md bg-[#18181B] text-white text-[10px] font-semibold">
                        Hoy
                      </span>
                    )}
                  </div>
                  <h2
                    id="day-workout-modal-title"
                    className="font-display text-lg sm:text-xl font-bold text-[#18181B] mt-1 leading-snug"
                  >
                    {isSelectedToday ? 'Entrenamiento de hoy' : 'Entrenamiento del día'}
                  </h2>
                </div>

                <button
                  type="button"
                  data-testid="close-day-workout-btn"
                  onClick={() => {
                    setIsDayWorkoutOpen(false);
                    setCheckingExercise(null);
                    setLogError(null);
                  }}
                  aria-label="Cerrar entrenamiento del día"
                  className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Live Day Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span
                    data-testid="day-workout-progress-label"
                    className="font-medium text-slate-600 tabular-nums"
                  >
                    {completedScheduledCount} de {selectedDayExercises.length} ejercicios completados
                  </span>
                  <span
                    className={`font-mono tabular-nums font-bold ${
                      allDayCompleted ? 'text-[#15803D]' : 'text-[#0F766E]'
                    }`}
                  >
                    {dayCompletionPct}%
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      allDayCompleted ? 'bg-emerald-600' : 'bg-[#0F766E]'
                    }`}
                    style={{ width: `${dayCompletionPct}%` }}
                  />
                </div>
                {allDayCompleted && (
                  <p className="text-xs font-semibold text-[#15803D] inline-flex items-center gap-1.5 pt-0.5">
                    <BrandLogo variant="light" size="xs" showWordmark={false} />
                    ¡Excelente! Completaste todo tu entrenamiento de esta jornada.
                  </p>
                )}
              </div>
            </div>

            {/* Scrollable Routines & Exercises List inside Modal */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1 bg-slate-50/40">
              {selectedDayRoutines.map((group) => {
                const showRoutineHeader =
                  Boolean(group.routineId) ||
                  Boolean(group.routineVideoUrl || group.routineVideoId) ||
                  selectedDayRoutines.length > 1;

                return (
                  <div key={group.key} className="space-y-3">
                    {showRoutineHeader && (
                      <div className="rounded-2xl border border-teal-200/80 bg-white p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${locationChipClasses(group.location)}`}
                              >
                                {group.location === 'Casa' ? (
                                  <Home className="w-3 h-3" />
                                ) : (
                                  <Dumbbell className="w-3 h-3" />
                                )}
                                {group.location}
                              </span>
                              {group.scheduleMode === 'daily' && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-[#15803D]">
                                  <Repeat className="w-3 h-3" />
                                  Rutina diaria
                                </span>
                              )}
                              <span className="text-xs text-slate-500 tabular-nums">
                                {group.exercises.length}{' '}
                                {group.exercises.length === 1 ? 'ejercicio' : 'ejercicios'}
                              </span>
                            </div>
                            <h3 className="font-display text-base font-bold text-[#18181B]">
                              {group.routineTitle}
                            </h3>
                          </div>
                        </div>

                        {(group.routineVideoUrl || group.routineVideoId) && (
                          <ExerciseVideoPlayer
                            patientId={patient.id}
                            videoUrl={group.routineVideoUrl}
                            videoId={group.routineVideoId}
                            videoName={group.routineVideoName}
                            label="Ver video general de la rutina"
                          />
                        )}
                      </div>
                    )}

                    {group.exercises.map((ex, idx) => {
                      const isDoneOnDay = selectedDayCompletedIds.has(ex.id);
                      const dayLog = selectedDayLogs.find((l) => l.exerciseId === ex.id);
                      const isCheckingThis = checkingExercise?.id === ex.id;

                      return (
                        <article
                          key={ex.id}
                          data-testid={`modal-exercise-item-${ex.id}`}
                          className={`rounded-2xl bg-white border p-4 sm:p-5 space-y-3.5 transition-colors ${
                            isDoneOnDay
                              ? 'border-emerald-300 bg-emerald-50/15'
                              : isCheckingThis
                                ? 'border-[#0F766E]'
                                : 'border-slate-200'
                          }`}
                        >
                          {/* Exercise Header + Complete Trigger */}
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                                <span className="font-mono tabular-nums font-bold text-[#0F766E]">
                                  {String(idx + 1).padStart(2, '0')}.
                                </span>
                                <span className="inline-flex items-center gap-1 font-semibold text-[#18181B]">
                                  {ex.location === 'Casa' ? (
                                    <Home className="w-3 h-3 text-[#0F766E]" />
                                  ) : (
                                    <Dumbbell className="w-3 h-3 text-[#0F766E]" />
                                  )}
                                  {ex.location}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{ex.category}</span>
                                {ex.frequency && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{ex.frequency}</span>
                                  </>
                                )}
                              </div>

                              <h3 className="font-display text-base font-bold text-[#18181B] leading-snug">
                                {ex.title}
                              </h3>
                            </div>

                            <button
                              type="button"
                              data-testid={`modal-complete-btn-${ex.id}`}
                              onClick={() => openCheckIn(ex, selectedDateIso)}
                              className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[42px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                isCheckingThis
                                  ? 'bg-slate-100 border border-slate-300 text-slate-700 hover:bg-slate-200/70'
                                  : isDoneOnDay
                                    ? 'bg-white border border-emerald-600 text-[#15803D] hover:bg-emerald-50'
                                    : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
                              }`}
                            >
                              {!isCheckingThis && (
                                <BrandLogo
                                  variant={isDoneOnDay ? 'light' : 'dark'}
                                  size="btn"
                                  showWordmark={false}
                                />
                              )}
                              {isCheckingThis
                                ? 'Cancelar registro'
                                : isDoneOnDay
                                  ? 'Completado · Otra serie'
                                  : 'Completar'}
                            </button>
                          </div>

                          {/* Structured Dosage Strip */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-xl bg-slate-50 border border-slate-200/80 overflow-hidden">
                            <div className="px-3 py-2">
                              <p className="text-[10.5px] font-medium text-slate-500">Series</p>
                              <p className="font-mono tabular-nums text-xs sm:text-sm font-bold text-[#18181B] mt-0.5">
                                {ex.sets}
                              </p>
                            </div>
                            <div className="px-3 py-2">
                              <p className="text-[10.5px] font-medium text-slate-500">Repeticiones</p>
                              <p className="font-mono tabular-nums text-xs sm:text-sm font-bold text-[#18181B] mt-0.5">
                                {ex.reps}
                              </p>
                            </div>
                            <div className="px-3 py-2">
                              <p className="text-[10.5px] font-medium text-slate-500">Descanso</p>
                              <p className="font-mono tabular-nums text-xs sm:text-sm font-bold text-[#18181B] mt-0.5">
                                {ex.restSeconds > 0 ? `${ex.restSeconds} s` : 'Libre'}
                              </p>
                            </div>
                            <div className="px-3 py-2">
                              <p className="text-[10.5px] font-medium text-slate-500">Carga</p>
                              <p
                                className="text-xs sm:text-sm font-semibold text-[#18181B] mt-0.5 truncate"
                                title={ex.load || 'Peso corporal'}
                              >
                                {ex.load || 'Peso corporal'}
                              </p>
                            </div>
                          </div>

                          {/* Per-exercise Demonstrative Video(s) */}
                          {getExerciseVideos(ex).length > 0 && (
                            <ExerciseVideoList
                              patientId={patient.id}
                              videos={getExerciseVideos(ex)}
                              singleLabel="Ver video demostrativo"
                            />
                          )}

                          {/* Full Technical Instructions */}
                          {ex.tips && (
                            <div className="space-y-1">
                              <p className="text-[11px] font-semibold text-slate-500">
                                Indicaciones técnicas
                              </p>
                              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                                {ex.tips}
                              </p>
                            </div>
                          )}

                    {/* Precaution Note */}
                    {ex.caution && (
                      <div className="rounded-xl bg-amber-50/80 border border-amber-200 px-3.5 py-2.5 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                        <p className="text-xs text-[#92400E] leading-relaxed">
                          <span className="font-semibold">Precaución:</span> {ex.caution}
                        </p>
                      </div>
                    )}

                    {/* Logged Summary on Selected Day */}
                    {isDoneOnDay && dayLog && !isCheckingThis && (
                      <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#15803D]">
                          <BrandLogo variant="light" size="xs" showWordmark={false} />
                          Completado
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-[#15803D]">
                          {dayLog.completedSets} series · EVA {dayLog.painEva}/10 · RPE {dayLog.rpe}/10
                        </span>
                      </div>
                    )}

                    {/* Inline Completion Form inside the Day Workout Modal */}
                    {isCheckingThis && (
                      <form
                        onSubmit={handleSubmitWorkout}
                        data-testid={`inline-checkin-form-${ex.id}`}
                        className="pt-4 border-t border-slate-200 space-y-4"
                      >
                        <p className="text-xs font-semibold text-[#0F766E] inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          Registrar ejercicio · {formatShortDateEs(logTargetDate)}
                        </p>

                        {logError && (
                          <div
                            role="alert"
                            className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#B91C1C]"
                          >
                            {logError}
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label
                              htmlFor={`wo-loc-${ex.id}`}
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              Dónde entrenaste
                            </label>
                            <select
                              id={`wo-loc-${ex.id}`}
                              value={logLocation}
                              onChange={(e) => setLogLocation(e.target.value as WorkoutLocation)}
                              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                            >
                              <option value="Casa">En Casa</option>
                              <option value="Gimnasio">En Gimnasio</option>
                            </select>
                          </div>
                          <div>
                            <label
                              htmlFor={`wo-sets-${ex.id}`}
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              Series completadas
                            </label>
                            <input
                              id={`wo-sets-${ex.id}`}
                              type="number"
                              min={1}
                              max={20}
                              value={logSets}
                              onChange={(e) => setLogSets(Number(e.target.value))}
                              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl font-mono tabular-nums"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <label
                                htmlFor={`wo-pain-${ex.id}`}
                                className="text-xs font-medium text-slate-700"
                              >
                                Dolor (EVA 0–10)
                              </label>
                              <span
                                className={`font-mono tabular-nums text-xs font-bold ${painSev.colorClass}`}
                              >
                                {logPain}/10 · {painSev.label}
                              </span>
                            </div>
                            <input
                              id={`wo-pain-${ex.id}`}
                              type="range"
                              min={0}
                              max={10}
                              step={1}
                              value={logPain}
                              onChange={(e) => setLogPain(Number(e.target.value))}
                              className="w-full accent-[#0F766E] h-2 bg-slate-200 rounded-lg cursor-pointer"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <label
                                htmlFor={`wo-rpe-${ex.id}`}
                                className="text-xs font-medium text-slate-700"
                              >
                                Esfuerzo (RPE 1–10)
                              </label>
                              <span className="font-mono tabular-nums text-xs font-bold text-[#18181B]">
                                {logRpe}/10
                              </span>
                            </div>
                            <input
                              id={`wo-rpe-${ex.id}`}
                              type="range"
                              min={1}
                              max={10}
                              step={1}
                              value={logRpe}
                              onChange={(e) => setLogRpe(Number(e.target.value))}
                              className="w-full accent-[#18181B] h-2 bg-slate-200 rounded-lg cursor-pointer"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor={`wo-notes-${ex.id}`}
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Nota para tu kinesiólogo (opcional)
                          </label>
                          <textarea
                            id={`wo-notes-${ex.id}`}
                            rows={2}
                            value={logNotes}
                            onChange={(e) => setLogNotes(e.target.value)}
                            placeholder="Ej. Me sentí estable hoy, sin molestias al bajar."
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                          />
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setCheckingExercise(null);
                              setLogError(null);
                            }}
                            className="px-3.5 py-2 min-h-[42px] rounded-xl border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            data-testid={`submit-inline-checkin-${ex.id}`}
                            className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[42px] rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] transition-colors cursor-pointer"
                          >
                            <BrandLogo variant="dark" size="btn" showWordmark={false} />
                            Guardar y completar
                          </button>
                        </div>
                      </form>
                    )}
                  </article>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {/* Sticky Modal Footer */}
            <div className="px-5 sm:px-6 py-3.5 border-t border-slate-200 bg-white flex items-center justify-between gap-3 shrink-0">
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {completedScheduledCount}/{selectedDayExercises.length} completados
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsDayWorkoutOpen(false);
                  setCheckingExercise(null);
                  setLogError(null);
                }}
                className="px-4 py-2 min-h-[42px] rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
