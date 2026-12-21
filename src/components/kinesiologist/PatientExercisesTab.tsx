import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dumbbell,
  Home,
  Lock,
  Plus,
  X,
} from 'lucide-react';
import { BrandLogo } from '../BrandLogo';
import type {
  Appointment,
  ExerciseLocation,
  Patient,
  PrescribedExercise,
} from '../../types/clinical';
import {
  buildMonthlyCalendarGrid,
  formatClinicalSaveError,
  formatFullDateEs,
  formatIsoDate,
  formatMonthYearEs,
  formatShortDateEs,
  getBlockedSessionDatesForPatient,
  sanitizeScheduledDates,
  toggleExerciseScheduledDate,
  validateExerciseInput,
} from '../../utils/clinicalMath';

interface PatientExercisesTabProps {
  patient: Patient;
  exercises: PrescribedExercise[];
  appointments: Appointment[];
  onAddExercise: (
    data: Omit<PrescribedExercise, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<void>;
  onUpdateExercise: (
    exerciseId: string,
    patch: Partial<Omit<PrescribedExercise, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt' | 'updatedAt'>>,
  ) => Promise<void>;
}

const WEEKDAY_HEADERS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;

function locationChipClasses(location: ExerciseLocation): string {
  if (location === 'Casa') {
    return 'bg-teal-50 text-[#0F766E] border-teal-200/80';
  }
  if (location === 'Gimnasio') {
    return 'bg-slate-100 text-[#18181B] border-slate-200';
  }
  return 'bg-sky-50 text-[#0369A1] border-sky-200/80';
}

export function PatientExercisesTab({
  patient,
  exercises,
  appointments,
  onAddExercise,
  onUpdateExercise,
}: PatientExercisesTabProps) {
  const todayIso = useMemo(() => formatIsoDate(new Date()), []);
  const [todayYear, todayMonth] = useMemo(() => {
    const [y, m] = todayIso.split('-').map(Number);
    return [y, m - 1];
  }, [todayIso]);

  const [viewYear, setViewYear] = useState(todayYear);
  const [viewMonth, setViewMonth] = useState(todayMonth);
  const [openDayIso, setOpenDayIso] = useState<string | null>(null);

  // New exercise form state
  const [showExForm, setShowExForm] = useState(false);
  const [exTitle, setExTitle] = useState('');
  const [exLocation, setExLocation] = useState<ExerciseLocation>('Casa');
  const [exCategory, setExCategory] = useState('');
  const [exSets, setExSets] = useState('3');
  const [exReps, setExReps] = useState('12 reps');
  const [exRest, setExRest] = useState('60');
  const [exLoad, setExLoad] = useState('Peso corporal');
  const [exFreq, setExFreq] = useState('Diario');
  const [exTips, setExTips] = useState('');
  const [exCaution, setExCaution] = useState('');
  const [exError, setExError] = useState<string | null>(null);

  const activeExercises = useMemo(() => exercises.filter((ex) => ex.active), [exercises]);

  useEffect(() => {
    setOpenDayIso(null);
  }, [patient.id]);

  // Close day detail dialog on Escape
  useEffect(() => {
    if (!openDayIso) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenDayIso(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openDayIso]);

  // Dates blocked by non-cancelled kinesiology sessions for this patient
  const blockedSessionsByDate = useMemo(
    () => getBlockedSessionDatesForPatient(appointments, patient.id),
    [appointments, patient.id],
  );
  const blockedDatesSet = useMemo(
    () => new Set(blockedSessionsByDate.keys()),
    [blockedSessionsByDate],
  );

  // Clean scheduled dates per exercise (never displaying exercises on blocked session days)
  const exercisesByDate = useMemo(() => {
    const map = new Map<string, PrescribedExercise[]>();
    for (const ex of exercises) {
      if (!ex.active) continue;
      const cleanDates = sanitizeScheduledDates(ex.scheduledDates, blockedDatesSet);
      for (const iso of cleanDates) {
        const list = map.get(iso) ?? [];
        list.push(ex);
        map.set(iso, list);
      }
    }
    return map;
  }, [exercises, blockedDatesSet]);

  const calendarCells = useMemo(
    () => buildMonthlyCalendarGrid(viewYear, viewMonth),
    [viewYear, viewMonth],
  );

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
    setOpenDayIso(todayIso);
  };

  const handleToggleExerciseOnDate = async (exercise: PrescribedExercise, isoDate: string) => {
    const res = toggleExerciseScheduledDate(exercise.scheduledDates, isoDate, blockedDatesSet);
    if (res.blocked || !res.changed) return;
    await onUpdateExercise(exercise.id, { scheduledDates: res.dates });
  };

  const handleAddExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateExerciseInput({
      title: exTitle,
      category: exCategory,
      sets: Number(exSets),
      reps: exReps,
      restSeconds: Number(exRest),
      frequency: exFreq,
      tips: exTips,
      caution: exCaution,
    });
    if (err) {
      setExError(err);
      return;
    }
    setExError(null);
    try {
      await onAddExercise({
        title: exTitle.trim(),
        location: exLocation,
        category: exCategory.trim(),
        sets: Number(exSets),
        reps: exReps.trim(),
        restSeconds: Number(exRest),
        load: exLoad.trim(),
        frequency: exFreq.trim(),
        tips: exTips.trim(),
        caution: exCaution.trim(),
        scheduledDates: [],
        active: true,
      });
      setExTitle('');
      setExCategory('');
      setExTips('');
      setExCaution('');
      setShowExForm(false);
    } catch (error) {
      setExError(
        formatClinicalSaveError(error, 'No se pudo guardar el ejercicio. Intenta nuevamente.'),
      );
    }
  };

