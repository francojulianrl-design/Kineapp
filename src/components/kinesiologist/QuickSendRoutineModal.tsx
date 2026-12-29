import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Dumbbell,
  Loader2,
  Plus,
  Repeat,
  Send,
  UserCheck,
  Video,
  X,
} from 'lucide-react';
import type {
  ExerciseLocation,
  ExerciseScheduleMode,
  Patient,
  RoutineTimeOfDay,
  SavedRoutineExerciseItem,
} from '../../types/clinical';
import {
  ROUTINE_TIME_OF_DAY_OPTIONS,
  addDaysIso,
  formatClinicalSaveError,
  formatIsoDate,
  formatShortDateEs,
} from '../../utils/clinicalMath';
import { RoutineTimeOfDayIcon } from '../shared/RoutineTimeOfDayBadge';

export interface QuickSendRoutineSource {
  title: string;
  location: ExerciseLocation;
  timeOfDay?: RoutineTimeOfDay;
  scheduleMode?: ExerciseScheduleMode;
  sourcePatientId?: string;
  routineVideoUrl?: string;
  routineVideoId?: string;
  routineVideoName?: string;
  exercises: SavedRoutineExerciseItem[];
}

interface QuickSendRoutineModalProps {
  source: QuickSendRoutineSource;
  currentPatient: Patient;
  patients: Patient[];
  initialDate?: string;
  onClose: () => void;
  onSend: (
    targetPatientId: string,
    options: {
      routineTitle: string;
      location: ExerciseLocation;
      timeOfDay: RoutineTimeOfDay;
      scheduleMode: ExerciseScheduleMode;
      scheduledDates: string[];
      dailyStartDate: string;
    },
  ) => Promise<void>;
}

function generateWeekdayDates(startIso: string, weekdays: number[], spanDays: number): string[] {
  const result: string[] = [];
  for (let offset = 0; offset < spanDays; offset += 1) {
    const iso = addDaysIso(startIso, offset);
    const [y, m, d] = iso.split('-').map(Number);
    const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    if (weekdays.includes(wd)) result.push(iso);
  }
  return result;
}

