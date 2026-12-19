import React, { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeft,
  Bell,
  ClipboardCheck,
  Dumbbell,
  FileText,
  Plus,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useClinicalStore } from '../../context/ClinicalStoreContext';
import { PatientEvaluationTab } from './PatientEvaluationTab';
import { PatientExercisesTab } from './PatientExercisesTab';
import { PatientSessionsTab } from './PatientSessionsTab';
import { InteractiveBodySilhouetteCard } from '../patient/BodySilhouetteCard';
import type {
  DayShort,
  ExerciseLocation,
  Patient,
  PatientSex,
  PatientStatus,
  RehabPhase,
  SelectableZoneId,
} from '../../types/clinical';
import {
  VALID_DAYS,
  calculateAgeFromBirthDate,
  calculateBmi,
  calculatePainTrend,
  calculatePatientSessionMetrics,
  describeEvaSeverity,
  formatBirthDateDisplayEs,
  formatIsoDate,
  formatShortDateEs,
  formatTreatmentAreasSummary,
  inferPatientSex,
  resolvePatientTreatmentZones,
  resolveSyncedPatientDiagnoses,
  toggleTreatmentZone,
  validateReminderInput,
} from '../../utils/clinicalMath';

type DossierTab = 'evaluations' | 'evolutions' | 'exercises' | 'progress';

interface PatientDossierProps {
  patient: Patient;
  onBack: () => void;
  onOpenPatientApp: (patientId: string) => void;
}

