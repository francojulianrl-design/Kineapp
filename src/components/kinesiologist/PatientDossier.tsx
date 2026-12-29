import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeft,
  Bell,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Droplets,
  Dumbbell,
  FileText,
  Flame,
  Gauge,
  HeartPulse,
  Plus,
  RefreshCw,
  Smartphone,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useClinicalStore } from '../../context/ClinicalStoreContext';
import { BrandLogo } from '../BrandLogo';
import { PatientEvaluationTab } from './PatientEvaluationTab';
import { PatientExercisesTab } from './PatientExercisesTab';
import { PatientJumpTestsTab } from './PatientJumpTestsTab';
import { JumpBiomechanicsPanel } from '../shared/JumpBiomechanicsPanel';
import { PatientSessionsTab } from './PatientSessionsTab';
import { InteractiveBodySilhouetteCard } from '../patient/BodySilhouetteCard';
import type {
  AppointmentModality,
  DayShort,
  ExerciseLocation,
  Patient,
  PatientSex,
  PatientStatus,
  RehabPhase,
  SelectableZoneId,
} from '../../types/clinical';
import {
  SESSION_THERAPY_OPTIONS,
  VALID_DAYS,
  WELLNESS_DIMENSIONS,
  buildDailyReadinessTrend,
  calculateAgeFromBirthDate,
  calculateBmi,
  calculateInternalLoadAu,
  calculatePainTrend,
  calculatePatientSessionMetrics,
  calculateWaterGoalMl,
  describeEvaSeverity,
  describeHydrationStatus,
  describeInternalLoadZone,
  describeRpeLevel,
  describeWellnessStatus,
  formatBirthDateDisplayEs,
  formatClinicalSaveError,
  formatIsoDate,
  formatLitersEs,
  formatShortDateEs,
  formatTreatmentAreasSummary,
  getCheckInForDate,
  getEffectiveRpeForDate,
  getLatestDailyCheckIn,
  inferPatientSex,
  resolveEffectivePatientWeightKg,
  resolveLatestSessionInternalLoad,
  resolvePatientTreatmentZones,
  resolveSyncedPatientDiagnoses,
  toggleTreatmentZone,
  validateEvolutionInput,
  validateReminderInput,
} from '../../utils/clinicalMath';
import { buildPatientDirectAccessUrl } from '../../utils/patientAccess';

