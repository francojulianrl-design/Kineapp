import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Dumbbell,
  Home,
  Lightbulb,
  Stethoscope,
  X,
} from 'lucide-react';
import { useClinicalStore } from '../../context/ClinicalStoreContext';
import type { Patient, PrescribedExercise, WorkoutLocation } from '../../types/clinical';
import {
  buildExercisesByDateMap,
  buildMonthlyCalendarGrid,
  describeEvaSeverity,
  formatFullDateEs,
  formatIsoDate,
  formatMonthYearEs,
  formatShortDateEs,
  getBlockedSessionDatesForPatient,
  sanitizeScheduledDates,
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
  const todayIso = useMemo(() => formatIsoDate(new Date()), []);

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

  const blockedSessionsByDate = useMemo(
    () => getBlockedSessionDatesForPatient(appointments, patient.id),
    [appointments, patient.id],
  );
  const blockedDatesSet = useMemo(
    () => new Set(blockedSessionsByDate.keys()),
    [blockedSessionsByDate],
  );

  const exercisesByDate = useMemo(
    () => buildExercisesByDateMap(exercises, blockedDatesSet),
    [exercises, blockedDatesSet],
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

  const calendarCells = useMemo(
    () => buildMonthlyCalendarGrid(viewYear, viewMonth),
    [viewYear, viewMonth],
  );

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

  const selectedKineAppts = blockedSessionsByDate.get(selectedDateIso) ?? [];
  const selectedDayExercises = exercisesByDate.get(selectedDateIso) ?? [];
  const selectedDayLogs = logsByDate.get(selectedDateIso) ?? [];
  const selectedDayCompletedIds = useMemo(
    () => new Set(selectedDayLogs.map((l) => l.exerciseId)),
    [selectedDayLogs],
  );
  const extraSelectedDayLogs = useMemo(() => {
    const scheduledIds = new Set(selectedDayExercises.map((ex) => ex.id));
    return selectedDayLogs.filter((l) => !scheduledIds.has(l.exerciseId));
  }, [selectedDayExercises, selectedDayLogs]);

  const todaySessionAppt = blockedSessionsByDate.get(todayIso)?.[0] ?? null;
  const todayLogs = useMemo(() => logs.filter((l) => l.date === todayIso), [logs, todayIso]);
  const completedTodayIds = useMemo(() => new Set(todayLogs.map((l) => l.exerciseId)), [todayLogs]);

  const [locationFilter, setLocationFilter] = useState<'Todos' | 'Casa' | 'Gimnasio'>('Todos');
  const [expandedTipsId, setExpandedTipsId] = useState<string | null>(exercises[0]?.id ?? null);

  // Post-workout check-in modal state
  const [checkingExercise, setCheckingExercise] = useState<PrescribedExercise | null>(null);
  const [logTargetDate, setLogTargetDate] = useState<string>(todayIso);
  const [logLocation, setLogLocation] = useState<WorkoutLocation>('Casa');
  const [logPain, setLogPain] = useState(2);
  const [logRpe, setLogRpe] = useState(6);
  const [logSets, setLogSets] = useState(3);
  const [logNotes, setLogNotes] = useState('');
  const [logError, setLogError] = useState<string | null>(null);
  const [justLoggedBanner, setJustLoggedBanner] = useState<string | null>(null);

  const visibleExercises = useMemo(() => {
    return exercises.filter((ex) => {
      if (locationFilter === 'Todos') return true;
      return ex.location === locationFilter || ex.location === 'Ambos';
    });
  }, [exercises, locationFilter]);

  const openCheckIn = (ex: PrescribedExercise, targetDateIso: string = todayIso) => {
    setCheckingExercise(ex);
    setLogTargetDate(targetDateIso <= todayIso ? targetDateIso : todayIso);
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
  };

  const painSev = describeEvaSeverity(logPain);

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#18181B] tracking-tight">
            Mi Rutina
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Calendario mensual de entrenamientos en casa y gimnasio junto a tus ejercicios prescritos.
          </p>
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

      {/* Section 1: Monthly Home & Gym Exercise Calendar */}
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
            const kineAppts = blockedSessionsByDate.get(cell.iso) ?? [];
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
              ? 'Kine'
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
                  isKineDay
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
                  ) : !isKineDay && dayExs.length > 0 ? (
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

                {/* Desktop / Tablet exercise chips (sm+) */}
                <div className="hidden sm:block mt-1.5 space-y-1 w-full">
                  {isKineDay ? (
                    <div className="px-1.5 py-1 rounded-md bg-amber-100/80 border border-amber-200/90 text-[10px] font-medium text-[#92400E] leading-tight">
                      <p className="truncate font-semibold">Sesión kine</p>
                      <p className="tabular-nums opacity-90">{kineAppts[0].time}</p>
                    </div>
                  ) : (
                    <>
                      {dayExs.slice(0, 2).map((ex) => (
                        <div
                          key={ex.id}
                          className={`px-1.5 py-0.5 rounded-md border text-[10px] font-medium truncate ${locationChipClasses(ex.location)}`}
                          title={`${ex.title} (${ex.location})`}
                        >
                          {ex.title}
                        </div>
                      ))}
                      {dayExs.length > 2 && (
                        <p className="text-[10px] font-medium text-slate-500 pl-1 tabular-nums">
                          +{dayExs.length - 2} más
                        </p>
                      )}
                    </>
                  )}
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
            {selectedDayExercises.length > 0 && selectedKineAppts.length === 0 && (
              <span className="text-xs font-medium text-[#0F766E] tabular-nums">
                {selectedDayExercises.length}{' '}
                {selectedDayExercises.length === 1
                  ? 'ejercicio agendado'
                  : 'ejercicios agendados'}
              </span>
            )}
          </div>

          {selectedKineAppts.length > 0 ? (
            <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-100 text-[#B45309] flex items-center justify-center shrink-0">
                  <Stethoscope className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#92400E]">
                    Día de sesión de kinesiología
                  </p>
                  {selectedKineAppts.map((appt) => (
                    <p key={appt.id} className="text-sm font-bold text-[#18181B] mt-0.5">
                      {appt.sessionType} ·{' '}
                      <span className="font-mono tabular-nums">{appt.time}</span> ({appt.modality} ·{' '}
                      {appt.status})
                    </p>
                  ))}
                  <p className="text-xs text-[#92400E]/90 mt-1">
                    En jornadas con sesión kinésica no se agendan ejercicios extra de casa o gimnasio.
                  </p>
                </div>
              </div>
            </div>
          ) : selectedDayExercises.length === 0 && extraSelectedDayLogs.length === 0 ? (
            <div className="rounded-xl bg-white border border-slate-200/90 px-4 py-5 text-center">
              <p className="text-sm font-semibold text-[#18181B]">Sin nada agendado</p>
              <p className="text-xs text-slate-500 mt-1">
                No tienes ejercicios programados para casa o gimnasio este día.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {selectedDayExercises.map((ex) => {
                const isDoneOnDay = selectedDayCompletedIds.has(ex.id);
                const dayLog = selectedDayLogs.find((l) => l.exerciseId === ex.id);
                return (
                  <div
                    key={ex.id}
                    className={`rounded-xl bg-white border p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isDoneOnDay ? 'border-emerald-300 bg-emerald-50/20' : 'border-slate-200'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${locationChipClasses(ex.location)}`}
                        >
                          {ex.location === 'Casa' ? (
                            <Home className="w-3 h-3" />
                          ) : (
                            <Dumbbell className="w-3 h-3" />
                          )}
                          {ex.location}
                        </span>
                        <span className="text-xs text-slate-500">{ex.category}</span>
                        {isDoneOnDay && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Completado
                            {dayLog ? ` (EVA ${dayLog.painEva}/10)` : ''}
                          </span>
                        )}
                      </div>
                      <p className="font-display text-sm font-bold text-[#18181B]">{ex.title}</p>
                      <p className="font-mono tabular-nums text-xs font-semibold text-[#0F766E]">
                        {ex.sets} series × {ex.reps}
                        {ex.restSeconds > 0 ? ` · Descanso ${ex.restSeconds}s` : ''}
                        {ex.load ? ` · ${ex.load}` : ''}
                      </p>
                      {ex.tips && (
                        <p className="text-xs text-slate-600 line-clamp-2 pt-0.5">{ex.tips}</p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => openCheckIn(ex, selectedDateIso)}
                      className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        isDoneOnDay
                          ? 'bg-white border border-emerald-600 text-[#15803D] hover:bg-emerald-50'
                          : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {isDoneOnDay ? 'Registrar otra serie' : 'Completar'}
                    </button>
                  </div>
                );
              })}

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
                        <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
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

      {/* Section 2: Prescribed Routine Feed (Home & Gym) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#18181B]">
              Mi rutina prescrita
            </h2>
            <p className="text-xs text-slate-500">
              Filtra según dónde entrenes hoy y revisa los tips de tu kinesiólogo antes de empezar.
            </p>
          </div>

          <div
            role="group"
            aria-label="Filtrar rutina por lugar"
            className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl self-start"
          >
            {(
              [
                { id: 'Todos', label: 'Todos', icon: null },
                { id: 'Casa', label: 'En Casa', icon: Home },
                { id: 'Gimnasio', label: 'En Gimnasio', icon: Dumbbell },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLocationFilter(opt.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    locationFilter === opt.id
                      ? 'bg-white text-[#18181B] shadow-xs'
                      : 'text-slate-600 hover:text-[#18181B]'
                  }`}
                >
                  {Icon && <Icon className="w-3.5 h-3.5" />}
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {visibleExercises.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
            <p className="text-sm font-semibold text-[#18181B]">
              No tienes ejercicios asignados en esta categoría
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Cambia el filtro a "Todos" o consulta con tu kinesiólogo para actualizar tu pauta.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleExercises.map((ex) => {
              const isDoneToday = completedTodayIds.has(ex.id);
              const isExpanded = expandedTipsId === ex.id;

              return (
                <article
                  key={ex.id}
                  className={`bg-white border rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors ${
                    isDoneToday ? 'border-emerald-300 bg-emerald-50/20' : 'border-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-slate-500">
                          {ex.location} · {ex.category} · {ex.frequency}
                        </p>
                        <h3 className="font-display text-base font-bold text-[#18181B] mt-1">
                          {ex.title}
                        </h3>
                      </div>
                      {isDoneToday && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] shrink-0 whitespace-nowrap">
                          <CheckCircle2 className="w-4 h-4" />
                          Hecho hoy
                        </span>
                      )}
                    </div>

                    <p className="font-mono tabular-nums text-xs font-semibold text-[#0F766E] mt-2.5">
                      {ex.sets} series × {ex.reps}
                      {ex.restSeconds > 0 ? ` · Descanso ${ex.restSeconds}s` : ''}
                      {ex.load ? ` · ${ex.load}` : ''}
                    </p>

                    {(() => {
                      const cleanScheduled = sanitizeScheduledDates(
                        ex.scheduledDates,
                        blockedDatesSet,
                      );
                      const upcoming = cleanScheduled.filter((d) => d >= todayIso);
                      if (upcoming.length === 0) return null;
                      const isTodayScheduled = upcoming[0] === todayIso && !todaySessionAppt;
                      return (
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <Calendar className="w-3 h-3 text-[#0F766E] shrink-0" />
                          <span className="font-medium text-slate-600">
                            {isTodayScheduled ? 'Agendado hoy · Próximos:' : 'Días agendados:'}
                          </span>
                          {upcoming.slice(0, 4).map((iso) => (
                            <button
                              key={iso}
                              type="button"
                              onClick={() => {
                                const [y, m] = iso.split('-').map(Number);
                                setViewYear(y);
                                setViewMonth(m - 1);
                                setSelectedDateIso(iso);
                                document
                                  .querySelector('[data-testid="patient-routine-day-detail"]')
                                  ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                              }}
                              className={`px-1.5 py-0.5 rounded border tabular-nums font-medium transition-colors ${
                                iso === todayIso
                                  ? 'bg-teal-50 border-[#0F766E]/40 text-[#0F766E]'
                                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-[#0F766E]/50'
                              }`}
                            >
                              {formatShortDateEs(iso)}
                            </button>
                          ))}
                        </div>
                      );
                    })()}

                    {/* Expandable Kinesiologist Tips */}
                    <div className="mt-4 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => setExpandedTipsId(isExpanded ? null : ex.id)}
                        className="w-full flex items-center justify-between text-xs font-semibold text-[#18181B] py-1"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Lightbulb className="w-3.5 h-3.5 text-[#0F766E]" />
                          Tips del kinesiólogo y técnica
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        )}
                      </button>

                      {isExpanded && (
                        <div className="mt-2 space-y-2 text-sm text-slate-600 leading-relaxed">
                          <p>{ex.tips}</p>
                          {ex.caution && (
                            <p className="text-xs text-[#B45309] flex items-start gap-1.5 pt-1">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>{ex.caution}</span>
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => openCheckIn(ex, todayIso)}
                      className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        isDoneToday
                          ? 'bg-white border border-emerald-600 text-[#15803D] hover:bg-emerald-50'
                          : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {isDoneToday ? 'Registrar otra serie' : 'Completar ejercicio'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Post-Workout Check-in Modal */}
      {checkingExercise && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkin-title"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 p-6">
            <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4 sm:hidden" aria-hidden="true" />
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <p className="text-xs font-medium text-[#0F766E] inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Registro de entrenamiento · {formatShortDateEs(logTargetDate)}
                </p>
                <h2 id="checkin-title" className="font-display text-lg font-bold text-[#18181B] mt-0.5">
                  {checkingExercise.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCheckingExercise(null)}
                aria-label="Cerrar registro de ejercicio"
                className="p-2 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitWorkout} className="mt-5 space-y-5">
              {logError && (
                <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#B91C1C]">
                  {logError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="wo-loc" className="block text-xs font-medium text-slate-700 mb-1">
                    Dónde entrenaste
                  </label>
                  <select
                    id="wo-loc"
                    value={logLocation}
                    onChange={(e) => setLogLocation(e.target.value as WorkoutLocation)}
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="Casa">En Casa</option>
                    <option value="Gimnasio">En Gimnasio</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="wo-sets" className="block text-xs font-medium text-slate-700 mb-1">
                    Series completadas
                  </label>
                  <input
                    id="wo-sets"
                    type="number"
                    min={1}
                    max={20}
                    value={logSets}
                    onChange={(e) => setLogSets(Number(e.target.value))}
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="wo-pain" className="text-xs font-medium text-slate-700">
                    Dolor durante el ejercicio (EVA 0–10)
                  </label>
                  <span className={`font-mono tabular-nums text-xs font-bold ${painSev.colorClass}`}>
                    {logPain}/10 · {painSev.label}
                  </span>
                </div>
                <input
                  id="wo-pain"
                  type="range"
                  min={0}
                  max={10}
                  step={1}
                  value={logPain}
                  onChange={(e) => setLogPain(Number(e.target.value))}
                  className="w-full accent-[#0F766E] h-2 bg-slate-200 rounded-lg cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-slate-400 font-mono mt-1">
                  <span>0 Sin dolor</span>
                  <span>5 Moderado</span>
                  <span>10 Máximo</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="wo-rpe" className="text-xs font-medium text-slate-700">
                    Esfuerzo percibido (RPE 1–10)
                  </label>
                  <span className="font-mono tabular-nums text-xs font-bold text-[#18181B]">
                    {logRpe}/10
                  </span>
                </div>
                <input
                  id="wo-rpe"
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={logRpe}
                  onChange={(e) => setLogRpe(Number(e.target.value))}
                  className="w-full accent-[#18181B] h-2 bg-slate-200 rounded-lg cursor-pointer"
                />
              </div>

              <div>
                <label htmlFor="wo-notes" className="block text-xs font-medium text-slate-700 mb-1">
                  Nota para tu kinesiólogo (opcional)
                </label>
                <textarea
                  id="wo-notes"
                  rows={2}
                  value={logNotes}
                  onChange={(e) => setLogNotes(e.target.value)}
                  placeholder="Ej. Me sentí muy estable hoy, sin molestias al bajar."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCheckingExercise(null)}
                  className="px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-300 text-xs font-medium text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 min-h-[44px] rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] transition-colors"
                >
                  Guardar y enviar al kine
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