export function PatientDossier({ patient, onBack, onOpenPatientApp }: PatientDossierProps) {
  const {
    appointments,
    getExercises,
    getEvolutions,
    getEvaluations,
    getWorkoutLogs,
    getReminders,
    updatePatient,
    addExercise,
    updateExercise,
    addEvolution,
    deleteEvolution,
    addEvaluation,
    addReminder,
    toggleReminder,
    deleteReminder,
  } = useClinicalStore();

  const [activeTab, setActiveTab] = useState<DossierTab>('evaluations');
  const todayIso = useMemo(() => formatIsoDate(new Date()), []);

  const [editingBodyMetrics, setEditingBodyMetrics] = useState(false);
  const [weightInput, setWeightInput] = useState('');
  const [heightInput, setHeightInput] = useState('');
  const [bodyMetricsError, setBodyMetricsError] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab('evaluations');
    setEditingBodyMetrics(false);
    setBodyMetricsError(null);
  }, [patient.id]);

  const exercises = getExercises(patient.id);
  const evolutions = getEvolutions(patient.id);
  const evaluations = getEvaluations(patient.id);
  const workoutLogs = getWorkoutLogs(patient.id);
  const reminders = getReminders(patient.id);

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
        Math.round((sessionMetrics.completedSessions / Math.max(1, sessionMetrics.planTotalSessions)) * 100),
      ),
    [sessionMetrics.completedSessions, sessionMetrics.planTotalSessions],
  );
  const painTrend = useMemo(
    () => calculatePainTrend(evaluations, evolutions, workoutLogs),
    [evaluations, evolutions, workoutLogs],
  );
  const patientInitials = useMemo(() => {
    const parts = patient.fullName.trim().split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase();
  }, [patient.fullName]);
  const computedAge = useMemo(
    () => calculateAgeFromBirthDate(patient.birthDate, todayIso) ?? patient.age,
    [patient.birthDate, patient.age, todayIso],
  );
  const bmi = useMemo(
    () => calculateBmi(patient.weightKg, patient.heightCm),
    [patient.weightKg, patient.heightCm],
  );
  const liveEditedBmi = useMemo(() => {
    const w = weightInput.trim() === '' ? undefined : Number(weightInput);
    const h = heightInput.trim() === '' ? undefined : Number(heightInput);
    return calculateBmi(w, h);
  }, [weightInput, heightInput]);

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

  const handleToggleTreatmentZone = (zoneId: SelectableZoneId) => {
    const nextZones = toggleTreatmentZone(treatmentZones.zoneIds, zoneId);
    void updatePatient(patient.id, {
      affectedAreas: nextZones,
      affectedArea: formatTreatmentAreasSummary(nextZones),
    });
  };

  const handleClearTreatmentZones = () => {
    void updatePatient(patient.id, {
      affectedAreas: [],
      affectedArea: '',
    });
  };

  const openBodyMetricsEditor = () => {
    setWeightInput(patient.weightKg !== undefined ? String(patient.weightKg) : '');
    setHeightInput(patient.heightCm !== undefined ? String(patient.heightCm) : '');
    setBodyMetricsError(null);
    setEditingBodyMetrics(true);
  };

  const handleSaveBodyMetrics = async (e: React.FormEvent) => {
    e.preventDefault();
    const wTrim = weightInput.trim();
    const hTrim = heightInput.trim();
    if (!wTrim || !hTrim) {
      setBodyMetricsError('Ingresa peso (kg) y estatura (cm) para calcular el IMC.');
      return;
    }
    const w = Number(wTrim);
    const h = Number(hTrim);
    if (!Number.isFinite(w) || w < 1 || w > 350) {
      setBodyMetricsError('El peso debe estar entre 1 y 350 kg.');
      return;
    }
    if (!Number.isFinite(h) || h < 30 || h > 250) {
      setBodyMetricsError('La estatura debe estar entre 30 y 250 cm.');
      return;
    }
    setBodyMetricsError(null);
    await updatePatient(patient.id, {
      weightKg: Math.round(w * 10) / 10,
      heightCm: Math.round(h * 10) / 10,
    });
    setEditingBodyMetrics(false);
  };

  // --- New Reminder Form ---
  const [showRemForm, setShowRemForm] = useState(false);
  const [remTitle, setRemTitle] = useState('');
  const [remTime, setRemTime] = useState('09:00');
  const [remLocation, setRemLocation] = useState<ExerciseLocation>('Casa');
  const [remDays, setRemDays] = useState<DayShort[]>(['Lun', 'Mié', 'Vie']);
  const [remMessage, setRemMessage] = useState('');
  const [remError, setRemError] = useState<string | null>(null);

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateReminderInput({
      title: remTitle,
      time: remTime,
      days: remDays,
      message: remMessage,
    });
    if (err) {
      setRemError(err);
      return;
    }
    setRemError(null);
    await addReminder(patient.id, {
      title: remTitle.trim(),
      time: remTime,
      days: remDays,
      location: remLocation,
      message: remMessage.trim(),
      enabled: true,
    });
    setRemTitle('');
    setRemMessage('');
    setShowRemForm(false);
  };

  const toggleDayInForm = (day: DayShort) => {
    setRemDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  };

  const sortedLogs = useMemo(
    () => [...workoutLogs].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [workoutLogs],
  );

  return (
    <div className="space-y-6">
      {/* Patient Clinical Header */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Top Navigation & Primary Action Strip */}
        <div className="px-6 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#18181B] transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Volver a base de pacientes
          </button>

          <button
            type="button"
            onClick={() => onOpenPatientApp(patient.id)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-medium hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0"
          >
            <Smartphone className="w-3.5 h-3.5" />
            Ver App Paciente (Conectada)
          </button>
        </div>

        {/* Patient Identity, Demographics & Interactive Anatomical Silhouette */}
        <div className="p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_248px] gap-6 items-start">
            <div className="space-y-5 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
                <div className="flex items-start gap-3.5 min-w-[220px] flex-1">
                  <div
                    aria-hidden="true"
                    className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200/80 text-[#18181B] font-display text-base font-bold flex items-center justify-center shrink-0"
                  >
                    {patientInitials}
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <h1 className="font-display text-2xl font-bold tracking-tight text-[#18181B] leading-tight">
                      {patient.fullName}
                    </h1>
                    {syncedDiagnoses.medicalDiagnosis && (
                      <p
                        data-testid="dossier-medical-diagnosis"
                        className="text-xs text-slate-500 leading-snug"
                      >
                        <span className="font-semibold text-slate-600">Dx médico:</span>{' '}
                        {syncedDiagnoses.medicalDiagnosis}
                      </p>
                    )}
                    <p
                      data-testid="dossier-kinesic-diagnosis"
                      className="text-sm text-slate-700 leading-snug"
                    >
                      <span className="text-xs font-semibold text-[#0F766E]">Dx kinésico:</span>{' '}
                      {syncedDiagnoses.kinesicDiagnosisAndPrognosis}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="dossier-phase" className="text-xs font-medium text-slate-500">
                    Fase
                  </label>
                  <select
                    id="dossier-phase"
                    value={patient.phase}
                    onChange={(e) => void updatePatient(patient.id, { phase: e.target.value as RehabPhase })}
                    className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-slate-50 text-[#18181B] hover:border-slate-300 transition-colors"
                  >
                    <option value="Aguda">Aguda</option>
                    <option value="Subaguda">Subaguda</option>
                    <option value="Readaptación">Readaptación</option>
                    <option value="Alta">Alta</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <label htmlFor="dossier-status" className="text-xs font-medium text-slate-500">
                    Estado
                  </label>
                  <select
                    id="dossier-status"
                    value={patient.status}
                    onChange={(e) => void updatePatient(patient.id, { status: e.target.value as PatientStatus })}
                    className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-slate-50 text-[#18181B] hover:border-slate-300 transition-colors"
                  >
                    <option value="Activo">Activo</option>
                    <option value="Seguimiento">Seguimiento</option>
                    <option value="Alta">Alta</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Structured Clinical Metadata (4x2 balanced grid with read-only Previsión & auto BMI) */}
            <div className="pt-5 border-t border-slate-100 space-y-4">
            <dl className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 gap-x-5 gap-y-4">
              <div>
                <dt className="text-xs text-slate-500">RUT</dt>
                <dd className="text-sm font-mono tabular-nums font-medium text-[#18181B] mt-0.5">
                  {patient.documentId}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Edad y nacimiento</dt>
                <dd className="text-sm tabular-nums font-medium text-[#18181B] mt-0.5">
                  {computedAge} años
                  {patient.birthDate ? (
                    <span className="text-xs font-normal text-slate-500 font-mono">
                      {' '}· {formatBirthDateDisplayEs(patient.birthDate)}
                    </span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Previsión de salud</dt>
                <dd className="text-sm font-medium text-[#18181B] mt-0.5">
                  {patient.healthInsurance}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Código app</dt>
                <dd className="text-sm font-mono tabular-nums font-medium text-[#18181B] mt-0.5">
                  {patient.accessCode}
                </dd>
              </div>

              <div>
                <dt className="flex items-center gap-2.5 text-xs text-slate-500">
                  <span>Peso</span>
                  {!editingBodyMetrics && (
                    <button
                      type="button"
                      onClick={openBodyMetricsEditor}
                      className="text-[11px] font-medium text-[#0F766E] hover:text-[#115E59] hover:underline underline-offset-2"
                    >
                      Editar
                    </button>
                  )}
                </dt>
                <dd
                  data-testid="dossier-weight-value"
                  className="text-sm font-mono tabular-nums font-medium text-[#18181B] mt-0.5"
                >
                  {patient.weightKg !== undefined ? `${patient.weightKg} kg` : 'Sin registro'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Estatura</dt>
                <dd
                  data-testid="dossier-height-value"
                  className="text-sm font-mono tabular-nums font-medium text-[#18181B] mt-0.5"
                >
                  {patient.heightCm !== undefined ? `${patient.heightCm} cm` : 'Sin registro'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">IMC</dt>
                <dd
                  data-testid="dossier-bmi-value"
                  className="text-sm font-mono tabular-nums font-medium mt-0.5"
                >
                  {bmi ? (
                    <span className={bmi.colorClass}>
                      {bmi.value.toFixed(1)} · {bmi.category}
                    </span>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-slate-500">Contacto</dt>
                <dd
                  className="text-sm font-medium text-[#18181B] mt-0.5 truncate"
                  title={patient.patientEmail || patient.phone || 'Sin registro'}
                >
                  {patient.patientEmail || patient.phone || 'Sin registro'}
                </dd>
              </div>
            </dl>

            {editingBodyMetrics && (
              <form
                onSubmit={handleSaveBodyMetrics}
                noValidate
                className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div>
                    <label htmlFor="dossier-weight" className="block text-xs font-medium text-slate-700 mb-1">
                      Peso (kg)
                    </label>
                    <input
                      id="dossier-weight"
                      type="number"
                      min={1}
                      max={350}
                      step="0.1"
                      value={weightInput}
                      onChange={(e) => setWeightInput(e.target.value)}
                      placeholder="Ej. 68"
                      className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                    />
                  </div>
                  <div>
                    <label htmlFor="dossier-height" className="block text-xs font-medium text-slate-700 mb-1">
                      Estatura (cm)
                    </label>
                    <input
                      id="dossier-height"
                      type="number"
                      min={30}
                      max={250}
                      step="1"
                      value={heightInput}
                      onChange={(e) => setHeightInput(e.target.value)}
                      placeholder="Ej. 170"
                      className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                    />
                  </div>
                  <div>
                    <span className="block text-xs font-medium text-slate-700 mb-1">
                      IMC calculado
                    </span>
                    <div
                      data-testid="dossier-bmi-preview"
                      className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg font-mono tabular-nums"
                    >
                      {liveEditedBmi ? (
                        <span className={`font-semibold ${liveEditedBmi.colorClass}`}>
                          {liveEditedBmi.value.toFixed(1)} · {liveEditedBmi.category}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </div>
                  </div>
                </div>

                {bodyMetricsError && (
                  <p role="alert" className="text-xs text-[#B91C1C]">
                    {bodyMetricsError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingBodyMetrics(false);
                      setBodyMetricsError(null);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-medium hover:bg-[#115E59]"
                  >
                    Guardar medidas
                  </button>
                </div>
              </form>
            )}
          </div>

            </div>

            {/* Right Column: Compact Interactive Body Silhouette Synced with Patient App */}
            <div className="w-full lg:w-[248px]">
              <InteractiveBodySilhouetteCard
                sex={patientSex}
                activeZones={treatmentZones.zoneIds}
                onChangeSex={(nextSex: PatientSex) => void updatePatient(patient.id, { sex: nextSex })}
                onToggleZone={handleToggleTreatmentZone}
                onClearZones={handleClearTreatmentZones}
              />
            </div>
          </div>

          {/* Clinical Session Metrics Strip (Full-Width) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-0 pt-5 border-t border-slate-100 sm:divide-x sm:divide-slate-100">
            <div className="sm:pr-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">Sesiones completadas</p>
                <label className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                  <span className="sr-only">Total de sesiones del plan</span>
                  <select
                    id="dossier-plan-total"
                    aria-label="Total de sesiones del plan"
                    value={sessionMetrics.planTotalSessions}
                    onChange={(e) =>
                      void updatePatient(patient.id, { planTotalSessions: Number(e.target.value) })
                    }
                    className="bg-transparent text-xs font-mono tabular-nums text-slate-500 hover:text-[#18181B] focus:outline-none cursor-pointer"
                  >
                    <option value={5}>Plan 5</option>
                    <option value={10}>Plan 10</option>
                    <option value={15}>Plan 15</option>
                    <option value={20}>Plan 20</option>
                  </select>
                </label>
              </div>
              <p className="font-mono tabular-nums text-2xl font-semibold text-[#0F766E] mt-1 flex items-baseline gap-1.5">
                <span>{sessionMetrics.completedSessions}</span>
                <span className="text-sm font-normal text-slate-400">
                  de {sessionMetrics.planTotalSessions}
                </span>
              </p>
              <div
                className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2"
                aria-hidden="true"
              >
                <div
                  className="h-full bg-[#0F766E] rounded-full transition-all"
                  style={{ width: `${planProgressPercent}%` }}
                />
              </div>
            </div>

            <div className="sm:px-6">
              <p className="text-xs font-medium text-slate-500">Sesiones pendientes</p>
              <p className="font-mono tabular-nums text-2xl font-semibold text-[#18181B] mt-1">
                {sessionMetrics.pendingSessions}
              </p>
              <p className="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
                {sessionMetrics.pendingSessions === 0
                  ? `Ciclo de ${sessionMetrics.planTotalSessions} completado`
                  : sessionMetrics.nextAppointment
                    ? `Próxima: ${formatShortDateEs(sessionMetrics.nextAppointment.date)} · ${sessionMetrics.nextAppointment.time}`
                    : `Restantes del plan de ${sessionMetrics.planTotalSessions}`}
              </p>
            </div>

            <div className="sm:pl-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">Sesiones semanales</p>
                <label className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                  <span className="sr-only">Meta semanal de sesiones</span>
                  <select
                    id="dossier-weekly-target"
                    aria-label="Meta semanal de sesiones"
                    value={sessionMetrics.weeklyTargetSessions}
                    onChange={(e) =>
                      void updatePatient(patient.id, { weeklyTargetSessions: Number(e.target.value) })
                    }
                    className="bg-transparent text-xs font-mono tabular-nums text-slate-500 hover:text-[#18181B] focus:outline-none cursor-pointer"
                  >
                    {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                      <option key={n} value={n}>
                        Meta {n}/sem
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <p className="font-mono tabular-nums text-2xl font-semibold text-[#18181B] mt-1 flex items-baseline gap-1.5">
                <span>{sessionMetrics.weeklyCompletedSessions}</span>
                <span className="text-base font-medium text-slate-400">
                  de {sessionMetrics.weeklyTargetSessions}
                </span>
              </p>
              <p className="text-xs text-slate-500 mt-1.5">
                Semana actual (Lun–Dom)
              </p>
            </div>
          </div>

          {patient.goals && (
            <div className="pt-4 border-t border-slate-100">
              <p className="text-xs font-medium text-slate-500">Objetivo clínico</p>
              <p className="text-sm text-slate-700 leading-relaxed mt-1">
                {patient.goals}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Clinical Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Secciones de la ficha clínica"
        className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto"
      >
        {(
          [
            { id: 'evaluations', label: 'Evaluación', icon: ClipboardCheck, count: evaluations.length },
            { id: 'evolutions', label: 'Registro de Sesiones', icon: FileText, count: evolutions.length },
            { id: 'exercises', label: 'Ejercicios (Casa / Gym)', icon: Dumbbell, count: exercises.length },
            { id: 'progress', label: 'Progreso y Recordatorios', icon: Bell, count: reminders.length },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                active ? 'bg-white text-[#18181B] shadow-xs' : 'text-slate-600 hover:text-[#18181B]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
              <span className="font-mono tabular-nums text-[11px] text-slate-400">({tab.count})</span>
            </button>
          );
        })}
      </div>

      {/* TAB 3: EXERCISES & SCHEDULE CALENDAR */}
      {activeTab === 'exercises' && (
        <PatientExercisesTab
          patient={patient}
          exercises={exercises}
          appointments={appointments}
          onAddExercise={(data) => addExercise(patient.id, data)}
          onUpdateExercise={(exerciseId, patch) => updateExercise(patient.id, exerciseId, patch)}
        />
      )}

      {/* TAB 2: SESSION LOGS */}
      {activeTab === 'evolutions' && (
        <PatientSessionsTab
          patient={patient}
          evolutions={evolutions}
          prescribedExercises={exercises}
          onAddSession={(data) => addEvolution(patient.id, data)}
          onDeleteSession={(evolutionId) => deleteEvolution(patient.id, evolutionId)}
        />
      )}

      {/* TAB 1: EVALUATIONS */}
      {activeTab === 'evaluations' && (
        <PatientEvaluationTab
          patient={patient}
          evaluations={evaluations}
          onAddEvaluation={(data) => addEvaluation(patient.id, data)}
        />
      )}

      {/* TAB 4: PROGRESS & REMINDERS */}
      {activeTab === 'progress' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Pain Trend Chart + Patient Logs */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="font-display text-base font-semibold text-[#18181B]">
                Curva de dolor EVA (Clínica + App Paciente)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 mb-5">
                Tendencia histórica combinando evaluaciones, sesiones y reportes diarios del paciente.
              </p>
              {painTrend.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">
                  Aún no hay registros de dolor para graficar.
                </p>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={painTrend} margin={{ top: 8, right: 16, left: -18, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 12 }} tickLine={false} />
                      <YAxis domain={[0, 10]} tick={{ fill: '#64748B', fontSize: 12 }} tickLine={false} axisLine={false} />
                      <Tooltip
                        formatter={(val) => [`${val ?? 0}/10`, 'Dolor EVA']}
                        contentStyle={{ borderRadius: '10px', borderColor: '#E2E8F0', fontSize: '12px' }}
                      />
                      <Line
                        type="monotone"
                        dataKey="painEva"
                        stroke="#0F766E"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: '#0F766E' }}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display text-sm font-semibold text-[#18181B] mb-4">
                Historial reciente desde App Paciente
              </h3>
              {sortedLogs.length === 0 ? (
                <p className="text-xs text-slate-500">
                  El paciente aún no ha marcado entrenamientos completados.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {sortedLogs.slice(0, 8).map((log) => {
                    const sev = describeEvaSeverity(log.painEva);
                    return (
                      <li key={log.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#18181B] truncate">
                            {log.exerciseTitle}
                          </p>
                          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                            {formatShortDateEs(log.date)} · {log.location} · {log.completedSets} series · RPE {log.rpe}/10
                          </p>
                          {log.notes && <p className="text-xs text-slate-600 mt-1">{log.notes}</p>}
                        </div>
                        <span className={`font-mono tabular-nums text-xs font-semibold shrink-0 ${sev.colorClass}`}>
                          EVA {log.painEva}/10
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* Synchronized Daily Reminders */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5 self-start">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#18181B]">
                  Recordatorios diarios
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Sincronizados con la app del paciente
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRemForm((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#18181B] text-white text-xs font-medium hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar
              </button>
            </div>

            {showRemForm && (
              <form onSubmit={handleAddReminder} noValidate className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                {remError && (
                  <p role="alert" className="text-xs text-[#B91C1C]">
                    {remError}
                  </p>
                )}
                <div>
                  <label htmlFor="k-rem-title" className="block text-xs font-medium text-slate-700 mb-1">
                    Título *
                  </label>
                  <input
                    id="k-rem-title"
                    type="text"
                    value={remTitle}
                    onChange={(e) => setRemTitle(e.target.value)}
                    placeholder="Ej. Movilidad matutina"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="k-rem-time" className="block text-xs font-medium text-slate-700 mb-1">
                      Hora *
                    </label>
                    <input
                      id="k-rem-time"
                      type="time"
                      value={remTime}
                      onChange={(e) => setRemTime(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="k-rem-loc" className="block text-xs font-medium text-slate-700 mb-1">
                      Lugar
                    </label>
                    <select
                      id="k-rem-loc"
                      value={remLocation}
                      onChange={(e) => setRemLocation(e.target.value as ExerciseLocation)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="Casa">Casa</option>
                      <option value="Gimnasio">Gimnasio</option>
                      <option value="Ambos">Ambos</option>
                    </select>
                  </div>
                </div>
                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-1.5">Días *</span>
                  <div className="flex flex-wrap gap-1.5">
                    {VALID_DAYS.map((day) => {
                      const selected = remDays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => toggleDayInForm(day)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                            selected
                              ? 'bg-[#0F766E] text-white border-[#0F766E]'
                              : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <label htmlFor="k-rem-msg" className="block text-xs font-medium text-slate-700 mb-1">
                    Mensaje de ánimo o tip breve
                  </label>
                  <input
                    id="k-rem-msg"
                    type="text"
                    value={remMessage}
                    onChange={(e) => setRemMessage(e.target.value)}
                    placeholder="Ej. 10 minutos constantes hacen la diferencia."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowRemForm(false)}
                    className="px-3 py-1.5 text-xs text-slate-600"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-medium"
                  >
                    Guardar recordatorio
                  </button>
                </div>
              </form>
            )}

            {reminders.length === 0 ? (
              <p className="text-xs text-slate-500">No hay recordatorios configurados todavía.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {reminders.map((rem) => (
                  <li key={rem.id} className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono tabular-nums text-sm font-semibold text-[#18181B]">
                        {rem.time} · <span className="font-sans">{rem.title}</span>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {rem.days.join(' · ')} — {rem.location}
                      </p>
                      {rem.message && (
                        <p className="text-xs text-slate-600 mt-1">{rem.message}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void toggleReminder(patient.id, rem.id, !rem.enabled)}
                        aria-label={`${rem.enabled ? 'Desactivar' : 'Activar'} recordatorio ${rem.title}`}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                          rem.enabled
                            ? 'bg-teal-50 text-[#0F766E] border-teal-200'
                            : 'bg-slate-50 text-slate-500 border-slate-200'
                        }`}
                      >
                        {rem.enabled ? 'Activo' : 'Pausado'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteReminder(patient.id, rem.id)}
                        aria-label={`Eliminar recordatorio ${rem.title}`}
                        className="p-1.5 text-slate-400 hover:text-[#B91C1C]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