type DossierTab = 'evaluations' | 'evolutions' | 'exercises' | 'jumps' | 'progress';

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
    getBodyCompositions,
    getJumpAssessments,
    getWorkoutLogs,
    getReminders,
    getDailyCheckIns,
    updatePatient,
    addExercise,
    updateExercise,
    deleteExercise,
    addEvolution,
    updateEvolution,
    deleteEvolution,
    addEvaluation,
    updateEvaluation,
    addJumpAssessment,
    deleteJumpAssessment,
    addReminder,
    toggleReminder,
    deleteReminder,
    updateAppointment,
    ensurePatientAccessPass,
    regeneratePatientAccessCode,
  } = useClinicalStore();

  const [accessLinkCopied, setAccessLinkCopied] = useState(false);
  const [regeneratingCode, setRegeneratingCode] = useState(false);

  const [activeTab, setActiveTab] = useState<DossierTab>('evaluations');
  const todayIso = useMemo(() => formatIsoDate(new Date()), []);

  const [editingBodyMetrics, setEditingBodyMetrics] = useState(false);
  const [weightInput, setWeightInput] = useState('');
  const [heightInput, setHeightInput] = useState('');
  const [bodyMetricsError, setBodyMetricsError] = useState<string | null>(null);

  // Quick "Completar sesión de hoy" modal state
  const [showTodaySessionModal, setShowTodaySessionModal] = useState(false);
  const [todaySessionDuration, setTodaySessionDuration] = useState('45');
  const [todaySessionModality, setTodaySessionModality] = useState<AppointmentModality>('Consulta');
  const [todaySessionPainEva, setTodaySessionPainEva] = useState('2');
  const [todaySessionTherapies, setTodaySessionTherapies] = useState<string[]>([
    'Ejercicio terapéutico',
  ]);
  const [todaySessionNotes, setTodaySessionNotes] = useState('');
  const [todaySessionError, setTodaySessionError] = useState<string | null>(null);
  const [isSavingTodaySession, setIsSavingTodaySession] = useState(false);
  const [todaySessionNotice, setTodaySessionNotice] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab('evaluations');
    setEditingBodyMetrics(false);
    setBodyMetricsError(null);
    setShowTodaySessionModal(false);
    setTodaySessionError(null);
    setTodaySessionNotice(null);
    setAccessLinkCopied(false);
  }, [patient.id]);

  const handleCopyDirectAccessLink = async () => {
    try {
      await ensurePatientAccessPass(patient.id);
      const directUrl = buildPatientDirectAccessUrl(patient.documentId, patient.accessCode);
      const shareText = `Acceso App Franco R López Kinesiología\nEnlace directo: ${directUrl}\nRUT: ${patient.documentId}\nCódigo: ${patient.accessCode}`;
      await navigator.clipboard.writeText(shareText);
      setAccessLinkCopied(true);
      window.setTimeout(() => setAccessLinkCopied(false), 3500);
    } catch {
      // Fallback: copy raw URL if clipboard API fails or throws
    }
  };

  const handleRegenerateAccessCode = async () => {
    setRegeneratingCode(true);
    try {
      await regeneratePatientAccessCode(patient.id);
      setAccessLinkCopied(false);
    } catch (error) {
      console.error('Error regenerating patient access code:', error);
    } finally {
      setRegeneratingCode(false);
    }
  };

  const exercises = getExercises(patient.id);
  const evolutions = getEvolutions(patient.id);
  const evaluations = getEvaluations(patient.id);
  const bodyCompositions = getBodyCompositions(patient.id);
  const jumpAssessments = getJumpAssessments(patient.id);
  const workoutLogs = getWorkoutLogs(patient.id);
  const reminders = getReminders(patient.id);
  const dailyCheckIns = getDailyCheckIns(patient.id);
  const effectiveWeightKg = useMemo(
    () => resolveEffectivePatientWeightKg(patient, bodyCompositions, evaluations),
    [patient, bodyCompositions, evaluations],
  );
  const latestJumpAssessment = useMemo(
    () =>
      [...jumpAssessments].sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
      )[0] ?? null,
    [jumpAssessments],
  );
  const waterGoalMl = useMemo(
    () => calculateWaterGoalMl(effectiveWeightKg ?? patient.weightKg),
    [effectiveWeightKg, patient.weightKg],
  );
  const waterGoalLiters = Number((waterGoalMl / 1000).toFixed(2));
  const todayCheckIn = useMemo(
    () => getCheckInForDate(dailyCheckIns, todayIso),
    [dailyCheckIns, todayIso],
  );
  const latestCheckIn = useMemo(
    () => getLatestDailyCheckIn(dailyCheckIns),
    [dailyCheckIns],
  );
  const readinessTrend = useMemo(
    () => buildDailyReadinessTrend(dailyCheckIns, workoutLogs, waterGoalMl, 14, evolutions),
    [dailyCheckIns, workoutLogs, waterGoalMl, evolutions],
  );
  const todayEvolution = useMemo(
    () =>
      [...evolutions]
        .filter((e) => e.date === todayIso)
        .sort((a, b) => b.sessionNumber - a.sessionNumber)[0] ?? null,
    [evolutions, todayIso],
  );
  const todayAppointment = useMemo(
    () =>
      appointments.find(
        (a) => a.patientId === patient.id && a.date === todayIso && a.status !== 'Cancelada',
      ) ?? null,
    [appointments, patient.id, todayIso],
  );
  const nextSessionNumber = useMemo(
    () => (evolutions.length > 0 ? Math.max(...evolutions.map((e) => e.sessionNumber)) + 1 : 1),
    [evolutions],
  );
  const todayRpe = useMemo(
    () => getEffectiveRpeForDate(dailyCheckIns, workoutLogs, todayIso),
    [dailyCheckIns, workoutLogs, todayIso],
  );
  const latestInternalLoad = useMemo(
    () => resolveLatestSessionInternalLoad(dailyCheckIns, evolutions, workoutLogs, todayIso),
    [dailyCheckIns, evolutions, workoutLogs, todayIso],
  );
  const latestWellnessStatus = useMemo(
    () =>
      typeof latestCheckIn?.wellnessTotal === 'number'
        ? describeWellnessStatus(latestCheckIn.wellnessTotal)
        : null,
    [latestCheckIn?.wellnessTotal],
  );
  const latestRpeMeta = useMemo(
    () =>
      typeof latestCheckIn?.rpe === 'number' ? describeRpeLevel(latestCheckIn.rpe) : null,
    [latestCheckIn?.rpe],
  );
  const todayHydration = useMemo(
    () =>
      describeHydrationStatus(
        todayCheckIn?.waterMl ?? 0,
        todayCheckIn?.waterGoalMl ?? waterGoalMl,
      ),
    [todayCheckIn?.waterMl, todayCheckIn?.waterGoalMl, waterGoalMl],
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
    const w = weightInput.trim() === '' ? undefined : Number(weightInput.trim().replace(',', '.'));
    const h = heightInput.trim() === '' ? undefined : Number(heightInput.trim().replace(',', '.'));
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
    const wTrim = weightInput.trim().replace(',', '.');
    const hTrim = heightInput.trim().replace(',', '.');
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
    try {
      await updatePatient(patient.id, {
        weightKg: Math.round(w * 10) / 10,
        heightCm: Math.round(h * 10) / 10,
      });
      setEditingBodyMetrics(false);
    } catch (error) {
      setBodyMetricsError(
        formatClinicalSaveError(error, 'No se pudo actualizar el peso y estatura.'),
      );
    }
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
    try {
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
    } catch (error) {
      setRemError(
        formatClinicalSaveError(error, 'No se pudo guardar el recordatorio. Intenta nuevamente.'),
      );
    }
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

  const openTodaySessionModal = () => {
    setTodaySessionDuration(
      String(
        todayEvolution?.workDurationMinutes ??
          todayAppointment?.durationMinutes ??
          45,
      ),
    );
    setTodaySessionModality(
      todayEvolution?.modality ?? todayAppointment?.modality ?? 'Consulta',
    );
    setTodaySessionPainEva(String(todayEvolution?.painEva ?? 2));
    setTodaySessionTherapies(
      todayEvolution?.therapiesUsed && todayEvolution.therapiesUsed.length > 0
        ? todayEvolution.therapiesUsed
        : ['Ejercicio terapéutico'],
    );
    setTodaySessionNotes(todayEvolution?.treatmentPerformed ?? '');
    setTodaySessionError(null);
    setShowTodaySessionModal(true);
  };

  const toggleTodaySessionTherapy = (therapy: string) => {
    setTodaySessionTherapies((prev) =>
      prev.includes(therapy) ? prev.filter((item) => item !== therapy) : [...prev, therapy],
    );
  };

  const todayModalDurationNum = useMemo(() => {
    const trimmed = todaySessionDuration.trim().replace(',', '.');
    if (!trimmed) return undefined;
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : undefined;
  }, [todaySessionDuration]);

  const todayModalPreviewLoadAu = useMemo(
    () => calculateInternalLoadAu(todayRpe, todayModalDurationNum),
    [todayRpe, todayModalDurationNum],
  );
  const todayModalPreviewZone = useMemo(
    () => (todayModalPreviewLoadAu !== null ? describeInternalLoadZone(todayModalPreviewLoadAu) : null),
    [todayModalPreviewLoadAu],
  );

  const handleSaveTodaySession = async (e: React.FormEvent) => {
    e.preventDefault();
    const durationNum = todaySessionDuration.trim()
      ? Number(todaySessionDuration.trim().replace(',', '.'))
      : NaN;
    if (!Number.isFinite(durationNum) || durationNum < 5 || durationNum > 240) {
      setTodaySessionError('Ingresa un tiempo de trabajo válido entre 5 y 240 minutos.');
      return;
    }

    const painNum = Number(todaySessionPainEva.trim().replace(',', '.'));
    const cleanedTherapies = todaySessionTherapies.map((t) => t.trim()).filter(Boolean);
    const sessionNum = todayEvolution?.sessionNumber ?? nextSessionNumber;

    const err = validateEvolutionInput({
      date: todayIso,
      sessionNumber: sessionNum,
      workDurationMinutes: Math.round(durationNum),
      painEva: painNum,
      therapiesUsed: cleanedTherapies,
      mobilityNotes: todayEvolution?.mobilityNotes ?? '',
      treatmentPerformed: todaySessionNotes.trim(),
    });

    if (err) {
      setTodaySessionError(err);
      return;
    }

    setTodaySessionError(null);
    setIsSavingTodaySession(true);
    try {
      const roundedDuration = Math.round(durationNum);
      if (todayEvolution) {
        await updateEvolution(patient.id, todayEvolution.id, {
          modality: todaySessionModality,
          workDurationMinutes: roundedDuration,
          painEva: painNum,
          therapiesUsed: cleanedTherapies,
          treatmentPerformed: todaySessionNotes.trim(),
        });
      } else {
        await addEvolution(patient.id, {
          date: todayIso,
          sessionNumber: sessionNum,
          modality: todaySessionModality,
          workDurationMinutes: roundedDuration,
          painEva: painNum,
          therapiesUsed: cleanedTherapies.length > 0 ? cleanedTherapies : undefined,
          mobilityNotes: '',
          treatmentPerformed: todaySessionNotes.trim(),
        });
      }

      if (todayAppointment && todayAppointment.status !== 'Realizada') {
        await updateAppointment(todayAppointment.id, { status: 'Realizada' });
      }

      const computedLoad = calculateInternalLoadAu(todayRpe, roundedDuration);
      setShowTodaySessionModal(false);
      setTodaySessionNotice(
        computedLoad !== null && todayRpe !== null
          ? `Sesión de hoy guardada (${roundedDuration} min) · Carga interna generada: ${computedLoad} UA (RPE ${todayRpe}/10 × ${roundedDuration} min).`
          : `Sesión de hoy guardada (${roundedDuration} min) · La carga interna se generará automáticamente cuando el paciente responda su RPE hoy.`,
      );
      window.setTimeout(() => setTodaySessionNotice(null), 6000);
    } catch (error) {
      setTodaySessionError(
        formatClinicalSaveError(error, 'No se pudo guardar la sesión de hoy. Intenta nuevamente.'),
      );
    } finally {
      setIsSavingTodaySession(false);
    }
  };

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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="complete-today-session-btn"
              onClick={openTodaySessionModal}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                todayEvolution
                  ? 'bg-emerald-50 border border-emerald-300 text-[#15803D] hover:bg-emerald-100'
                  : 'bg-[#18181B] text-white hover:bg-slate-800'
              }`}
            >
              {todayEvolution ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Sesión de hoy ({todayEvolution.workDurationMinutes ?? '—'} min)
                </>
              ) : (
                <>
                  <Clock className="w-3.5 h-3.5" />
                  Completar sesión de hoy
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onOpenPatientApp(patient.id)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-medium hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              Ver App Paciente (Conectada)
            </button>
          </div>
        </div>

        {todaySessionNotice && (
          <div
            role="status"
            data-testid="today-session-saved-notice"
            className="mx-5 sm:mx-6 mt-4 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-[#15803D] flex items-center justify-between gap-2"
          >
            <span>{todaySessionNotice}</span>
            <button
              type="button"
              onClick={() => setTodaySessionNotice(null)}
              aria-label="Cerrar aviso"
              className="text-emerald-700 hover:text-emerald-900"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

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
                <dt className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span>Código app (sin correo)</span>
                  <button
                    type="button"
                    disabled={regeneratingCode}
                    onClick={() => void handleRegenerateAccessCode()}
                    title="Generar nuevo código de acceso"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#18181B] disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${regeneratingCode ? 'animate-spin' : ''}`} />
                    Nuevo
                  </button>
                </dt>
                <dd className="mt-0.5 flex flex-wrap items-center gap-2">
                  <span className="text-sm font-mono tabular-nums font-semibold text-[#18181B]">
                    {patient.accessCode}
                  </span>
                  <button
                    type="button"
                    data-testid="copy-patient-access-link-btn"
                    onClick={() => void handleCopyDirectAccessLink()}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-teal-200 bg-teal-50/70 text-[11px] font-medium text-[#0F766E] hover:bg-teal-100/70 transition-colors cursor-pointer"
                  >
                    {accessLinkCopied ? (
                      <>
                        <Check className="w-3 h-3" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copiar acceso
                      </>
                    )}
                  </button>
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
            { id: 'jumps', label: 'Test de Saltos', icon: Zap, count: jumpAssessments.length },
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
          onDeleteExercise={(exerciseId) => deleteExercise(patient.id, exerciseId)}
        />
      )}

      {/* TAB 2: SESSION LOGS */}
      {activeTab === 'evolutions' && (
        <PatientSessionsTab
          patient={patient}
          evolutions={evolutions}
          prescribedExercises={exercises}
          dailyCheckIns={dailyCheckIns}
          workoutLogs={workoutLogs}
          onAddSession={async (data) => {
            const saved = await addEvolution(patient.id, data);
            if (data.date <= todayIso) {
              const matchingAppt = appointments.find(
                (a) =>
                  a.patientId === patient.id &&
                  a.date === data.date &&
                  (a.status === 'Confirmada' || a.status === 'Pendiente'),
              );
              if (matchingAppt) {
                await updateAppointment(matchingAppt.id, { status: 'Realizada' });
              }
            }
            return saved;
          }}
          onDeleteSession={(evolutionId) => deleteEvolution(patient.id, evolutionId)}
        />
      )}

      {/* TAB 1: EVALUATIONS */}
      {activeTab === 'evaluations' && (
        <PatientEvaluationTab
          patient={patient}
          evaluations={evaluations}
          onAddEvaluation={(data) => addEvaluation(patient.id, data)}
          onUpdateEvaluation={(evaluationId, data) =>
            updateEvaluation(patient.id, evaluationId, data)
          }
        />
      )}

      {/* TAB 3.5: JUMP & POWER TESTS */}
      {activeTab === 'jumps' && (
        <PatientJumpTestsTab
          patient={patient}
          records={jumpAssessments}
          weightKg={effectiveWeightKg}
          onAddRecord={(data) => addJumpAssessment(patient.id, data)}
          onDeleteRecord={(recordId) => deleteJumpAssessment(patient.id, recordId)}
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

            {/* Daily Readiness Monitoring: Test Wellness, RPE & Hydration */}
            <div
              data-testid="dossier-readiness-panel"
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
            >
              <div>
                <h2 className="font-display text-base font-semibold text-[#18181B]">
                  Monitoreo diario: Wellness, Esfuerzo (RPE) e Hidratación
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Respuestas sincronizadas desde Mi Rutina en la app del paciente.
                </p>
              </div>

              {/* 4 Clinical Readiness KPIs (Wellness, RPE, Carga Interna & Hydration) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Test Wellness</span>
                    <HeartPulse className="w-3.5 h-3.5 text-[#0F766E]" />
                  </div>
                  {typeof latestCheckIn?.wellnessTotal === 'number' && latestWellnessStatus ? (
                    <>
                      <p className="font-mono tabular-nums text-lg font-bold text-[#18181B] mt-1">
                        {latestCheckIn.wellnessTotal}
                        <span className="text-xs font-normal text-slate-400">/25</span>
                      </p>
                      <p
                        className={`text-xs font-semibold mt-0.5 ${
                          latestWellnessStatus.tone === 'emerald'
                            ? 'text-[#15803D]'
                            : latestWellnessStatus.tone === 'amber'
                              ? 'text-[#B45309]'
                              : 'text-[#B91C1C]'
                        }`}
                      >
                        {latestWellnessStatus.label} · {formatShortDateEs(latestCheckIn.date)}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-slate-400 mt-2">Sin registro</p>
                  )}
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Esfuerzo (RPE)</span>
                    <Gauge className="w-3.5 h-3.5 text-[#B45309]" />
                  </div>
                  {typeof latestCheckIn?.rpe === 'number' && latestRpeMeta ? (
                    <>
                      <p className="font-mono tabular-nums text-lg font-bold text-[#18181B] mt-1">
                        {latestCheckIn.rpe}
                        <span className="text-xs font-normal text-slate-400">/10</span>
                      </p>
                      <p className="text-xs font-medium text-slate-600 mt-0.5">
                        {latestRpeMeta.label} · {formatShortDateEs(latestCheckIn.date)}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-slate-400 mt-2">Sin registro</p>
                  )}
                </div>

                <div
                  data-testid="dossier-internal-load-kpi"
                  className="rounded-xl bg-amber-50/70 border border-amber-200/90 p-3.5"
                >
                  <div className="flex items-center justify-between text-xs text-[#92400E] font-medium">
                    <span>Carga interna</span>
                    <Flame className="w-3.5 h-3.5 text-[#D97706]" />
                  </div>
                  {latestInternalLoad ? (
                    <>
                      <p className="font-mono tabular-nums text-lg font-bold text-[#18181B] mt-1">
                        {latestInternalLoad.loadAu}
                        <span className="text-xs font-semibold text-[#92400E] ml-1">UA</span>
                      </p>
                      <p className="text-[11px] font-medium text-slate-600 mt-0.5 font-mono tabular-nums">
                        RPE {latestInternalLoad.rpe} × {latestInternalLoad.workDurationMinutes} min ·{' '}
                        {latestInternalLoad.isToday ? 'Hoy' : formatShortDateEs(latestInternalLoad.date)}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-slate-500 mt-2">
                      Completa sesión + RPE
                    </p>
                  )}
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Hidratación hoy</span>
                    <Droplets className="w-3.5 h-3.5 text-sky-600" />
                  </div>
                  <p className="font-mono tabular-nums text-lg font-bold text-[#18181B] mt-1">
                    {formatLitersEs(todayCheckIn?.waterMl ?? 0)}
                    <span className="text-xs font-normal text-slate-400">
                      {' '}/ {formatLitersEs(todayCheckIn?.waterGoalMl ?? waterGoalMl)}
                    </span>
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          todayHydration.tone === 'emerald'
                            ? 'bg-emerald-500'
                            : todayHydration.tone === 'sky'
                              ? 'bg-sky-500'
                              : 'bg-amber-400'
                        }`}
                        style={{ width: `${todayHydration.percent}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-slate-600 shrink-0">
                      {todayHydration.label}
                    </span>
                  </div>
                </div>
              </div>

              {/* Latest Wellness 5-dimension breakdown */}
              {latestCheckIn?.wellness && (
                <div className="grid grid-cols-5 gap-2">
                  {WELLNESS_DIMENSIONS.map((dim) => (
                    <div
                      key={dim.key}
                      className="rounded-lg border border-slate-100 bg-slate-50/70 px-2 py-1.5 text-center"
                    >
                      <p className="text-[10.5px] text-slate-500 truncate">{dim.shortLabel}</p>
                      <p className="font-mono tabular-nums text-xs font-bold text-[#18181B] mt-0.5">
                        {latestCheckIn.wellness?.[dim.key] ?? 0}/5
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* Wellness & RPE Dual-Axis Chart */}
              {readinessTrend.some((p) => p.wellnessTotal !== null || p.rpe !== null) ? (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <p className="text-xs font-semibold text-[#18181B]">
                      Evolución Test Wellness (5–25) vs RPE (1–10)
                    </p>
                    <div className="flex items-center gap-3 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-0.5 bg-[#0F766E]" aria-hidden="true" />
                        Wellness
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-0.5 bg-[#D97706]" aria-hidden="true" />
                        RPE
                      </span>
                    </div>
                  </div>
                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={readinessTrend}
                        margin={{ top: 6, right: 4, left: -18, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 11 }} tickLine={false} />
                        <YAxis
                          yAxisId="wellness"
                          domain={[5, 25]}
                          ticks={[5, 10, 15, 20, 25]}
                          tick={{ fill: '#0F766E', fontSize: 11 }}
                          tickLine={false}
                          axisLine={false}
                        />
                        <YAxis
                          yAxisId="rpe"
                          orientation="right"
                          domain={[0, 10]}
                          ticks={[0, 2, 4, 6, 8, 10]}
                          tick={{ fill: '#D97706', fontSize: 11 }}
                          tickLine={false}
                          axisLine={false}
                        />
                        <Tooltip
                          formatter={(val, name) =>
                            name === 'wellnessTotal'
                              ? [`${val ?? '—'}/25`, 'Wellness']
                              : [`${val ?? '—'}/10`, 'RPE']
                          }
                          contentStyle={{ borderRadius: '10px', borderColor: '#E2E8F0', fontSize: '12px' }}
                        />
                        <Line
                          yAxisId="wellness"
                          type="monotone"
                          dataKey="wellnessTotal"
                          name="wellnessTotal"
                          stroke="#0F766E"
                          strokeWidth={2.5}
                          dot={{ r: 3.5, fill: '#0F766E' }}
                          connectNulls
                          isAnimationActive={false}
                        />
                        <Line
                          yAxisId="rpe"
                          type="monotone"
                          dataKey="rpe"
                          name="rpe"
                          stroke="#D97706"
                          strokeWidth={2}
                          strokeDasharray="4 3"
                          dot={{ r: 3.5, fill: '#D97706' }}
                          connectNulls
                          isAnimationActive={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500 py-4 text-center">
                  El paciente aún no registra respuestas de Wellness o RPE.
                </p>
              )}

              {/* Daily Hydration History Bar Chart */}
              {readinessTrend.some((p) => p.waterMl > 0) && (
                <div className="pt-3 border-t border-slate-100">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <p className="text-xs font-semibold text-[#18181B]">
                      Hidratación diaria (Litros)
                    </p>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500">
                      Meta: {formatLitersEs(waterGoalMl)}
                    </span>
                  </div>
                  <div className="h-40 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={readinessTrend}
                        margin={{ top: 6, right: 12, left: -18, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 11 }} tickLine={false} />
                        <YAxis
                          domain={[0, Math.max(3, Math.ceil(waterGoalLiters + 0.5))]}
                          tick={{ fill: '#64748B', fontSize: 11 }}
                          tickLine={false}
                          axisLine={false}
                          unit="L"
                        />
                        <Tooltip
                          cursor={{ fill: 'rgba(2, 132, 199, 0.06)' }}
                          formatter={(val) => [
                            `${Number(val ?? 0).toFixed(2).replace('.', ',')} L`,
                            'Hidratación',
                          ]}
                          contentStyle={{ borderRadius: '10px', borderColor: '#E2E8F0', fontSize: '12px' }}
                        />
                        <ReferenceLine
                          y={waterGoalLiters}
                          stroke="#0F766E"
                          strokeDasharray="4 4"
                          strokeWidth={1.5}
                        />
                        <Bar
                          dataKey="waterLiters"
                          fill="#0284C7"
                          radius={[5, 5, 0, 0]}
                          maxBarSize={28}
                          isAnimationActive={false}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>

            {latestJumpAssessment && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-semibold text-[#18181B]">
                      Biomecánica y potencia de salto
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Control del {formatShortDateEs(latestJumpAssessment.date)} · Variables directas, fuerza/potencia, índices neuromusculares y reactividad.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('jumps')}
                    className="px-3 py-1.5 rounded-lg bg-teal-50 border border-teal-200 text-xs font-semibold text-[#0F766E] hover:bg-teal-100 transition-colors cursor-pointer"
                  >
                    Ver todos los saltos
                  </button>
                </div>
                <JumpBiomechanicsPanel
                  record={latestJumpAssessment}
                  weightKg={effectiveWeightKg}
                  audience="kinesiologist"
                />
              </div>
            )}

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

      {/* Quick Modal: Completar sesión de hoy (with Tiempo de trabajo & automatic Carga interna) */}
      {showTodaySessionModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="today-session-modal-title"
          data-testid="complete-today-session-modal"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowTodaySessionModal(false);
              setTodaySessionError(null);
            }
          }}
        >
          <form
            onSubmit={handleSaveTodaySession}
            noValidate
            className="bg-white w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 text-[#0F766E] flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </span>
                <div>
                  <h2
                    id="today-session-modal-title"
                    className="font-display text-lg font-bold text-[#18181B]"
                  >
                    {todayEvolution ? 'Editar sesión de hoy' : 'Completar sesión de hoy'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {patient.fullName} · {formatShortDateEs(todayIso)} (Sesión #
                    {todayEvolution?.sessionNumber ?? nextSessionNumber})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowTodaySessionModal(false);
                  setTodaySessionError(null);
                }}
                aria-label="Cerrar ventana"
                className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {todaySessionError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-[#B91C1C]"
              >
                {todaySessionError}
              </div>
            )}

            {/* Work Duration Input + Quick Presets */}
            <div className="space-y-2">
              <label
                htmlFor="quick-today-duration"
                className="block text-xs font-semibold text-[#18181B]"
              >
                Tiempo de trabajo de la sesión (minutos) *
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="quick-today-duration"
                  data-testid="today-session-duration-input"
                  type="number"
                  min={5}
                  max={240}
                  step={5}
                  value={todaySessionDuration}
                  onChange={(e) => setTodaySessionDuration(e.target.value)}
                  className="w-28 px-3 py-2 text-base font-mono tabular-nums font-bold border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  {[30, 45, 50, 60, 75].map((mins) => {
                    const active = Number(todaySessionDuration) === mins;
                    return (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setTodaySessionDuration(String(mins))}
                        className={`px-2.5 py-2 rounded-xl border text-xs font-mono tabular-nums font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0F766E] border-[#0F766E] text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {mins}m
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Highlighted Live Internal Load Preview */}
            <div
              data-testid="today-session-load-preview"
              className="rounded-xl bg-amber-50/80 border border-amber-200 p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#92400E]">
                  <Flame className="w-3.5 h-3.5 text-[#D97706]" />
                  Carga interna de la sesión (automática)
                </span>
                {todayModalPreviewZone && (
                  <span className="px-2 py-0.5 rounded-md bg-white border border-amber-200 text-[11px] font-semibold text-[#92400E]">
                    {todayModalPreviewZone.label}
                  </span>
                )}
              </div>

              {todayModalPreviewLoadAu !== null && todayRpe !== null && todayModalDurationNum ? (
                <div className="flex flex-wrap items-baseline justify-between gap-2 pt-0.5">
                  <p className="font-mono tabular-nums text-2xl font-bold text-[#18181B]">
                    {todayModalPreviewLoadAu}{' '}
                    <span className="text-sm font-semibold text-[#92400E]">UA</span>
                  </p>
                  <p className="font-mono tabular-nums text-xs font-medium text-slate-700">
                    RPE hoy {todayRpe}/10 × {Math.round(todayModalDurationNum)} min
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-700 leading-relaxed">
                  El paciente aún no responde su Test RPE hoy. Al guardar{' '}
                  <span className="font-mono font-semibold">
                    {todayModalDurationNum ? `${Math.round(todayModalDurationNum)} min` : 'el tiempo'}
                  </span>
                  , la carga interna se calculará automáticamente en su cuadro de RPE apenas lo responda.
                </p>
              )}
            </div>

            {/* Modality & Pain EVA */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="quick-today-modality" className="block text-xs font-medium text-slate-700 mb-1">
                  Modalidad
                </label>
                <select
                  id="quick-today-modality"
                  value={todaySessionModality}
                  onChange={(e) => setTodaySessionModality(e.target.value as AppointmentModality)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                >
                  <option value="Consulta">En consulta</option>
                  <option value="Domicilio">A domicilio</option>
                  <option value="Online">Online</option>
                </select>
              </div>
              <div>
                <label htmlFor="quick-today-eva" className="block text-xs font-medium text-slate-700 mb-1">
                  Dolor EVA (0–10)
                </label>
                <input
                  id="quick-today-eva"
                  type="number"
                  min={0}
                  max={10}
                  value={todaySessionPainEva}
                  onChange={(e) => setTodaySessionPainEva(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-xl"
                />
              </div>
            </div>

            {/* Quick Therapy Selection */}
            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-700">
                Terapias aplicadas en sesión
              </span>
              <div className="flex flex-wrap gap-1.5">
                {SESSION_THERAPY_OPTIONS.slice(0, 6).map((therapy) => {
                  const selected = todaySessionTherapies.includes(therapy);
                  return (
                    <button
                      key={therapy}
                      type="button"
                      onClick={() => toggleTodaySessionTherapy(therapy)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'bg-teal-50 border-[#0F766E] text-[#0F766E]'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" />}
                      {therapy}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Brief Summary */}
            <div>
              <label htmlFor="quick-today-notes" className="block text-xs font-medium text-slate-700 mb-1">
                Resumen breve de la sesión (opcional)
              </label>
              <textarea
                id="quick-today-notes"
                rows={2}
                value={todaySessionNotes}
                onChange={(e) => setTodaySessionNotes(e.target.value)}
                placeholder="Ej. Progresión de fuerza unilateral y control motor sin dolor."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowTodaySessionModal(false);
                  setTodaySessionError(null);
                }}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                data-testid="save-today-session-btn"
                disabled={isSavingTodaySession}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
              >
                <BrandLogo variant="dark" size="btn" showWordmark={false} />
                {isSavingTodaySession
                  ? 'Guardando...'
                  : todayEvolution
                    ? 'Actualizar sesión de hoy'
                    : 'Guardar sesión de hoy'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