export function QuickSendRoutineModal({
  source,
  currentPatient,
  patients,
  initialDate,
  onClose,
  onSend,
}: QuickSendRoutineModalProps) {
  const todayIso = useMemo(() => formatIsoDate(new Date()), []);
  const [targetPatientId, setTargetPatientId] = useState(currentPatient.id);
  const [routineTitle, setRoutineTitle] = useState(source.title);
  const [location, setLocation] = useState<ExerciseLocation>(source.location);
  const [timeOfDay, setTimeOfDay] = useState<RoutineTimeOfDay>(source.timeOfDay ?? 'Libre');
  const [scheduleMode, setScheduleMode] = useState<ExerciseScheduleMode>(
    initialDate ? 'dates' : (source.scheduleMode ?? 'dates'),
  );
  const [selectedDates, setSelectedDates] = useState<string[]>(
    initialDate ? [initialDate] : [todayIso],
  );
  const [dateInput, setDateInput] = useState(initialDate || todayIso);
  const [dailyStartDate, setDailyStartDate] = useState(initialDate || todayIso);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSending) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSending, onClose]);

  const sortedPatients = useMemo(
    () =>
      [...patients].sort((a, b) => {
        if (a.id === currentPatient.id) return -1;
        if (b.id === currentPatient.id) return 1;
        return a.fullName.localeCompare(b.fullName, 'es');
      }),
    [patients, currentPatient.id],
  );

  const hasCloudMp4 = useMemo(
    () =>
      Boolean(source.routineVideoId) ||
      source.exercises.some((ex) => (ex.videos ?? []).some((v) => Boolean(v.videoId))),
    [source],
  );

  const totalVideosCount = useMemo(() => {
    let count = source.routineVideoUrl || source.routineVideoId ? 1 : 0;
    for (const ex of source.exercises) {
      count += (ex.videos ?? []).length;
    }
    return count;
  }, [source]);

  const isCrossPatientMp4 =
    hasCloudMp4 && Boolean(source.sourcePatientId) && source.sourcePatientId !== targetPatientId;

  const addDate = (iso: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
    setSelectedDates((prev) => Array.from(new Set([...prev, iso])).sort());
  };

  const removeDate = (iso: string) => {
    setSelectedDates((prev) => prev.filter((d) => d !== iso));
  };

  const applyPreset = (preset: 'today' | 'tomorrow' | 'mwf2w' | 'tts2w') => {
    if (preset === 'today') {
      addDate(todayIso);
      return;
    }
    if (preset === 'tomorrow') {
      addDate(addDaysIso(todayIso, 1));
      return;
    }
    const weekdays = preset === 'mwf2w' ? [1, 3, 5] : [2, 4, 6];
    const dates = generateWeekdayDates(todayIso, weekdays, 14);
    setSelectedDates((prev) => Array.from(new Set([...prev, ...dates])).sort());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSending) return;

    const cleanTitle = routineTitle.trim() || `Rutina ${location}`;
    if (cleanTitle.length < 2) {
      setError('Ingresa un nombre válido para la rutina.');
      return;
    }
    if (scheduleMode === 'dates' && selectedDates.length === 0) {
      setError('Selecciona al menos un día o elige "Rutina diaria".');
      return;
    }

    setError(null);
    setIsSending(true);
    try {
      await onSend(targetPatientId, {
        routineTitle: cleanTitle,
        location,
        timeOfDay,
        scheduleMode,
        scheduledDates: scheduleMode === 'dates' ? selectedDates : [],
        dailyStartDate:
          scheduleMode === 'daily'
            ? /^\d{4}-\d{2}-\d{2}$/.test(dailyStartDate)
              ? dailyStartDate
              : todayIso
            : todayIso,
      });
      onClose();
    } catch (err) {
      setError(formatClinicalSaveError(err, 'No se pudo enviar la rutina. Intenta nuevamente.'));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-send-title"
      onClick={() => {
        if (!isSending) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0F766E]">
              Envío rápido de entrenamiento
            </p>
            <h3
              id="quick-send-title"
              className="font-display text-base font-bold text-[#18181B] mt-0.5"
            >
              Enviar rutina prescrita
            </h3>
          </div>
          <button
            type="button"
            disabled={isSending}
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="p-1.5 rounded-lg text-slate-400 hover:text-[#18181B] hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Summary chip bar */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Dumbbell className="w-4 h-4 text-[#0F766E] shrink-0" />
              <span className="font-semibold text-[#18181B] tabular-nums">
                {source.exercises.length}{' '}
                {source.exercises.length === 1 ? 'ejercicio incluido' : 'ejercicios incluidos'}
              </span>
            </div>
            {totalVideosCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-[11px] font-semibold text-[#0F766E] tabular-nums">
                <Video className="w-3 h-3" />
                {totalVideosCount} {totalVideosCount === 1 ? 'video' : 'videos'}
              </span>
            )}
            <p className="w-full text-[11px] text-slate-500 truncate">
              {source.exercises.map((ex) => ex.title).join(' · ')}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-[#B91C1C]"
            >
              {error}
            </div>
          )}

          {/* Target Patient */}
          <div>
            <label
              htmlFor="quick-send-patient"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Enviar a paciente *
            </label>
            <div className="relative">
              <select
                id="quick-send-patient"
                value={targetPatientId}
                onChange={(e) => setTargetPatientId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {sortedPatients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName}
                    {p.id === currentPatient.id ? ' (Paciente actual)' : ''}
                  </option>
                ))}
              </select>
            </div>
            {isCrossPatientMp4 && (
              <p className="text-[11px] text-[#0F766E] mt-1 flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                Los archivos MP4 adjuntos se copiarán automáticamente a la ficha del paciente seleccionado.
              </p>
            )}
          </div>

          {/* Title & Location */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="quick-send-routine-title"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Nombre de la rutina
              </label>
              <input
                id="quick-send-routine-title"
                type="text"
                value={routineTitle}
                maxLength={120}
                onChange={(e) => setRoutineTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label
                htmlFor="quick-send-location"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Lugar
              </label>
              <select
                id="quick-send-location"
                value={location}
                onChange={(e) => setLocation(e.target.value as ExerciseLocation)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Casa">Casa</option>
                <option value="Gimnasio">Gimnasio</option>
                <option value="Ambos">Ambos</option>
              </select>
            </div>
          </div>

          {/* Momento del día */}
          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-1.5">
              Momento del día
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {ROUTINE_TIME_OF_DAY_OPTIONS.map((opt) => {
                const active = timeOfDay === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setTimeOfDay(opt)}
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? opt === 'Mañana'
                          ? 'bg-amber-50 border-amber-400 text-[#B45309]'
                          : opt === 'Tarde'
                            ? 'bg-sky-50 border-sky-400 text-[#0369A1]'
                            : opt === 'Noche'
                              ? 'bg-indigo-50 border-indigo-400 text-[#3730A3]'
                              : 'bg-[#18181B] border-[#18181B] text-white'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <RoutineTimeOfDayIcon timeOfDay={opt} className="w-3.5 h-3.5 shrink-0" />
                    <span>{opt === 'Libre' ? 'Cualquier hora' : opt}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Schedule Mode */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#18181B]">Cuándo realizarla *</span>
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setScheduleMode('dates')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                    scheduleMode === 'dates'
                      ? 'bg-[#18181B] text-white'
                      : 'text-slate-600 hover:text-[#18181B]'
                  }`}
                >
                  <CalendarIcon className="w-3.5 h-3.5" />
                  Día(s)
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleMode('daily')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                    scheduleMode === 'daily'
                      ? 'bg-[#0F766E] text-white'
                      : 'text-slate-600 hover:text-[#18181B]'
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5" />
                  Diaria
                </button>
              </div>
            </div>

            {scheduleMode === 'daily' ? (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <div>
                  <label
                    htmlFor="quick-send-daily-start"
                    className="block text-[11px] font-medium text-slate-600 mb-1"
                  >
                    Activa todos los días desde
                  </label>
                  <input
                    id="quick-send-daily-start"
                    type="date"
                    value={dailyStartDate}
                    onChange={(e) => setDailyStartDate(e.target.value)}
                    className="px-3 py-1.5 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <p className="text-[11px] text-slate-600 sm:pt-4">
                  Aparecerá todos los días en la app del paciente desde esta fecha.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-end gap-2">
                  <input
                    type="date"
                    value={dateInput}
                    onChange={(e) => setDateInput(e.target.value)}
                    className="px-2.5 py-1.5 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => addDate(dateInput)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Agregar
                  </button>
                  <div className="flex flex-wrap gap-1 sm:ml-auto">
                    <button
                      type="button"
                      onClick={() => applyPreset('today')}
                      className="px-2 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      + Hoy
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset('tomorrow')}
                      className="px-2 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      + Mañana
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset('mwf2w')}
                      className="px-2 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      + L·M·V
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset('tts2w')}
                      className="px-2 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      + M·J·S
                    </button>
                  </div>
                </div>

                {selectedDates.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedDates.map((iso) => (
                      <span
                        key={iso}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-[11px] font-medium text-[#0F766E]"
                      >
                        {formatShortDateEs(iso)}
                        <button
                          type="button"
                          onClick={() => removeDate(iso)}
                          aria-label={`Quitar ${iso}`}
                          className="hover:text-[#B91C1C] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                    {selectedDates.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setSelectedDates([])}
                        className="text-[11px] text-slate-500 hover:text-[#B91C1C] px-1 cursor-pointer"
                      >
                        Limpiar
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Agrega al menos un día para enviar esta rutina.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/50 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={isSending}
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isSending}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] disabled:opacity-50 cursor-pointer"
          >
            {isSending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            {isSending ? 'Enviando rutina...' : 'Enviar rutina ahora'}
          </button>
        </div>
      </form>
    </div>
  );
}