  const blockedCountInMonth = useMemo(() => {
    let count = 0;
    for (const cell of calendarCells) {
      if (cell.inCurrentMonth && blockedDatesSet.has(cell.iso)) count += 1;
    }
    return count;
  }, [calendarCells, blockedDatesSet]);

  const openDayBlockedAppts = openDayIso ? (blockedSessionsByDate.get(openDayIso) ?? []) : [];
  const isOpenDayBlocked = openDayBlockedAppts.length > 0;
  const openDayScheduledExercises = openDayIso ? (exercisesByDate.get(openDayIso) ?? []) : [];
  const openDayScheduledIds = new Set(openDayScheduledExercises.map((ex) => ex.id));
  const openDayAvailableToAdd = openDayIso
    ? activeExercises.filter((ex) => !openDayScheduledIds.has(ex.id))
    : [];

  return (
    <section className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-[#18181B]">
            Plan de ejercicios (Casa / Gym)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Toca cualquier día del calendario para ver su detalle y agendar ejercicios; los días con sesión kinésica quedan bloqueados automáticamente.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowExForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#18181B] text-white text-xs font-medium hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          {showExForm ? 'Cerrar formulario' : 'Prescribir ejercicio'}
        </button>
      </div>

      {/* Collapsible New Exercise Form */}
      {showExForm && (
        <form
          onSubmit={handleAddExercise}
          noValidate
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <h3 className="font-display text-sm font-semibold text-[#18181B]">
            Nuevo ejercicio para {patient.fullName}
          </h3>
          {exError && (
            <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#B91C1C]">
              {exError}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label htmlFor="ex-title" className="block text-xs font-medium text-slate-700 mb-1">
                Nombre del ejercicio *
              </label>
              <input
                id="ex-title"
                type="text"
                value={exTitle}
                onChange={(e) => setExTitle(e.target.value)}
                placeholder="Ej. Puente de glúteo unilateral con banda"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ex-location" className="block text-xs font-medium text-slate-700 mb-1">
                Ubicación *
              </label>
              <select
                id="ex-location"
                value={exLocation}
                onChange={(e) => setExLocation(e.target.value as ExerciseLocation)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Casa">Casa</option>
                <option value="Gimnasio">Gimnasio</option>
                <option value="Ambos">Ambos</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div>
              <label htmlFor="ex-sets" className="block text-xs font-medium text-slate-700 mb-1">
                Series *
              </label>
              <input
                id="ex-sets"
                type="number"
                min={1}
                max={20}
                value={exSets}
                onChange={(e) => setExSets(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="ex-reps" className="block text-xs font-medium text-slate-700 mb-1">
                Reps / Tiempo *
              </label>
              <input
                id="ex-reps"
                type="text"
                value={exReps}
                onChange={(e) => setExReps(e.target.value)}
                placeholder="12 reps"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ex-rest" className="block text-xs font-medium text-slate-700 mb-1">
                Descanso (seg) *
              </label>
              <input
                id="ex-rest"
                type="number"
                min={0}
                max={600}
                value={exRest}
                onChange={(e) => setExRest(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="ex-load" className="block text-xs font-medium text-slate-700 mb-1">
                Carga / Material
              </label>
              <input
                id="ex-load"
                type="text"
                value={exLoad}
                onChange={(e) => setExLoad(e.target.value)}
                placeholder="Banda roja"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ex-freq" className="block text-xs font-medium text-slate-700 mb-1">
                Frecuencia *
              </label>
              <input
                id="ex-freq"
                type="text"
                value={exFreq}
                onChange={(e) => setExFreq(e.target.value)}
                placeholder="Diario"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ex-category" className="block text-xs font-medium text-slate-700 mb-1">
                Categoría / Grupo muscular *
              </label>
              <input
                id="ex-category"
                type="text"
                value={exCategory}
                onChange={(e) => setExCategory(e.target.value)}
                placeholder="Ej. Cuádriceps / Rodilla"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ex-caution" className="block text-xs font-medium text-slate-700 mb-1">
                Señal de alerta (opcional)
              </label>
              <input
                id="ex-caution"
                type="text"
                value={exCaution}
                onChange={(e) => setExCaution(e.target.value)}
                placeholder="Ej. Detener si dolor supera EVA 4/10"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ex-tips" className="block text-xs font-medium text-slate-700 mb-1">
              Tips de ejecución para el paciente *
            </label>
            <textarea
              id="ex-tips"
              rows={2}
              value={exTips}
              onChange={(e) => setExTips(e.target.value)}
              placeholder="Explica la postura, ritmo de bajada y respiración que el paciente verá en su app."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowExForm(false)}
              className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-medium hover:bg-[#115E59]"
            >
              <BrandLogo variant="dark" size="btn" showWordmark={false} />
              Guardar y enviar a app paciente
            </button>
          </div>
        </form>
      )}

      {/* Full-Width Monthly Exercise Calendar (Blocks Kinesiology Session Days) */}
      <div
        id="exercise-calendar"
        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        {/* Calendar Top Bar */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden bg-white">
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="Mes anterior del calendario de ejercicios"
                className="p-1.5 text-slate-600 hover:bg-slate-50 hover:text-[#18181B]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goToday}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 border-x border-slate-200 hover:bg-slate-50"
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="Mes siguiente del calendario de ejercicios"
                className="p-1.5 text-slate-600 hover:bg-slate-50 hover:text-[#18181B]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <h3 className="font-display text-base font-bold text-[#18181B] tracking-tight">
              {formatMonthYearEs(viewYear, viewMonth)}
            </h3>
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 tabular-nums">
            <Lock className="w-3.5 h-3.5 text-[#B45309]" />
            {blockedCountInMonth}{' '}
            {blockedCountInMonth === 1 ? 'día bloqueado por sesión' : 'días bloqueados por sesión'}
          </span>
        </div>

        {/* Weekday Header */}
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

        {/* Monthly Day Cells */}
        <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
          {calendarCells.map((cell) => {
            const blockedAppts = blockedSessionsByDate.get(cell.iso) ?? [];
            const isBlocked = blockedAppts.length > 0;
            const isToday = cell.iso === todayIso;
            const isOpened = cell.iso === openDayIso;
            const dayExs = exercisesByDate.get(cell.iso) ?? [];

            return (
              <button
                key={cell.iso}
                type="button"
                data-date={cell.iso}
                data-blocked={isBlocked ? 'true' : 'false'}
                aria-label={`${formatFullDateEs(cell.iso)}, ${
                  isBlocked
                    ? `día bloqueado por sesión kinésica a las ${blockedAppts[0].time}`
                    : dayExs.length === 0
                      ? 'sin nada agendado'
                      : `${dayExs.length} ejercicios agendados`
                }`}
                onClick={() => setOpenDayIso(cell.iso)}
                className={`min-h-[96px] p-2.5 text-left flex flex-col justify-between transition-colors relative focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#0F766E]/40 ${
                  isBlocked
                    ? 'bg-amber-50/55 text-slate-500 hover:bg-amber-50/80'
                    : cell.inCurrentMonth
                      ? 'bg-white hover:bg-slate-50/90'
                      : 'bg-slate-50/40 text-slate-400 hover:bg-slate-50'
                } ${
                  isOpened
                    ? isBlocked
                      ? 'ring-2 ring-inset ring-amber-400'
                      : 'ring-2 ring-inset ring-[#0F766E]'
                    : ''
                }`}
              >
                {/* Day number + status indicator */}
                <div className="flex items-center justify-between gap-1 w-full">
                  <span
                    className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-xs font-semibold tabular-nums ${
                      isToday
                        ? 'bg-[#18181B] text-white'
                        : isBlocked
                          ? 'text-[#92400E]'
                          : cell.inCurrentMonth
                            ? 'text-[#18181B]'
                            : 'text-slate-400'
                    }`}
                  >
                    {cell.dayNum}
                  </span>

                  {isBlocked ? (
                    <span
                      title={`Bloqueado por sesión kinésica (${blockedAppts[0].time})`}
                      className="inline-flex items-center justify-center w-5 h-5 rounded bg-amber-100 text-[#B45309]"
                    >
                      <Lock className="w-3 h-3" />
                    </span>
                  ) : dayExs.length > 0 ? (
                    <span className="text-[10px] font-semibold text-[#0F766E] tabular-nums">
                      {dayExs.length} ej.
                    </span>
                  ) : null}
                </div>

                {/* Cell Content: Blocked Session vs Scheduled Exercises */}
                <div className="mt-1.5 space-y-1 w-full">
                  {isBlocked ? (
                    <div className="px-1.5 py-1 rounded-md bg-amber-100/80 border border-amber-200/90 text-[10px] font-medium text-[#92400E] leading-tight">
                      <p className="truncate font-semibold">Sesión kine</p>
                      <p className="tabular-nums opacity-90">{blockedAppts[0].time}</p>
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
        <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-teal-100 border border-teal-300" />
            Casa
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-slate-200 border border-slate-300" />
            Gimnasio
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-sky-100 border border-sky-300" />
            Ambos
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#92400E] font-medium">
            <Lock className="w-3 h-3 text-[#B45309]" />
            Bloqueado por sesión kinésica
          </span>
        </div>
      </div>

      {/* Detailed Day Modal */}
      {openDayIso && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="day-detail-title"
          onClick={() => setOpenDayIso(null)}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden shadow-xl"
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {openDayIso === todayIso ? 'Hoy · Detalle del día' : 'Detalle del día'}
                </p>
                <h3
                  id="day-detail-title"
                  className="font-display text-lg font-bold text-[#18181B] mt-0.5"
                >
                  {formatFullDateEs(openDayIso)}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {isOpenDayBlocked
                    ? 'Día bloqueado por sesión kinésica agendada'
                    : openDayScheduledExercises.length === 0
                      ? 'Sin nada agendado'
                      : `${openDayScheduledExercises.length} ${
                          openDayScheduledExercises.length === 1
                            ? 'ejercicio agendado'
                            : 'ejercicios agendados'
                        } para ${patient.fullName.split(' ')[0]}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpenDayIso(null)}
                aria-label="Cerrar detalle del día"
                className="p-2 rounded-lg text-slate-400 hover:text-[#18181B] hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6">
              {isOpenDayBlocked ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50/75 p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <span className="w-9 h-9 rounded-lg bg-amber-100 text-[#B45309] flex items-center justify-center shrink-0">
                      <Lock className="w-4 h-4" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-[#92400E]">
                        Día bloqueado por sesión kinésica
                      </p>
                      <p className="text-xs text-amber-900/80 mt-1 leading-relaxed">
                        Este día ya tiene una sesión agendada en la agenda clínica. No se pueden agendar ejercicios de casa ni gimnasio para evitar sobrecarga.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-3 border-t border-amber-200/70">
                    {openDayBlockedAppts.map((appt) => (
                      <div
                        key={appt.id}
                        className="bg-white border border-amber-200/80 rounded-lg p-3.5 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#18181B] inline-flex items-center gap-1.5 tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-[#0F766E]" />
                            {appt.time} · {appt.durationMinutes} min
                          </span>
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-[#92400E] text-[11px] font-semibold">
                            {appt.status}
                          </span>
                        </div>
                        <p className="text-slate-700 font-medium">
                          {appt.sessionType} ·{' '}
                          {appt.modality === 'Consulta'
                            ? 'En consulta'
                            : appt.modality === 'Domicilio'
                              ? 'A domicilio'
                              : 'Online'}
                        </p>
                        {appt.notes && (
                          <p className="text-slate-600 leading-relaxed">{appt.notes}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {/* Scheduled Exercises Detailed Section */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Ejercicios agendados este día
                    </h4>

                    {openDayScheduledExercises.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center">
                        <CalendarIcon className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                        <p className="text-sm font-semibold text-[#18181B]">
                          Sin nada agendado
                        </p>
                        <p className="text-xs text-slate-500 mt-1">
                          No hay ejercicios de casa ni gimnasio programados para el {formatShortDateEs(openDayIso)}.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {openDayScheduledExercises.map((ex) => (
                          <article
                            key={ex.id}
                            className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium ${locationChipClasses(ex.location)}`}
                                  >
                                    {ex.location === 'Casa' ? (
                                      <Home className="w-3 h-3" />
                                    ) : (
                                      <Dumbbell className="w-3 h-3" />
                                    )}
                                    {ex.location}
                                  </span>
                                  <span className="text-xs text-slate-500">
                                    {ex.category} · {ex.frequency}
                                  </span>
                                </div>
                                <h5 className="font-display text-sm font-semibold text-[#18181B]">
                                  {ex.title}
                                </h5>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleToggleExerciseOnDate(ex, openDayIso)}
                                className="px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-[#B91C1C] transition-colors shrink-0"
                              >
                                Quitar
                              </button>
                            </div>

                            <p className="text-xs font-semibold text-[#0F766E] tabular-nums">
                              {ex.sets} series × {ex.reps}
                              {ex.restSeconds > 0 ? ` · Descanso ${ex.restSeconds}s` : ''}
                              {ex.load ? ` · ${ex.load}` : ''}
                            </p>

                            <p className="text-xs text-slate-600 leading-relaxed">
                              {ex.tips}
                            </p>

                            {ex.caution && (
                              <p className="text-xs text-[#B45309] flex items-start gap-1.5 pt-1 border-t border-slate-100">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>{ex.caution}</span>
                              </p>
                            )}
                          </article>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Add Exercises to This Day */}
                  {activeExercises.length > 0 && openDayAvailableToAdd.length > 0 && (
                    <div className="space-y-2.5 pt-4 border-t border-slate-100">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Agendar ejercicio para el {formatShortDateEs(openDayIso)}
                      </h4>
                      <ul className="space-y-2">
                        {openDayAvailableToAdd.map((ex) => (
                          <li
                            key={ex.id}
                            className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50/50"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#18181B] truncate">
                                {ex.title}
                              </p>
                              <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                                {ex.location} · {ex.sets} series × {ex.reps}
                                {ex.load ? ` · ${ex.load}` : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleToggleExerciseOnDate(ex, openDayIso)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-medium hover:bg-[#115E59] transition-colors shrink-0"
                            >
                              <BrandLogo variant="dark" size="btn" showWordmark={false} />
                              Agendar
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/50 flex justify-end">
              <button
                type="button"
                onClick={() => setOpenDayIso(null)}
                className="px-4 py-2 rounded-lg bg-[#18181B] text-white text-xs font-medium hover:bg-slate-800 transition-colors"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
