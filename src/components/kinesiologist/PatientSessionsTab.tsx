import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Check, Clock, Dumbbell, Flame, Plus, Sparkles, Trash2 } from 'lucide-react';
import { BrandLogo } from '../BrandLogo';
import { EXERCISE_TEMPLATES } from '../../data/exerciseTemplates';
import type {
  AppointmentModality,
  ClinicalEvolution,
  DailyCheckIn,
  Patient,
  PrescribedExercise,
  SessionExerciseEntry,
  WorkoutLog,
} from '../../types/clinical';
import {
  DEFAULT_PLAN_SESSIONS,
  SESSION_THERAPY_OPTIONS,
  calculateInternalLoadAu,
  describeEvaSeverity,
  describeInternalLoadZone,
  formatClinicalSaveError,
  formatIsoDate,
  formatShortDateEs,
  getEffectiveRpeForDate,
  validateEvolutionInput,
} from '../../utils/clinicalMath';

interface PatientSessionsTabProps {
  patient: Patient;
  evolutions: ClinicalEvolution[];
  prescribedExercises: PrescribedExercise[];
  dailyCheckIns?: DailyCheckIn[];
  workoutLogs?: WorkoutLog[];
  onAddSession: (
    data: Omit<ClinicalEvolution, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>,
  ) => Promise<void>;
  onDeleteSession: (evolutionId: string) => Promise<void>;
}

interface ExerciseFormRow {
  id: string;
  name: string;
  sets: string;
  reps: string;
  load: string;
  notes: string;
}

