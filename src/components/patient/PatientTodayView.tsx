import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Flame,
  Home,
  Lightbulb,
  X,
} from 'lucide-react';
import { useClinicalStore } from '../../context/ClinicalStoreContext';
import type { Patient, PrescribedExercise, WorkoutLocation } from '../../types/clinical';
import {
  calculateAdherencePercent,
  calculateStreakDays,
  calculateWeeklyActivity,
  describeEvaSeverity,
  formatIsoDate,
  formatShortDateEs,
  getBlockedSessionDatesForPatient,
  getDayShortFromIso,
  getNextPatientAppointment,
  sanitizeScheduledDates,
  validateWorkoutLogInput,
} from '../../utils/clinicalMath';

interface PatientTodayViewProps {
  patient: Patient;
}

export function PatientTodayView({ patient }: PatientTodayViewProps) {
  const { appointments, getExercises, getWorkoutLogs, logWorkout } = useClinicalStore();
  const todayIso = useMemo(() => formatIsoDate(new Date()), []);

  const exercises = getExercises(patient.id).filter((e) => e.active);
  const logs = getWorkoutLogs(patient.id);
  const nextAppointment = useMemo(
    () => getNextPatientAppointment(appointments, patient.id, todayIso),
    [appointments, patient.id, todayIso],
  );
  const blockedSessionsByDate = useMemo(
    () => getBlockedSessionDatesForPatient(appointments, patient.id),
    [appointments, patient.id],
  );
  const blockedDatesSet = useMemo(
    () => new Set(blockedSessionsByDate.keys()),
    [blockedSessionsByDate],
  );
  const todaySessionAppt = blockedSessionsByDate.get(todayIso)?.[0] ?? null;

  const [locationFilter, setLocationFilter] = useState<'Todos' | 'Casa' | 'Gimnasio'>('Todos');
  const [expandedTipsId, setExpandedTipsId] = useState<string | null>(exercises[0]?.id ?? null);

  // Post-workout check-in modal state
  const [checkingExercise, setCheckingExercise] = useState<PrescribedExercise | null>(null);
  const [logLocation, setLogLocation] = useState<WorkoutLocation>('Casa');
  const [logPain, setLogPain] = useState(2);
  const [logRpe, setLogRpe] = useState(6);
  const [logSets, setLogSets] = useState(3);
  const [logNotes, setLogNotes] = useState('');
  const [logError, setLogError] = useState<string | null>(null);
  const [justLoggedBanner, setJustLoggedBanner] = useState<string | null>(null);

  const todayLogs = useMemo(() => logs.filter((l) => l.date === todayIso), [logs, todayIso]);
  const completedTodayIds = useMemo(() => new Set(todayLogs.map((l) => l.exerciseId)), [todayLogs]);

  const weekly = useMemo(() => calculateWeeklyActivity(logs, todayIso), [logs, todayIso]);
  const streak = useMemo(() => calculateStreakDays(logs, todayIso), [logs, todayIso]);
  const adherence = useMemo(
    () => calculateAdherencePercent(exercises, logs, todayIso, 7),
    [exercises, logs, todayIso],
  );

  const visibleExercises = useMemo(() => {
    return exercises.filter((ex) => {
      if (locationFilter === 'Todos') return true;
      return ex.location === locationFilter || ex.location === 'Ambos';
    });
  }, [exercises, locationFilter]);

  const completedTodayCount = exercises.filter((ex) => completedTodayIds.has(ex.id)).length;
  const todayPercent =
    exercises.length > 0 ? Math.round((completedTodayCount / exercises.length) * 100) : 0;

  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - todayPercent / 100);

  const openCheckIn = (ex: PrescribedExercise) => {
    setCheckingExercise(ex);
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
      date: todayIso,
      location: logLocation,
      painEva: logPain,
      rpe: logRpe,
      completedSets: logSets,
      notes: logNotes.trim(),
    });

    const title = checkingExercise.title;
    setCheckingExercise(null);
    setJustLoggedBanner(`Registraste "${title}" (EVA ${logPain}/10 · RPE ${logRpe}/10). Tu kinesiólogo ya puede ver tu avance.`);
    window.setTimeout(() => setJustLoggedBanner(null), 5000);
  };

  const painSev = describeEvaSeverity(logPain);

  return (
    <div className="space-y-6">
      {/* Greeting & Daily Progress Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-[#18181B] text-white rounded-2xl p-6 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-teal-300">
                Fase {patient.phase}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight mt-1">
                Hola, {patient.fullName.split(' ')[0]}
              </h1>
              <p className="text-sm text-slate-300 mt-1.5 max-w-lg">
                {patient.goals || patient.diagnosis}
              </p>
            </div>

            {/* Daily Completion Ring */}
            <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
              <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="5"
                />
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke="#2DD4BF"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <span className="absolute font-mono tabular-nums text-xs font-semibold text-white">
                {todayPercent}%
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/10">
            <div>
              <p className="text-[11px] text-slate-400">Hoy</p>
              <p className="font-mono tabular-nums text-lg font-semibold mt-0.5">
                {completedTodayCount}/{exercises.length}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Racha activa</p>
              <p className="font-mono tabular-nums text-lg font-semibold text-teal-300 mt-0.5 inline-flex items-center gap-1">
                <Flame className="w-4 h-4" />
                {streak} días
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Adherencia 7d</p>
              <p className="font-mono tabular-nums text-lg font-semibold mt-0.5">{adherence}%</p>
            </div>
          </div>
        </div>

        {/* Monday–Sunday Weekly Activity Strip */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-[#18181B]">
                Tu semana de movimiento
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Semana actual (Lunes a Domingo) · Cada día con ejercicio registrado suma a tu racha.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 my-5" data-testid="patient-weekly-strip">
            {weekly.map((day) => {
              const isToday = day.iso === todayIso;
              const isFuture = day.iso > todayIso;
              const done = day.completedCount > 0;
              return (
                <div
                  key={day.iso}
                  data-day={day.dayShort}
                  className={`flex flex-col items-center py-2.5 px-1 rounded-xl border text-center ${
                    isToday
                      ? 'bg-[#18181B] text-white border-[#18181B]'
                      : done
                      ? 'bg-teal-50/70 text-[#0F766E] border-teal-200'
                      : isFuture
                      ? 'bg-white text-slate-400 border-slate-200/80'
                      : 'bg-slate-50 text-slate-500 border-slate-200'
                  }`}
                >
                  <span className="text-[11px] font-medium">{day.dayShort}</span>
                  <span className="font-mono tabular-nums text-sm font-bold mt-1">{day.dayNum}</span>
                  <span className="font-mono tabular-nums text-[10px] mt-1">
                    {done ? `${day.completedCount}✓` : '—'}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            {nextAppointment && (
              <p className="text-xs text-[#0F766E] font-medium flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Próxima cita:{' '}
                  <span className="font-mono tabular-nums font-semibold">
                    {getDayShortFromIso(nextAppointment.date)} {formatShortDateEs(nextAppointment.date)} · {nextAppointment.time}
                  </span>{' '}
                  · {nextAppointment.sessionType} ({nextAppointment.modality})
                </span>
              </p>
            )}
            <p className="text-xs text-slate-600">
              Kinesiólogo tratante: <span className="font-medium text-[#18181B]">{patient.kinesiologistName}</span>
            </p>
          </div>
        </div>
      </section>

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

      {/* Location Filter & Exercise Feed */}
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
                      const cleanScheduled = sanitizeScheduledDates(ex.scheduledDates, blockedDatesSet);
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
                            <span
                              key={iso}
                              className={`px-1.5 py-0.5 rounded border tabular-nums font-medium ${
                                iso === todayIso
                                  ? 'bg-teal-50 border-[#0F766E]/40 text-[#0F766E]'
                                  : 'bg-slate-50 border-slate-200 text-slate-600'
                              }`}
                            >
                              {formatShortDateEs(iso)}
                            </span>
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
                      onClick={() => openCheckIn(ex)}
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
                <p className="text-xs font-medium text-[#0F766E]">Registro de entrenamiento</p>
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