function makeRowId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function createExerciseRow(initial?: Partial<Omit<ExerciseFormRow, 'id'>>): ExerciseFormRow {
  return {
    id: makeRowId('sex'),
    name: initial?.name ?? '',
    sets: initial?.sets ?? '3',
    reps: initial?.reps ?? '12 reps',
    load: initial?.load ?? '',
    notes: initial?.notes ?? '',
  };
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

export function PatientSessionsTab({
  patient,
  evolutions,
  prescribedExercises,
  dailyCheckIns = [],
  workoutLogs = [],
  onAddSession,
  onDeleteSession,
}: PatientSessionsTabProps) {
  const todayIso = useMemo(() => formatIsoDate(new Date()), []);
  const planTotal = patient.planTotalSessions ?? DEFAULT_PLAN_SESSIONS;

  const sortedSessions = useMemo(
    () =>
      [...evolutions].sort(
        (a, b) => b.date.localeCompare(a.date) || b.sessionNumber - a.sessionNumber,
      ),
    [evolutions],
  );

  const nextSessionNumber = useMemo(
    () => (evolutions.length > 0 ? Math.max(...evolutions.map((e) => e.sessionNumber)) + 1 : 1),
    [evolutions],
  );

  const [showForm, setShowForm] = useState(false);
  const [date, setDate] = useState(todayIso);
  const [sessionNumber, setSessionNumber] = useState(String(nextSessionNumber));
  const [modality, setModality] = useState<AppointmentModality>('Consulta');
  const [workDurationMinutes, setWorkDurationMinutes] = useState('45');
  const [painEva, setPainEva] = useState('2');
  const [therapiesUsed, setTherapiesUsed] = useState<string[]>([]);
  const [customTherapy, setCustomTherapy] = useState('');
  const [exerciseRows, setExerciseRows] = useState<ExerciseFormRow[]>([]);
  const [mobilityNotes, setMobilityNotes] = useState('');
  const [treatmentPerformed, setTreatmentPerformed] = useState('');
  const [nextPlan, setNextPlan] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const formDateRpe = useMemo(
    () => getEffectiveRpeForDate(dailyCheckIns, workoutLogs, date),
    [dailyCheckIns, workoutLogs, date],
  );
  const parsedFormDuration = useMemo(() => {
    const trimmed = workDurationMinutes.trim();
    if (!trimmed) return undefined;
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : undefined;
  }, [workDurationMinutes]);
  const formPreviewLoadAu = useMemo(
    () => calculateInternalLoadAu(formDateRpe, parsedFormDuration),
    [formDateRpe, parsedFormDuration],
  );
  const formPreviewZone = useMemo(
    () => (formPreviewLoadAu !== null ? describeInternalLoadZone(formPreviewLoadAu) : null),
    [formPreviewLoadAu],
  );

  useEffect(() => {
    setShowForm(false);
    setDate(todayIso);
    setSessionNumber(String(nextSessionNumber));
    setModality('Consulta');
    setWorkDurationMinutes('45');
    setPainEva('2');
    setTherapiesUsed([]);
    setCustomTherapy('');
    setExerciseRows([]);
    setMobilityNotes('');
    setTreatmentPerformed('');
    setNextPlan('');
    setFormError(null);
  }, [patient.id, todayIso, nextSessionNumber]);

  const openNewForm = () => {
    setDate(todayIso);
    setSessionNumber(String(nextSessionNumber));
    setModality('Consulta');
    setWorkDurationMinutes('45');
    setPainEva('2');
    setTherapiesUsed([]);
    setCustomTherapy('');
    setExerciseRows([]);
    setMobilityNotes('');
    setTreatmentPerformed('');
    setNextPlan('');
    setFormError(null);
    setShowForm(true);
  };

  const toggleTherapy = (therapy: string) => {
    setTherapiesUsed((prev) =>
      prev.includes(therapy) ? prev.filter((item) => item !== therapy) : [...prev, therapy],
    );
  };

  const handleAddCustomTherapy = () => {
    const trimmed = customTherapy.trim();
    if (!trimmed) return;
    if (!therapiesUsed.includes(trimmed) && therapiesUsed.length < 20) {
      setTherapiesUsed((prev) => [...prev, trimmed]);
    }
    setCustomTherapy('');
  };

  const handleQuickAddExercise = (encodedValue: string) => {
    if (!encodedValue || exerciseRows.length >= 30) return;
    const [source, id] = encodedValue.split('::');
    if (source === 'prescribed') {
      const found = prescribedExercises.find((ex) => ex.id === id);
      if (found) {
        setExerciseRows((prev) => [
          ...prev,
          createExerciseRow({
            name: found.title,
            sets: String(found.sets),
            reps: found.reps,
            load: found.load ?? '',
          }),
        ]);
      }
    } else if (source === 'template') {
      const found = EXERCISE_TEMPLATES.find((tpl) => tpl.id === id);
      if (found) {
        setExerciseRows((prev) => [
          ...prev,
          createExerciseRow({
            name: found.title,
            sets: String(found.sets),
            reps: found.reps,
            load: found.load,
          }),
        ]);
      }
    }
  };

  const updateExerciseRow = (id: string, patch: Partial<ExerciseFormRow>) => {
    setExerciseRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const removeExerciseRow = (id: string) => {
    setExerciseRows((prev) => prev.filter((row) => row.id !== id));
  };

  const customTherapiesSelected = therapiesUsed.filter(
    (t) => !SESSION_THERAPY_OPTIONS.includes(t),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedExercises: SessionExerciseEntry[] = exerciseRows.map((row) => ({
      id: row.id,
      name: row.name.trim(),
      sets: row.sets.trim() || undefined,
      reps: row.reps.trim() || undefined,
      load: row.load.trim() || undefined,
      notes: row.notes.trim() || undefined,
    }));

    const cleanedTherapies = therapiesUsed.map((t) => t.trim()).filter(Boolean);

    const durationVal = workDurationMinutes.trim()
      ? Number(workDurationMinutes.trim().replace(',', '.'))
      : undefined;
    const painEvaVal = Number(painEva.trim().replace(',', '.'));
    const sessionNumVal = Number(sessionNumber.trim().replace(',', '.'));

    const err = validateEvolutionInput({
      date,
      sessionNumber: sessionNumVal,
      workDurationMinutes: durationVal,
      painEva: painEvaVal,
      therapiesUsed: cleanedTherapies,
      exercisesPerformed: cleanedExercises,
      mobilityNotes,
      treatmentPerformed,
      nextPlan,
    });

    if (err) {
      setFormError(err);
      return;
    }

    setFormError(null);
    setIsSaving(true);
    try {
      await onAddSession({
        date,
        sessionNumber: Math.round(sessionNumVal),
        modality,
        workDurationMinutes: durationVal !== undefined ? Math.round(durationVal) : undefined,
        painEva: painEvaVal,
        therapiesUsed: cleanedTherapies.length > 0 ? cleanedTherapies : undefined,
        exercisesPerformed: cleanedExercises.length > 0 ? cleanedExercises : undefined,
        mobilityNotes: mobilityNotes.trim(),
        treatmentPerformed: treatmentPerformed.trim(),
        nextPlan: nextPlan.trim() || undefined,
      });
      setShowForm(false);
    } catch (error) {
      setFormError(
        formatClinicalSaveError(error, 'No se pudo guardar la sesión clínica. Intenta nuevamente.'),
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-[#18181B]">
            Registro de sesiones
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Documenta sesión a sesión las terapias aplicadas, los ejercicios realizados, dolor EVA y plan próximo.
          </p>
        </div>
        <button
          type="button"
          onClick={() => (showForm ? setShowForm(false) : openNewForm())}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#18181B] text-white text-xs font-medium hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          {showForm ? 'Cerrar formulario' : 'Registrar sesión'}
        </button>
      </div>

      {/* Create Session Log Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#18181B]">
                Nueva sesión clínica — {patient.fullName}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Selecciona las terapias utilizadas y agrega los ejercicios ejecutados durante la atención.
              </p>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              Plan de {planTotal} sesiones
            </span>
          </div>

          {formError && (
            <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#B91C1C]">
              {formError}
            </div>
          )}

          {/* Session Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label htmlFor="sess-date" className="block text-xs font-medium text-slate-700 mb-1">
                Fecha *
              </label>
              <input
                id="sess-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="sess-num" className="block text-xs font-medium text-slate-700 mb-1">
                N° Sesión *
              </label>
              <input
                id="sess-num"
                type="number"
                min={1}
                max={500}
                value={sessionNumber}
                onChange={(e) => setSessionNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="sess-duration" className="block text-xs font-medium text-slate-700 mb-1">
                Tiempo de trabajo (min) *
              </label>
              <input
                id="sess-duration"
                data-testid="sess-work-duration-input"
                type="number"
                min={5}
                max={240}
                step={5}
                value={workDurationMinutes}
                onChange={(e) => setWorkDurationMinutes(e.target.value)}
                placeholder="Ej. 45"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="sess-modality" className="block text-xs font-medium text-slate-700 mb-1">
                Modalidad
              </label>
              <select
                id="sess-modality"
                value={modality}
                onChange={(e) => setModality(e.target.value as AppointmentModality)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="Consulta">En consulta</option>
                <option value="Domicilio">A domicilio</option>
                <option value="Online">Online</option>
              </select>
            </div>
            <div>
              <label htmlFor="sess-pain" className="block text-xs font-medium text-slate-700 mb-1">
                Dolor EVA (0–10) *
              </label>
              <input
                id="sess-pain"
                type="number"
                min={0}
                max={10}
                value={painEva}
                onChange={(e) => setPainEva(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
          </div>

          {/* Live Automatic Internal Load Preview (Foster sRPE = RPE × min) */}
          <div className="rounded-xl bg-amber-50/70 border border-amber-200/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-white border border-amber-200 text-[#B45309] flex items-center justify-center shrink-0">
                <Flame className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#92400E]">
                  Carga interna automática de la sesión
                </p>
                {formPreviewLoadAu !== null && formPreviewZone && formDateRpe !== null && parsedFormDuration ? (
                  <p className="text-xs text-slate-700 mt-0.5 font-mono tabular-nums">
                    RPE <span className="font-bold text-[#18181B]">{formDateRpe}/10</span> ×{' '}
                    <span className="font-bold text-[#18181B]">{Math.round(parsedFormDuration)} min</span> ={' '}
                    <span className="font-bold text-[#92400E]">{formPreviewLoadAu} UA</span>
                  </p>
                ) : (
                  <p className="text-xs text-slate-600 mt-0.5">
                    {parsedFormDuration && parsedFormDuration >= 5
                      ? `Tiempo ingresado: ${Math.round(parsedFormDuration)} min · Se calculará automáticamente al registrar el RPE del paciente (${formatShortDateEs(date)}).`
                      : 'Ingresa el tiempo de trabajo en minutos para calcular la carga interna (RPE × min).'}
                  </p>
                )}
              </div>
            </div>
            {formPreviewLoadAu !== null && formPreviewZone && (
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono tabular-nums text-lg font-bold text-[#18181B]">
                  {formPreviewLoadAu} UA
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-lg border text-xs font-semibold ${loadZoneBadgeClasses(formPreviewZone.tone)}`}
                >
                  {formPreviewZone.label}
                </span>
              </div>
            )}
          </div>

          {/* 1. Terapias utilizadas */}
          <fieldset className="space-y-3 pt-4 border-t border-slate-100">
            <legend className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Terapia utilizada en sesión
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {SESSION_THERAPY_OPTIONS.map((therapy) => {
                const selected = therapiesUsed.includes(therapy);
                return (
                  <button
                    key={therapy}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleTherapy(therapy)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors ${
                      selected
                        ? 'bg-teal-50/70 border-[#0F766E] text-[#0F766E]'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                        selected
                          ? 'bg-[#0F766E] border-[#0F766E] text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" />}
                    </span>
                    <span className="leading-snug">{therapy}</span>
                  </button>
                );
              })}
            </div>

            {customTherapiesSelected.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {customTherapiesSelected.map((ct) => (
                  <button
                    key={ct}
                    type="button"
                    onClick={() => toggleTherapy(ct)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#0F766E] bg-teal-50/70 text-xs font-medium text-[#0F766E] hover:bg-red-50 hover:border-red-300 hover:text-[#B91C1C]"
                    title="Quitar terapia"
                  >
                    <span>{ct}</span>
                    <span aria-hidden="true">×</span>
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <label htmlFor="sess-custom-therapy" className="sr-only">
                Agregar otra terapia
              </label>
              <input
                id="sess-custom-therapy"
                type="text"
                value={customTherapy}
                onChange={(e) => setCustomTherapy(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomTherapy();
                  }
                }}
                placeholder="Otra terapia (ej. Ondas de choque, Vendaje funcional, Drenaje linfático...)"
                className="flex-1 min-w-[240px] px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={handleAddCustomTherapy}
                disabled={!customTherapy.trim() || therapiesUsed.length >= 20}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-[#18181B] hover:bg-slate-50 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar terapia
              </button>
            </div>
          </fieldset>

          {/* 2. Ejercicios realizados en sesión */}
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Ejercicios realizados en la sesión
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="sess-ex-preset" className="sr-only">
                  Agregar ejercicio desde el plan o biblioteca
                </label>
                <select
                  id="sess-ex-preset"
                  value=""
                  disabled={exerciseRows.length >= 30}
                  onChange={(e) => {
                    if (e.target.value) {
                      handleQuickAddExercise(e.target.value);
                    }
                  }}
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 disabled:opacity-50 max-w-xs"
                >
                  <option value="">+ Elegir del plan o biblioteca...</option>
                  {prescribedExercises.length > 0 && (
                    <optgroup label="Plan prescrito del paciente">
                      {prescribedExercises.map((ex) => (
                        <option key={ex.id} value={`prescribed::${ex.id}`}>
                          {ex.title}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="Biblioteca de ejercicios">
                    {EXERCISE_TEMPLATES.map((tpl) => (
                      <option key={tpl.id} value={`template::${tpl.id}`}>
                        {tpl.title}
                      </option>
                    ))}
                  </optgroup>
                </select>
                <button
                  type="button"
                  disabled={exerciseRows.length >= 30}
                  onClick={() => setExerciseRows((prev) => [...prev, createExerciseRow()])}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-[#18181B] hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Agregar ejercicio
                </button>
              </div>
            </div>

            {exerciseRows.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/50 p-4 text-center">
                <p className="text-xs text-slate-500">
                  Elige ejercicios del plan del paciente o agrega uno manualmente para registrar series, repeticiones y carga trabajada.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {exerciseRows.map((row, idx) => (
                  <div
                    key={row.id}
                    className="bg-slate-50/70 border border-slate-200 rounded-lg p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#0F766E] tabular-nums">
                        Ejercicio #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeExerciseRow(row.id)}
                        aria-label={`Quitar ejercicio ${idx + 1}`}
                        className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#B91C1C]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Quitar
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
                      <div className="lg:col-span-4">
                        <label
                          htmlFor={`sess-ex-name-${idx}`}
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Nombre del ejercicio *
                        </label>
                        <input
                          id={`sess-ex-name-${idx}`}
                          type="text"
                          value={row.name}
                          onChange={(e) => updateExerciseRow(row.id, { name: e.target.value })}
                          placeholder="Ej. Prensa unilateral, Puente glúteo..."
                          className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="lg:col-span-2">
                        <label
                          htmlFor={`sess-ex-sets-${idx}`}
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Series
                        </label>
                        <input
                          id={`sess-ex-sets-${idx}`}
                          type="text"
                          value={row.sets}
                          onChange={(e) => updateExerciseRow(row.id, { sets: e.target.value })}
                          placeholder="Ej. 3"
                          className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg tabular-nums"
                        />
                      </div>
                      <div className="lg:col-span-2">
                        <label
                          htmlFor={`sess-ex-reps-${idx}`}
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Reps / Tiempo
                        </label>
                        <input
                          id={`sess-ex-reps-${idx}`}
                          type="text"
                          value={row.reps}
                          onChange={(e) => updateExerciseRow(row.id, { reps: e.target.value })}
                          placeholder="Ej. 12 reps / 40 seg"
                          className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg tabular-nums"
                        />
                      </div>
                      <div className="lg:col-span-2">
                        <label
                          htmlFor={`sess-ex-load-${idx}`}
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Carga / Banda
                        </label>
                        <input
                          id={`sess-ex-load-${idx}`}
                          type="text"
                          value={row.load}
                          onChange={(e) => updateExerciseRow(row.id, { load: e.target.value })}
                          placeholder="Ej. 35 kg / Banda roja"
                          className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="lg:col-span-2">
                        <label
                          htmlFor={`sess-ex-notes-${idx}`}
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Nota técnica
                        </label>
                        <input
                          id={`sess-ex-notes-${idx}`}
                          type="text"
                          value={row.notes}
                          onChange={(e) => updateExerciseRow(row.id, { notes: e.target.value })}
                          placeholder="Sin dolor / buen control"
                          className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3. Evolución clínica y próximo paso */}
          <div className="space-y-4 pt-4 border-t border-slate-100">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sess-mobility" className="block text-xs font-medium text-slate-700 mb-1">
                  Respuesta del paciente y movilidad observada
                </label>
                <textarea
                  id="sess-mobility"
                  rows={2}
                  value={mobilityNotes}
                  onChange={(e) => setMobilityNotes(e.target.value)}
                  placeholder="Ej. Disminución de rigidez matutina, buena tolerancia a carga unilateral."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="sess-treatment" className="block text-xs font-medium text-slate-700 mb-1">
                  Observaciones de la terapia / sesión
                </label>
                <textarea
                  id="sess-treatment"
                  rows={2}
                  value={treatmentPerformed}
                  onChange={(e) => setTreatmentPerformed(e.target.value)}
                  placeholder="Detalles adicionales de parámetros, técnica manual o tolerancia."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label htmlFor="sess-next-plan" className="block text-xs font-medium text-slate-700 mb-1">
                Plan para la próxima sesión
              </label>
              <input
                id="sess-next-plan"
                type="text"
                value={nextPlan}
                onChange={(e) => setNextPlan(e.target.value)}
                placeholder="Ej. Progresar carga en prensa a 40 kg si EVA <= 2."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-medium hover:bg-[#115E59] disabled:opacity-60"
            >
              <BrandLogo variant="dark" size="btn" showWordmark={false} />
              {isSaving ? 'Guardando...' : 'Guardar sesión'}
            </button>
          </div>
        </form>
      )}

      {/* Sessions History List */}
      {sortedSessions.length === 0 ? (
        !showForm && (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="text-sm font-medium text-[#18181B]">
              Aún no hay sesiones registradas
            </p>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Registra las terapias aplicadas y los ejercicios realizados en cada sesión para llevar la evolución completa.
            </p>
            <button
              type="button"
              onClick={openNewForm}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-medium hover:bg-[#115E59]"
            >
              <Plus className="w-3.5 h-3.5" />
              Registrar primera sesión
            </button>
          </div>
        )
      ) : (
        <div className="space-y-4">
          {sortedSessions.map((evo) => {
            const sev = describeEvaSeverity(evo.painEva);
            const modText = modalityLabel(evo.modality);
            const therapies = evo.therapiesUsed ?? [];
            const exercises = evo.exercisesPerformed ?? [];
            const sessionRpe = getEffectiveRpeForDate(dailyCheckIns, workoutLogs, evo.date);
            const sessionLoadAu = calculateInternalLoadAu(sessionRpe, evo.workDurationMinutes);
            const sessionLoadZone =
              sessionLoadAu !== null ? describeInternalLoadZone(sessionLoadAu) : null;

            return (
              <article
                key={evo.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
              >
                {/* Session Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                    <span className="font-semibold text-[#18181B] text-sm">
                      Sesión #{evo.sessionNumber}
                    </span>
                    <span className="text-slate-400">de {planTotal}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {formatShortDateEs(evo.date)}
                    </span>
                    {modText && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-600 font-medium">{modText}</span>
                      </>
                    )}
                    {typeof evo.workDurationMinutes === 'number' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#0F766E] font-semibold">
                          <Clock className="w-3.5 h-3.5" />
                          {evo.workDurationMinutes} min
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    {sessionLoadAu !== null && sessionLoadZone && sessionRpe !== null && (
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border font-mono tabular-nums text-xs font-bold ${loadZoneBadgeClasses(sessionLoadZone.tone)}`}
                        title={`Carga interna = RPE ${sessionRpe}/10 × ${evo.workDurationMinutes} min`}
                      >
                        <Flame className="w-3.5 h-3.5" />
                        {sessionLoadAu} UA · {sessionLoadZone.label}
                      </span>
                    )}
                    <span className={`tabular-nums text-xs font-semibold ${sev.colorClass}`}>
                      EVA {evo.painEva}/10 · {sev.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => void onDeleteSession(evo.id)}
                      aria-label={`Eliminar sesión ${evo.sessionNumber}`}
                      className="text-slate-400 hover:text-[#B91C1C] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Therapies Applied */}
                {therapies.length > 0 && (
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 mb-2">
                      <Sparkles className="w-3.5 h-3.5 text-[#0F766E]" />
                      Terapia utilizada
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {therapies.map((therapy) => (
                        <span
                          key={therapy}
                          className="inline-flex items-center px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
                        >
                          {therapy}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Exercises Performed */}
                {exercises.length > 0 && (
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 mb-2">
                      <Dumbbell className="w-3.5 h-3.5 text-[#0F766E]" />
                      Ejercicios realizados ({exercises.length})
                    </p>
                    <div className="border border-slate-200/80 rounded-lg overflow-hidden">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-medium text-slate-500">
                            <th className="py-2 px-3">Ejercicio</th>
                            <th className="py-2 px-3">Series × Reps</th>
                            <th className="py-2 px-3">Carga</th>
                            <th className="py-2 px-3 hidden sm:table-cell">Observación</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {exercises.map((ex) => {
                            const dosage =
                              ex.sets && ex.reps
                                ? `${ex.sets} × ${ex.reps}`
                                : ex.sets
                                  ? `${ex.sets} series`
                                  : ex.reps || '—';
                            return (
                              <tr key={ex.id}>
                                <td className="py-2 px-3 font-medium text-[#18181B]">
                                  {ex.name}
                                  {ex.notes && (
                                    <p className="text-[11px] font-normal text-slate-500 sm:hidden mt-0.5">
                                      {ex.notes}
                                    </p>
                                  )}
                                </td>
                                <td className="py-2 px-3 tabular-nums text-slate-700 whitespace-nowrap">
                                  {dosage}
                                </td>
                                <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                                  {ex.load || '—'}
                                </td>
                                <td className="py-2 px-3 text-slate-500 hidden sm:table-cell">
                                  {ex.notes || '—'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Clinical Findings & Treatment Notes */}
                {(evo.mobilityNotes || evo.treatmentPerformed) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    {evo.mobilityNotes && (
                      <div>
                        <p className="text-xs font-medium text-slate-500 mb-1">
                          Respuesta y movilidad
                        </p>
                        <p className="text-slate-700 leading-relaxed">{evo.mobilityNotes}</p>
                      </div>
                    )}
                    {evo.treatmentPerformed && (
                      <div>
                        <p className="text-xs font-medium text-slate-500 mb-1">
                          Observaciones de la sesión
                        </p>
                        <p className="text-slate-700 leading-relaxed">{evo.treatmentPerformed}</p>
                      </div>
                    )}
                  </div>
                )}

                {evo.nextPlan && (
                  <p className="text-xs text-slate-600 pt-3 border-t border-slate-100">
                    <span className="font-semibold text-[#18181B]">Próximo paso: </span>
                    {evo.nextPlan}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
