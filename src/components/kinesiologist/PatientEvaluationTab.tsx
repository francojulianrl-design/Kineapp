import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  HeartPulse,
  Pencil,
  Plus,
  Scale,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import { BrandLogo } from '../BrandLogo';
import type {
  ClinicalEvaluation,
  EvaluationAnamnesis,
  EvaluationBodyComposition,
  EvaluationNeuroMsk,
  EvaluationPainAssessment,
  EvaluationPhysicalExam,
  EvaluationType,
  MuscleSide,
  MuscleStrengthEntry,
  PainCharacter,
  Patient,
  RomJointEntry,
} from '../../types/clinical';
import {
  MUSCLE_STRENGTH_OPTIONS,
  PAIN_CHARACTERS,
  ROM_JOINT_OPTIONS,
  calculateBmi,
  describeBodyScore,
  describeVisceralFatLevel,
  formatIsoDate,
  formatShortDateEs,
  resolveSyncedPatientDiagnoses,
  validateEvaluationInput,
} from '../../utils/clinicalMath';

type EvalSectionId = 1 | 2 | 3 | 4 | 5;

interface RomFormRow {
  id: string;
  jointLabel: string;
  activeDegrees: string;
  passiveDegrees: string;
  contralateralDegrees: string;
  endFeel: string;
}

interface StrengthFormRow {
  id: string;
  muscle: string;
  side: MuscleSide;
  daniels: string;
  dynamometry: string;
}

interface PatientEvaluationTabProps {
  patient: Patient;
  evaluations: ClinicalEvaluation[];
  onAddEvaluation: (
    data: Omit<ClinicalEvaluation, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>,
  ) => Promise<void>;
  onUpdateEvaluation: (
    evaluationId: string,
    data: Omit<ClinicalEvaluation, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>,
  ) => Promise<void>;
}

const SECTION_META: Array<{
  id: EvalSectionId;
  shortTitle: string;
  fullTitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 1, shortTitle: '1. Anamnesis', fullTitle: '1. Anamnesis y Antecedentes', icon: ClipboardList },
  { id: 2, shortTitle: '2. Dolor', fullTitle: '2. Evaluación del Dolor', icon: Activity },
  { id: 3, shortTitle: '3. Examen Físico', fullTitle: '3. Examen Físico', icon: HeartPulse },
  {
    id: 4,
    shortTitle: '4. Neuromusculoesquelética',
    fullTitle: '4. Evaluación Neuromusculoesquelética y Funcional',
    icon: Stethoscope,
  },
  {
    id: 5,
    shortTitle: '5. Composición Corporal',
    fullTitle: '5. Composición Corporal (Báscula Xiaomi)',
    icon: Scale,
  },
];

function makeRowId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function createRomRow(jointLabel = ''): RomFormRow {
  return {
    id: makeRowId('rom'),
    jointLabel,
    activeDegrees: '120',
    passiveDegrees: '',
    contralateralDegrees: '',
    endFeel: '',
  };
}

function createStrengthRow(muscle = ''): StrengthFormRow {
  return {
    id: makeRowId('str'),
    muscle,
    side: 'Bilateral',
    daniels: '4',
    dynamometry: '',
  };
}

function parseOptionalNumber(raw: string): number | undefined {
  const trimmed = raw.trim().replace(',', '.');
  if (trimmed === '') return undefined;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : Number.NaN;
}

function parseRequiredNumber(raw: string): number {
  const trimmed = raw.trim().replace(',', '.');
  if (trimmed === '') return Number.NaN;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : Number.NaN;
}

function formatEvaluationSaveError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  if (raw.includes('Missing or insufficient permissions') || raw.includes('permission-denied')) {
    return 'No se pudo guardar la evaluación por permisos o validación de datos. Verifica que tu sesión de kinesiólogo esté activa y que todos los campos numéricos estén dentro de rango.';
  }
  if (raw.includes('unavailable') || raw.includes('offline') || raw.includes('network')) {
    return 'Sin conexión con la base de datos en la nube. Revisa tu internet e intenta guardar nuevamente.';
  }
  if (raw.trim().length > 0 && !raw.trim().startsWith('{')) {
    return raw;
  }
  return 'Ocurrió un error al guardar la evaluación clínica. Revisa los datos e intenta nuevamente.';
}

function formatBodyMetric(value: number | undefined, suffix: string, decimals = 1): string {
  if (value === undefined || !Number.isFinite(value)) return '—';
  const formatted = decimals === 0 ? String(Math.round(value)) : value.toFixed(decimals);
  return `${formatted}${suffix}`;
}

function hasAnyValue(obj?: object): boolean {
  if (!obj) return false;
  return Object.values(obj).some((v) => {
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === 'number') return Number.isFinite(v);
    if (typeof v === 'string') return v.trim().length > 0;
    return false;
  });
}

function DetailRow({ label, value }: { label: string; value?: string | number | null }) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  return (
    <div>
      <dt className="text-[11px] font-medium text-slate-500">{label}</dt>
      <dd className="text-sm text-slate-800 leading-relaxed mt-0.5 whitespace-pre-line">{value}</dd>
    </div>
  );
}

function numToInput(value: number | undefined): string {
  return value !== undefined && Number.isFinite(value) ? String(value) : '';
}

export function PatientEvaluationTab({
  patient,
  evaluations,
  onAddEvaluation,
  onUpdateEvaluation,
}: PatientEvaluationTabProps) {
  const todayIso = useMemo(() => formatIsoDate(new Date()), []);
  const sortedEvaluations = useMemo(
    () => [...evaluations].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [evaluations],
  );

  const formRef = useRef<HTMLFormElement | null>(null);

  // Auto-open form when the patient has no evaluations yet (e.g. immediately after adding a patient)
  const [showForm, setShowForm] = useState(evaluations.length === 0);
  const [editingEvaluationId, setEditingEvaluationId] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<EvalSectionId>(1);
  const [expandedEvalId, setExpandedEvalId] = useState<string | null>(sortedEvaluations[0]?.id ?? null);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const editingEvaluation = useMemo(
    () => (editingEvaluationId ? evaluations.find((ev) => ev.id === editingEvaluationId) ?? null : null),
    [evaluations, editingEvaluationId],
  );

  const syncedDiagnoses = useMemo(
    () => resolveSyncedPatientDiagnoses(patient, evaluations),
    [patient, evaluations],
  );

  // Header metadata
  const [evalDate, setEvalDate] = useState(todayIso);
  const [evalType, setEvalType] = useState<EvaluationType>(evaluations.length === 0 ? 'Inicial' : 'Reevaluación');

  // 1. Anamnesis
  const [medicalDiagnosis, setMedicalDiagnosis] = useState(syncedDiagnoses.medicalDiagnosis);
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [presentIllness, setPresentIllness] = useState('');
  const [morbidHistory, setMorbidHistory] = useState('');
  const [surgicalTraumaHistory, setSurgicalTraumaHistory] = useState('');
  const [medications, setMedications] = useState('');
  const [habits, setHabits] = useState('');
  const [psychosocialContext, setPsychosocialContext] = useState('');

  // 2. Evaluación del Dolor
  const [painRestEva, setPainRestEva] = useState('1');
  const [painMovementEva, setPainMovementEva] = useState('3');
  const [painWorstEva, setPainWorstEva] = useState('');
  const [locationRadiation, setLocationRadiation] = useState('');
  const [painCharacters, setPainCharacters] = useState<PainCharacter[]>([]);
  const [behavior24h, setBehavior24h] = useState('');
  const [aggravatingFactors, setAggravatingFactors] = useState('');
  const [relievingFactors, setRelievingFactors] = useState('');

  // 3. Examen Físico
  const [vitalPA, setVitalPA] = useState('');
  const [vitalFC, setVitalFC] = useState('');
  const [vitalFR, setVitalFR] = useState('');
  const [vitalSpO2, setVitalSpO2] = useState('');
  const [generalState, setGeneralState] = useState('');
  const [posture, setPosture] = useState('');
  const [volumeTrophism, setVolumeTrophism] = useState('');
  const [localTemperature, setLocalTemperature] = useState('');
  const [softTissues, setSoftTissues] = useState('');
  const [edemaMeasurement, setEdemaMeasurement] = useState('');

  // 4. Neuromusculoesquelética y Funcional
  const [romRows, setRomRows] = useState<RomFormRow[]>(() => [createRomRow()]);
  const [strengthRows, setStrengthRows] = useState<StrengthFormRow[]>(() => [createStrengthRow()]);
  const [strengthNotes, setStrengthNotes] = useState('');
  const [flexibility, setFlexibility] = useState('');
  const [neuroSensitivity, setNeuroSensitivity] = useState('');
  const [neuroReflexes, setNeuroReflexes] = useState('');
  const [neuroToneAshworth, setNeuroToneAshworth] = useState('');
  const [specialTests, setSpecialTests] = useState('');
  const [gaitAnalysis, setGaitAnalysis] = useState('');
  const [functionalTestName, setFunctionalTestName] = useState('Evaluación funcional (TUG / Sit-to-Stand)');
  const [functionalScore, setFunctionalScore] = useState('75');
  const [functionalNotes, setFunctionalNotes] = useState('');
  const [clinicalSummary, setClinicalSummary] = useState(
    syncedDiagnoses.kinesicDiagnosisAndPrognosis,
  );

  // 5. Composición Corporal (Báscula Xiaomi)
  const [bcWeightKg, setBcWeightKg] = useState(
    patient.weightKg !== undefined ? String(patient.weightKg) : '',
  );
  const [bcHeightCm, setBcHeightCm] = useState(
    patient.heightCm !== undefined ? String(patient.heightCm) : '',
  );
  const [bcFatFreeMassKg, setBcFatFreeMassKg] = useState('');
  const [bcBodyScore, setBcBodyScore] = useState('');
  const [bcBodyFatPercent, setBcBodyFatPercent] = useState('');
  const [bcTotalFatMassKg, setBcTotalFatMassKg] = useState('');
  const [bcVisceralFatLevel, setBcVisceralFatLevel] = useState('');
  const [bcMuscleMassKg, setBcMuscleMassKg] = useState('');
  const [bcMusclePercent, setBcMusclePercent] = useState('');
  const [bcSkeletalMuscleMassKg, setBcSkeletalMuscleMassKg] = useState('');
  const [bcProteinMassKg, setBcProteinMassKg] = useState('');
  const [bcProteinPercent, setBcProteinPercent] = useState('');
  const [bcBodyWaterKg, setBcBodyWaterKg] = useState('');
  const [bcBodyWaterPercent, setBcBodyWaterPercent] = useState('');
  const [bcBoneMineralMassKg, setBcBoneMineralMassKg] = useState('');
  const [bcBoneMineralPercent, setBcBoneMineralPercent] = useState('');
  const [bcNotes, setBcNotes] = useState('');

  const formLiveBmi = useMemo(() => {
    const w = parseOptionalNumber(bcWeightKg);
    const h = parseOptionalNumber(bcHeightCm) ?? patient.heightCm;
    return calculateBmi(w, h);
  }, [bcWeightKg, bcHeightCm, patient.heightCm]);

  const groupedRomOptions = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const opt of ROM_JOINT_OPTIONS) {
      const list = map.get(opt.group) ?? [];
      list.push(opt.label);
      map.set(opt.group, list);
    }
    return Array.from(map.entries());
  }, []);

  // Reset form defaults only when switching to a different patient
  useEffect(() => {
    setShowForm(evaluations.length === 0);
    setEditingEvaluationId(null);
    setActiveSection(1);
    setEvalError(null);
    setSaveNotice(null);
    setEvalDate(todayIso);
    setEvalType(evaluations.length === 0 ? 'Inicial' : 'Reevaluación');
    setMedicalDiagnosis(syncedDiagnoses.medicalDiagnosis);
    setClinicalSummary(syncedDiagnoses.kinesicDiagnosisAndPrognosis);
    setBcWeightKg(patient.weightKg !== undefined ? String(patient.weightKg) : '');
    setBcHeightCm(patient.heightCm !== undefined ? String(patient.heightCm) : '');
    setExpandedEvalId(
      [...evaluations].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))[0]?.id ??
        null,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patient.id]);

  // Keep fresh defaults synchronized when form is closed (never clobbering an active new/edit session)
  useEffect(() => {
    if (showForm || editingEvaluationId) return;
    setEvalDate(todayIso);
    setEvalType(evaluations.length === 0 ? 'Inicial' : 'Reevaluación');
    setMedicalDiagnosis(syncedDiagnoses.medicalDiagnosis);
    setClinicalSummary(syncedDiagnoses.kinesicDiagnosisAndPrognosis);
    setBcWeightKg(patient.weightKg !== undefined ? String(patient.weightKg) : '');
    setBcHeightCm(patient.heightCm !== undefined ? String(patient.heightCm) : '');
  }, [
    showForm,
    editingEvaluationId,
    todayIso,
    evaluations.length,
    syncedDiagnoses.medicalDiagnosis,
    syncedDiagnoses.kinesicDiagnosisAndPrognosis,
    patient.weightKg,
    patient.heightCm,
  ]);

  const resetFormFields = () => {
    setActiveSection(1);
    setEvalDate(todayIso);
    setEvalType(evaluations.length === 0 ? 'Inicial' : 'Reevaluación');
    setMedicalDiagnosis(syncedDiagnoses.medicalDiagnosis);
    setChiefComplaint('');
    setPresentIllness('');
    setMorbidHistory('');
    setSurgicalTraumaHistory('');
    setMedications('');
    setHabits('');
    setPsychosocialContext('');

    setPainRestEva('1');
    setPainMovementEva('3');
    setPainWorstEva('');
    setLocationRadiation('');
    setPainCharacters([]);
    setBehavior24h('');
    setAggravatingFactors('');
    setRelievingFactors('');

    setVitalPA('');
    setVitalFC('');
    setVitalFR('');
    setVitalSpO2('');
    setGeneralState('');
    setPosture('');
    setVolumeTrophism('');
    setLocalTemperature('');
    setSoftTissues('');
    setEdemaMeasurement('');

    setRomRows([createRomRow()]);
    setStrengthRows([createStrengthRow()]);
    setStrengthNotes('');
    setFlexibility('');
    setNeuroSensitivity('');
    setNeuroReflexes('');
    setNeuroToneAshworth('');
    setSpecialTests('');
    setGaitAnalysis('');
    setFunctionalTestName('Evaluación funcional (TUG / Sit-to-Stand)');
    setFunctionalScore('75');
    setFunctionalNotes('');
    setClinicalSummary(syncedDiagnoses.kinesicDiagnosisAndPrognosis);

    setBcWeightKg(patient.weightKg !== undefined ? String(patient.weightKg) : '');
    setBcHeightCm(patient.heightCm !== undefined ? String(patient.heightCm) : '');
    setBcFatFreeMassKg('');
    setBcBodyScore('');
    setBcBodyFatPercent('');
    setBcTotalFatMassKg('');
    setBcVisceralFatLevel('');
    setBcMuscleMassKg('');
    setBcMusclePercent('');
    setBcSkeletalMuscleMassKg('');
    setBcProteinMassKg('');
    setBcProteinPercent('');
    setBcBodyWaterKg('');
    setBcBodyWaterPercent('');
    setBcBoneMineralMassKg('');
    setBcBoneMineralPercent('');
    setBcNotes('');
    setEvalError(null);
  };

  const startEditingEvaluation = (ev: ClinicalEvaluation, initialSection: EvalSectionId = 1) => {
    setEditingEvaluationId(ev.id);
    setSaveNotice(null);
    setEvalError(null);

    setEvalDate(ev.date);
    setEvalType(ev.type);

    // 1. Anamnesis
    setMedicalDiagnosis(ev.anamnesis?.medicalDiagnosis ?? '');
    setChiefComplaint(ev.anamnesis?.chiefComplaint ?? '');
    setPresentIllness(ev.anamnesis?.presentIllness ?? '');
    setMorbidHistory(ev.anamnesis?.morbidHistory ?? '');
    setSurgicalTraumaHistory(ev.anamnesis?.surgicalTraumaHistory ?? '');
    setMedications(ev.anamnesis?.medications ?? '');
    setHabits(ev.anamnesis?.habits ?? '');
    setPsychosocialContext(ev.anamnesis?.psychosocialContext ?? '');

    // 2. Dolor
    setPainRestEva(numToInput(ev.painRestEva) || '0');
    setPainMovementEva(numToInput(ev.painMovementEva) || '0');
    setPainWorstEva(numToInput(ev.painAssessment?.painWorstEva));
    setLocationRadiation(ev.painAssessment?.locationRadiation ?? '');
    setPainCharacters(ev.painAssessment?.character ?? []);
    setBehavior24h(ev.painAssessment?.behavior24h ?? '');
    setAggravatingFactors(ev.painAssessment?.aggravatingFactors ?? '');
    setRelievingFactors(ev.painAssessment?.relievingFactors ?? '');

    // 3. Examen Físico
    setVitalPA(ev.physicalExam?.vitalPA ?? '');
    setVitalFC(ev.physicalExam?.vitalFC ?? '');
    setVitalFR(ev.physicalExam?.vitalFR ?? '');
    setVitalSpO2(ev.physicalExam?.vitalSpO2 ?? '');
    setGeneralState(ev.physicalExam?.generalState ?? '');
    setPosture(ev.physicalExam?.posture ?? '');
    setVolumeTrophism(ev.physicalExam?.volumeTrophism ?? '');
    setLocalTemperature(ev.physicalExam?.localTemperature ?? '');
    setSoftTissues(ev.physicalExam?.softTissues ?? '');
    setEdemaMeasurement(ev.physicalExam?.edemaMeasurement ?? '');

    // 4. Neuromusculoesquelética y Funcional
    const existingRomEntries = ev.neuroMsk?.romEntries;
    if (existingRomEntries && existingRomEntries.length > 0) {
      setRomRows(
        existingRomEntries.map((rom) => ({
          id: rom.id || makeRowId('rom'),
          jointLabel: rom.jointLabel ?? '',
          activeDegrees: numToInput(rom.activeDegrees),
          passiveDegrees: numToInput(rom.passiveDegrees),
          contralateralDegrees: numToInput(rom.contralateralDegrees),
          endFeel: rom.endFeel ?? '',
        })),
      );
    } else {
      setRomRows([
        {
          id: makeRowId('rom'),
          jointLabel: ev.romJointLabel ?? '',
          activeDegrees: numToInput(ev.romDegrees),
          passiveDegrees: numToInput(ev.neuroMsk?.romPassiveDegrees),
          contralateralDegrees: numToInput(ev.neuroMsk?.romContralateralDegrees),
          endFeel: ev.neuroMsk?.endFeel ?? '',
        },
      ]);
    }

    const existingStrengthEntries = ev.neuroMsk?.strengthEntries;
    if (existingStrengthEntries && existingStrengthEntries.length > 0) {
      setStrengthRows(
        existingStrengthEntries.map((st) => ({
          id: st.id || makeRowId('str'),
          muscle: st.muscle ?? '',
          side: st.side ?? 'Bilateral',
          daniels: numToInput(st.daniels) || '4',
          dynamometry: st.dynamometry ?? '',
        })),
      );
    } else {
      setStrengthRows([
        {
          id: makeRowId('str'),
          muscle: '',
          side: 'Bilateral',
          daniels: numToInput(ev.strengthDaniels) || '4',
          dynamometry: '',
        },
      ]);
    }

    setStrengthNotes(ev.neuroMsk?.strengthNotes ?? '');
    setFlexibility(ev.neuroMsk?.flexibility ?? '');
    setNeuroSensitivity(ev.neuroMsk?.neuroSensitivity ?? '');
    setNeuroReflexes(ev.neuroMsk?.neuroReflexes ?? '');
    setNeuroToneAshworth(ev.neuroMsk?.neuroToneAshworth ?? '');
    setSpecialTests(ev.neuroMsk?.specialTests ?? '');
    setGaitAnalysis(ev.neuroMsk?.gaitAnalysis ?? '');
    setFunctionalTestName(ev.functionalTestName ?? '');
    setFunctionalScore(numToInput(ev.functionalScore) || '0');
    setFunctionalNotes(ev.neuroMsk?.functionalNotes ?? '');
    setClinicalSummary(ev.clinicalSummary ?? '');

    // 5. Composición Corporal (strictly hydrate from this evaluation to avoid phantom writes)
    const bc = ev.bodyComposition;
    setBcWeightKg(numToInput(bc?.weightKg));
    setBcHeightCm(numToInput(bc?.heightCm));
    setBcFatFreeMassKg(numToInput(bc?.fatFreeMassKg));
    setBcBodyScore(numToInput(bc?.bodyScore));
    setBcBodyFatPercent(numToInput(bc?.bodyFatPercent));
    setBcTotalFatMassKg(numToInput(bc?.totalFatMassKg));
    setBcVisceralFatLevel(numToInput(bc?.visceralFatLevel));
    setBcMuscleMassKg(numToInput(bc?.muscleMassKg));
    setBcMusclePercent(numToInput(bc?.musclePercent));
    setBcSkeletalMuscleMassKg(numToInput(bc?.skeletalMuscleMassKg));
    setBcProteinMassKg(numToInput(bc?.proteinMassKg));
    setBcProteinPercent(numToInput(bc?.proteinPercent));
    setBcBodyWaterKg(numToInput(bc?.bodyWaterKg));
    setBcBodyWaterPercent(numToInput(bc?.bodyWaterPercent));
    setBcBoneMineralMassKg(numToInput(bc?.boneMineralMassKg));
    setBcBoneMineralPercent(numToInput(bc?.boneMineralPercent));
    setBcNotes(bc?.notes ?? '');

    setActiveSection(initialSection);
    setShowForm(true);
    setExpandedEvalId(ev.id);
    window.requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleCloseForm = () => {
    setEditingEvaluationId(null);
    resetFormFields();
    setShowForm(false);
  };

  const sectionHasDraftContent: Record<EvalSectionId, boolean> = useMemo(
    () => ({
      1: Boolean(
        medicalDiagnosis.trim() ||
          chiefComplaint.trim() ||
          presentIllness.trim() ||
          morbidHistory.trim() ||
          surgicalTraumaHistory.trim() ||
          medications.trim() ||
          habits.trim() ||
          psychosocialContext.trim(),
      ),
      2: Boolean(
        painRestEva.trim() ||
          painMovementEva.trim() ||
          painWorstEva.trim() ||
          locationRadiation.trim() ||
          painCharacters.length > 0 ||
          behavior24h.trim() ||
          aggravatingFactors.trim() ||
          relievingFactors.trim(),
      ),
      3: Boolean(
        vitalPA.trim() ||
          vitalFC.trim() ||
          vitalFR.trim() ||
          vitalSpO2.trim() ||
          generalState.trim() ||
          posture.trim() ||
          volumeTrophism.trim() ||
          localTemperature.trim() ||
          softTissues.trim() ||
          edemaMeasurement.trim(),
      ),
      4: Boolean(
        clinicalSummary.trim() ||
          romRows.some((r) => r.jointLabel.trim()) ||
          strengthRows.some((r) => r.muscle.trim()) ||
          specialTests.trim() ||
          gaitAnalysis.trim() ||
          functionalNotes.trim(),
      ),
      5: Boolean(
        bcWeightKg.trim() ||
          bcHeightCm.trim() ||
          bcFatFreeMassKg.trim() ||
          bcBodyScore.trim() ||
          bcBodyFatPercent.trim() ||
          bcTotalFatMassKg.trim() ||
          bcVisceralFatLevel.trim() ||
          bcMuscleMassKg.trim() ||
          bcMusclePercent.trim() ||
          bcSkeletalMuscleMassKg.trim() ||
          bcProteinMassKg.trim() ||
          bcProteinPercent.trim() ||
          bcBodyWaterKg.trim() ||
          bcBodyWaterPercent.trim() ||
          bcBoneMineralMassKg.trim() ||
          bcBoneMineralPercent.trim() ||
          bcNotes.trim(),
      ),
    }),
    [
      medicalDiagnosis,
      chiefComplaint,
      presentIllness,
      morbidHistory,
      surgicalTraumaHistory,
      medications,
      habits,
      psychosocialContext,
      painRestEva,
      painMovementEva,
      painWorstEva,
      locationRadiation,
      painCharacters,
      behavior24h,
      aggravatingFactors,
      relievingFactors,
      vitalPA,
      vitalFC,
      vitalFR,
      vitalSpO2,
      generalState,
      posture,
      volumeTrophism,
      localTemperature,
      softTissues,
      edemaMeasurement,
      clinicalSummary,
      romRows,
      strengthRows,
      specialTests,
      gaitAnalysis,
      functionalNotes,
      bcWeightKg,
      bcHeightCm,
      bcFatFreeMassKg,
      bcBodyScore,
      bcBodyFatPercent,
      bcTotalFatMassKg,
      bcVisceralFatLevel,
      bcMuscleMassKg,
      bcMusclePercent,
      bcSkeletalMuscleMassKg,
      bcProteinMassKg,
      bcProteinPercent,
      bcBodyWaterKg,
      bcBodyWaterPercent,
      bcBoneMineralMassKg,
      bcBoneMineralPercent,
      bcNotes,
    ],
  );

  const togglePainCharacter = (ch: PainCharacter) => {
    setPainCharacters((prev) =>
      prev.includes(ch) ? prev.filter((item) => item !== ch) : [...prev, ch],
    );
  };

  // --- ROM multi-joint helpers ---
  const addRomRowWithPreset = (presetLabel: string) => {
    setRomRows((prev) => {
      if (prev.length >= 15) return prev;
      if (presetLabel && prev.length === 1 && prev[0].jointLabel.trim() === '') {
        return [{ ...prev[0], jointLabel: presetLabel }];
      }
      return [...prev, createRomRow(presetLabel)];
    });
  };

  const updateRomRow = (id: string, patch: Partial<RomFormRow>) => {
    setRomRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const removeRomRow = (id: string) => {
    setRomRows((prev) => (prev.length <= 1 ? prev : prev.filter((row) => row.id !== id)));
  };

  // --- Strength multi-muscle helpers ---
  const addStrengthRowWithPreset = (presetMuscle: string) => {
    setStrengthRows((prev) => {
      if (prev.length >= 20) return prev;
      if (presetMuscle && prev.length === 1 && prev[0].muscle.trim() === '') {
        return [{ ...prev[0], muscle: presetMuscle }];
      }
      return [...prev, createStrengthRow(presetMuscle)];
    });
  };

  const updateStrengthRow = (id: string, patch: Partial<StrengthFormRow>) => {
    setStrengthRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const removeStrengthRow = (id: string) => {
    setStrengthRows((prev) => (prev.length <= 1 ? prev : prev.filter((row) => row.id !== id)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPainRest = parseRequiredNumber(painRestEva);
    const parsedPainMove = parseRequiredNumber(painMovementEva);
    const parsedPainWorst = parseOptionalNumber(painWorstEva);
    const parsedFunctionalScore = parseRequiredNumber(functionalScore);

    const parsedRomEntries: RomJointEntry[] = romRows.map((row, idx) => ({
      id: row.id,
      jointLabel:
        row.jointLabel.trim() || (romRows.length === 1 && idx === 0 ? 'Segmento evaluado' : ''),
      activeDegrees: parseRequiredNumber(row.activeDegrees),
      passiveDegrees: parseOptionalNumber(row.passiveDegrees),
      contralateralDegrees: parseOptionalNumber(row.contralateralDegrees),
      endFeel: row.endFeel.trim() || undefined,
    }));

    const primaryRom = parsedRomEntries[0];

    const namedStrengthRows = strengthRows.filter(
      (row, idx) => row.muscle.trim().length > 0 || (strengthRows.length > 1 && idx > 0),
    );
    const parsedStrengthEntries: MuscleStrengthEntry[] = namedStrengthRows.map((row) => ({
      id: row.id,
      muscle: row.muscle.trim(),
      side: row.side,
      daniels: parseRequiredNumber(row.daniels),
      dynamometry: row.dynamometry.trim() || undefined,
    }));

    const primaryDaniels = parseRequiredNumber(strengthRows[0]?.daniels ?? '4');

    const effectiveSummary =
      clinicalSummary.trim() ||
      (chiefComplaint.trim()
        ? `Motivo de consulta: ${chiefComplaint.trim().slice(0, 750)}`
        : '');

    const bodyComposition: EvaluationBodyComposition = {
      weightKg: parseOptionalNumber(bcWeightKg),
      heightCm: parseOptionalNumber(bcHeightCm),
      fatFreeMassKg: parseOptionalNumber(bcFatFreeMassKg),
      bodyScore: parseOptionalNumber(bcBodyScore),
      bodyFatPercent: parseOptionalNumber(bcBodyFatPercent),
      totalFatMassKg: parseOptionalNumber(bcTotalFatMassKg),
      visceralFatLevel: parseOptionalNumber(bcVisceralFatLevel),
      muscleMassKg: parseOptionalNumber(bcMuscleMassKg),
      musclePercent: parseOptionalNumber(bcMusclePercent),
      skeletalMuscleMassKg: parseOptionalNumber(bcSkeletalMuscleMassKg),
      proteinMassKg: parseOptionalNumber(bcProteinMassKg),
      proteinPercent: parseOptionalNumber(bcProteinPercent),
      bodyWaterKg: parseOptionalNumber(bcBodyWaterKg),
      bodyWaterPercent: parseOptionalNumber(bcBodyWaterPercent),
      boneMineralMassKg: parseOptionalNumber(bcBoneMineralMassKg),
      boneMineralPercent: parseOptionalNumber(bcBoneMineralPercent),
      notes: bcNotes.trim() || undefined,
    };

    const hasBodyCompInput = Object.values(bodyComposition).some(
      (v) => v !== undefined && (typeof v !== 'string' || v.length > 0),
    );

    const err = validateEvaluationInput({
      date: evalDate,
      painRestEva: parsedPainRest,
      painMovementEva: parsedPainMove,
      painWorstEva: parsedPainWorst,
      romDegrees: primaryRom.activeDegrees,
      romPassiveDegrees: primaryRom.passiveDegrees,
      romContralateralDegrees: primaryRom.contralateralDegrees,
      romJointLabel: primaryRom.jointLabel,
      romEntries: parsedRomEntries,
      strengthDaniels: primaryDaniels,
      strengthEntries: parsedStrengthEntries.length > 0 ? parsedStrengthEntries : undefined,
      functionalTestName,
      functionalScore: parsedFunctionalScore,
      clinicalSummary: effectiveSummary,
      bodyComposition: hasBodyCompInput ? bodyComposition : undefined,
    });

    if (err) {
      setEvalError(err);
      if (err.includes('EVA')) {
        setActiveSection(2);
      } else if (
        err.includes('ROM') ||
        err.includes('Daniels') ||
        err.includes('músculo') ||
        err.includes('funcional') ||
        err.includes('articulación') ||
        err.includes('conclusión')
      ) {
        setActiveSection(4);
      } else if (
        err.includes('peso') ||
        err.includes('estatura') ||
        err.includes('puntuación') ||
        err.includes('grasa') ||
        err.includes('muscular') ||
        err.includes('proteína') ||
        err.includes('agua') ||
        err.includes('óseo') ||
        err.includes('observaciones')
      ) {
        setActiveSection(5);
      }
      return;
    }

    const anamnesis: EvaluationAnamnesis = {
      medicalDiagnosis: medicalDiagnosis.trim() || undefined,
      chiefComplaint: chiefComplaint.trim() || undefined,
      presentIllness: presentIllness.trim() || undefined,
      morbidHistory: morbidHistory.trim() || undefined,
      surgicalTraumaHistory: surgicalTraumaHistory.trim() || undefined,
      medications: medications.trim() || undefined,
      habits: habits.trim() || undefined,
      psychosocialContext: psychosocialContext.trim() || undefined,
    };

    const painAssessment: EvaluationPainAssessment = {
      painWorstEva: parsedPainWorst,
      locationRadiation: locationRadiation.trim() || undefined,
      character: painCharacters.length > 0 ? painCharacters : undefined,
      behavior24h: behavior24h.trim() || undefined,
      aggravatingFactors: aggravatingFactors.trim() || undefined,
      relievingFactors: relievingFactors.trim() || undefined,
    };

    const physicalExam: EvaluationPhysicalExam = {
      vitalPA: vitalPA.trim() || undefined,
      vitalFC: vitalFC.trim() || undefined,
      vitalFR: vitalFR.trim() || undefined,
      vitalSpO2: vitalSpO2.trim() || undefined,
      generalState: generalState.trim() || undefined,
      posture: posture.trim() || undefined,
      volumeTrophism: volumeTrophism.trim() || undefined,
      localTemperature: localTemperature.trim() || undefined,
      softTissues: softTissues.trim() || undefined,
      edemaMeasurement: edemaMeasurement.trim() || undefined,
    };

    const neuroMsk: EvaluationNeuroMsk = {
      romPassiveDegrees: primaryRom.passiveDegrees,
      romContralateralDegrees: primaryRom.contralateralDegrees,
      endFeel: primaryRom.endFeel,
      romEntries: parsedRomEntries,
      strengthNotes: strengthNotes.trim() || undefined,
      strengthEntries: parsedStrengthEntries.length > 0 ? parsedStrengthEntries : undefined,
      flexibility: flexibility.trim() || undefined,
      neuroSensitivity: neuroSensitivity.trim() || undefined,
      neuroReflexes: neuroReflexes.trim() || undefined,
      neuroToneAshworth: neuroToneAshworth.trim() || undefined,
      specialTests: specialTests.trim() || undefined,
      gaitAnalysis: gaitAnalysis.trim() || undefined,
      functionalNotes: functionalNotes.trim() || undefined,
    };

    const evaluationPayload: Omit<
      ClinicalEvaluation,
      'id' | 'patientId' | 'kinesiologistId' | 'createdAt'
    > = {
      date: evalDate,
      type: evalType,
      painRestEva: parsedPainRest,
      painMovementEva: parsedPainMove,
      romDegrees: primaryRom.activeDegrees,
      romJointLabel: primaryRom.jointLabel,
      strengthDaniels: primaryDaniels,
      functionalTestName: functionalTestName.trim(),
      functionalScore: parsedFunctionalScore,
      clinicalSummary: effectiveSummary,
      anamnesis: hasAnyValue(anamnesis) ? anamnesis : undefined,
      painAssessment: hasAnyValue(painAssessment) ? painAssessment : undefined,
      physicalExam: hasAnyValue(physicalExam) ? physicalExam : undefined,
      neuroMsk: hasAnyValue(neuroMsk) ? neuroMsk : undefined,
      bodyComposition: hasAnyValue(bodyComposition) ? bodyComposition : undefined,
    };

    setEvalError(null);
    setIsSaving(true);
    try {
      if (editingEvaluationId) {
        const updatedId = editingEvaluationId;
        await onUpdateEvaluation(updatedId, evaluationPayload);
        setEditingEvaluationId(null);
        resetFormFields();
        setShowForm(false);
        setExpandedEvalId(updatedId);
        setSaveNotice(
          'Evaluación actualizada correctamente. Los nuevos datos ya se reflejan en la ficha clínica y en la app del paciente.',
        );
      } else {
        await onAddEvaluation(evaluationPayload);
        resetFormFields();
        setShowForm(false);
        setSaveNotice('Evaluación clínica guardada correctamente.');
      }
      window.setTimeout(() => setSaveNotice(null), 5000);
    } catch (saveError) {
      setEvalError(formatEvaluationSaveError(saveError));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-[#18181B]">
            Evaluación kinésica integral
          </h2>
          <p className="text-xs text-slate-500">
            Anamnesis, evaluación del dolor, examen físico, valoración neuromusculoesquelética y composición corporal. Puedes editar cualquier evaluación ya registrada para completar datos pendientes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (showForm) {
              handleCloseForm();
              return;
            }
            setEditingEvaluationId(null);
            resetFormFields();
            setShowForm(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#18181B] text-white text-xs font-medium hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showForm
            ? editingEvaluationId
              ? 'Cancelar edición'
              : 'Cerrar formulario'
            : 'Nueva evaluación'}
        </button>
      </div>

      {saveNotice && (
        <div
          role="status"
          data-testid="evaluation-saved-notice"
          className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-[#15803D] flex items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            {saveNotice}
          </span>
          <button
            type="button"
            onClick={() => setSaveNotice(null)}
            aria-label="Cerrar aviso"
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Structured 5-Section Clinical Evaluation Form */}
      {showForm && (
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          noValidate
          className={`bg-white border rounded-xl overflow-hidden ${
            editingEvaluationId ? 'border-teal-300 ring-1 ring-teal-200/70' : 'border-slate-200'
          }`}
        >
          {/* Top Bar: Date, Type */}
          <div
            className={`px-6 py-4 border-b flex flex-wrap items-end justify-between gap-4 ${
              editingEvaluationId
                ? 'bg-teal-50/70 border-teal-200/80'
                : 'bg-slate-50/80 border-slate-200'
            }`}
          >
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-sm font-semibold text-[#18181B]">
                  {editingEvaluation
                    ? `Editando evaluación ${editingEvaluation.type} (${formatShortDateEs(editingEvaluation.date)}) — ${patient.fullName}`
                    : `Ficha de evaluación — ${patient.fullName}`}
                </h3>
                {editingEvaluation && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-100 text-[#0F766E] text-[11px] font-semibold">
                    <Pencil className="w-3 h-3" />
                    Modo edición
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                {editingEvaluation
                  ? 'Modifica cualquier dato ya ingresado o completa secciones pendientes (como Composición Corporal) y guarda los cambios sobre esta misma evaluación.'
                  : 'Completa las secciones clínicas y composición corporal (báscula Xiaomi) en la ficha del paciente.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label htmlFor="ev-date" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Fecha *
                </label>
                <input
                  id="ev-date"
                  type="date"
                  value={evalDate}
                  onChange={(e) => setEvalDate(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label htmlFor="ev-type" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Instancia *
                </label>
                <select
                  id="ev-type"
                  value={evalType}
                  onChange={(e) => setEvalType(e.target.value as EvaluationType)}
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value="Inicial">Inicial</option>
                  <option value="Reevaluación">Reevaluación</option>
                  <option value="Alta">Alta</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section Switcher Bar */}
          <div
            role="tablist"
            aria-label="Secciones de la evaluación kinésica"
            className="grid grid-cols-2 lg:grid-cols-5 border-b border-slate-200 bg-white"
          >
            {SECTION_META.map((sec) => {
              const Icon = sec.icon;
              const isCurrent = activeSection === sec.id;
              const hasData = sectionHasDraftContent[sec.id];
              return (
                <button
                  key={sec.id}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  onClick={() => setActiveSection(sec.id)}
                  className={`flex items-center justify-center lg:justify-start gap-2 px-4 py-3 text-xs font-medium border-b-2 transition-colors text-left cursor-pointer ${
                    isCurrent
                      ? 'border-[#0F766E] text-[#0F766E] bg-teal-50/40'
                      : 'border-transparent text-slate-600 hover:text-[#18181B] hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{sec.shortTitle}</span>
                  {hasData ? (
                    <span
                      title="Sección con datos ingresados"
                      className="ml-auto w-2 h-2 rounded-full bg-emerald-500 shrink-0"
                    />
                  ) : (
                    editingEvaluationId && (
                      <span
                        title="Sección sin datos aún"
                        className="ml-auto w-2 h-2 rounded-full bg-amber-300 shrink-0"
                      />
                    )
                  )}
                </button>
              );
            })}
          </div>

          <div className="p-6 space-y-5">
            {evalError && (
              <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#B91C1C]">
                {evalError}
              </div>
            )}

            {/* SECTION 1: ANAMNESIS */}
            {activeSection === 1 && (
              <div className="space-y-5">
                <div className="pb-2 border-b border-slate-100">
                  <h4 className="font-display text-sm font-semibold text-[#18181B]">
                    1. Anamnesis y Antecedentes
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Diagnóstico médico, motivo de consulta, anamnesis próxima y remota.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="ev-med-diag" className="block text-xs font-medium text-slate-700 mb-1">
                      Diagnóstico médico
                    </label>
                    <input
                      id="ev-med-diag"
                      type="text"
                      value={medicalDiagnosis}
                      onChange={(e) => setMedicalDiagnosis(e.target.value)}
                      placeholder="Patología de base o motivo de derivación"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="ev-chief" className="block text-xs font-medium text-slate-700 mb-1">
                      Motivo de consulta (en palabras del paciente)
                    </label>
                    <input
                      id="ev-chief"
                      type="text"
                      value={chiefComplaint}
                      onChange={(e) => setChiefComplaint(e.target.value)}
                      placeholder="Qué es lo que más le molesta o limita hoy"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="ev-present-illness" className="block text-xs font-medium text-slate-700 mb-1">
                    Anamnesis próxima
                  </label>
                  <textarea
                    id="ev-present-illness"
                    rows={3}
                    value={presentIllness}
                    onChange={(e) => setPresentIllness(e.target.value)}
                    placeholder="Mecanismo de lesión o inicio de síntomas, tiempo de evolución, tratamientos previos y exámenes complementarios (RX, RM, ECO, espirometría, etc.)"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Anamnesis remota
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="ev-morbid" className="block text-xs font-medium text-slate-700 mb-1">
                        Antecedentes mórbidos
                      </label>
                      <textarea
                        id="ev-morbid"
                        rows={2}
                        value={morbidHistory}
                        onChange={(e) => setMorbidHistory(e.target.value)}
                        placeholder="HTA, DM, asma, patologías autoinmunes, etc."
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-surgical" className="block text-xs font-medium text-slate-700 mb-1">
                        Antecedentes quirúrgicos y traumatológicos previos
                      </label>
                      <textarea
                        id="ev-surgical"
                        rows={2}
                        value={surgicalTraumaHistory}
                        onChange={(e) => setSurgicalTraumaHistory(e.target.value)}
                        placeholder="Cirugías, fracturas, esguinces o lesiones previas"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="ev-meds" className="block text-xs font-medium text-slate-700 mb-1">
                        Fármacos actuales (dosis y frecuencia)
                      </label>
                      <textarea
                        id="ev-meds"
                        rows={2}
                        value={medications}
                        onChange={(e) => setMedications(e.target.value)}
                        placeholder="Ej. Losartán 50 mg/día, Paracetamol 500 mg SOS"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-habits" className="block text-xs font-medium text-slate-700 mb-1">
                        Hábitos
                      </label>
                      <textarea
                        id="ev-habits"
                        rows={2}
                        value={habits}
                        onChange={(e) => setHabits(e.target.value)}
                        placeholder="Tabaco, alcohol, actividad física, calidad del sueño"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="ev-psychosocial" className="block text-xs font-medium text-slate-700 mb-1">
                      Contexto psicosocial y red de apoyo
                    </label>
                    <textarea
                      id="ev-psychosocial"
                      rows={2}
                      value={psychosocialContext}
                      onChange={(e) => setPsychosocialContext(e.target.value)}
                      placeholder="Con quién vive, red de apoyo, ocupación y barreras arquitectónicas en casa/trabajo"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 2: EVALUACIÓN DEL DOLOR */}
            {activeSection === 2 && (
              <div className="space-y-5">
                <div className="pb-2 border-b border-slate-100">
                  <h4 className="font-display text-sm font-semibold text-[#18181B]">
                    2. Evaluación del Dolor
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Intensidad EVA / ENA (0 a 10), localización, carácter, comportamiento 24 h y factores moduladores.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="ev-prest" className="block text-xs font-medium text-slate-700 mb-1">
                      EVA / ENA en reposo (0–10) *
                    </label>
                    <input
                      id="ev-prest"
                      type="number"
                      min={0}
                      max={10}
                      value={painRestEva}
                      onChange={(e) => setPainRestEva(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="ev-pmove" className="block text-xs font-medium text-slate-700 mb-1">
                      EVA / ENA en movimiento (0–10) *
                    </label>
                    <input
                      id="ev-pmove"
                      type="number"
                      min={0}
                      max={10}
                      value={painMovementEva}
                      onChange={(e) => setPainMovementEva(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="ev-pworst" className="block text-xs font-medium text-slate-700 mb-1">
                      EVA / ENA en su peor momento (0–10)
                    </label>
                    <input
                      id="ev-pworst"
                      type="number"
                      min={0}
                      max={10}
                      value={painWorstEva}
                      onChange={(e) => setPainWorstEva(e.target.value)}
                      placeholder="0 a 10"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="ev-pain-loc" className="block text-xs font-medium text-slate-700 mb-1">
                    Localización e irradiación
                  </label>
                  <input
                    id="ev-pain-loc"
                    type="text"
                    value={locationRadiation}
                    onChange={(e) => setLocationRadiation(e.target.value)}
                    placeholder="Zona exacta del dolor y si se proyecta o irradia hacia otro segmento"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-2">
                    Tipo / Carácter del dolor
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {PAIN_CHARACTERS.map((char) => {
                      const active = painCharacters.includes(char);
                      return (
                        <button
                          key={char}
                          type="button"
                          aria-pressed={active}
                          onClick={() => togglePainCharacter(char)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                            active
                              ? 'bg-[#0F766E] text-white border-[#0F766E]'
                              : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
                          }`}
                        >
                          {char}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label htmlFor="ev-behavior-24h" className="block text-xs font-medium text-slate-700 mb-1">
                    Comportamiento (24 horas)
                  </label>
                  <textarea
                    id="ev-behavior-24h"
                    rows={2}
                    value={behavior24h}
                    onChange={(e) => setBehavior24h(e.target.value)}
                    placeholder="¿Empeora en la mañana (rigidez matutina), al final del día o despierta al paciente en la noche?"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="ev-aggravating" className="block text-xs font-medium text-slate-700 mb-1">
                      Factores agravantes (qué lo empeora)
                    </label>
                    <textarea
                      id="ev-aggravating"
                      rows={2}
                      value={aggravatingFactors}
                      onChange={(e) => setAggravatingFactors(e.target.value)}
                      placeholder="Movimientos, posturas o cargas que aumentan el dolor"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="ev-relieving" className="block text-xs font-medium text-slate-700 mb-1">
                      Factores atenuantes (qué lo alivia)
                    </label>
                    <textarea
                      id="ev-relieving"
                      rows={2}
                      value={relievingFactors}
                      onChange={(e) => setRelievingFactors(e.target.value)}
                      placeholder="Posiciones de descarga, frío/calor, movimiento suave, fármacos"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 3: EXAMEN FÍSICO */}
            {activeSection === 3 && (
              <div className="space-y-5">
                <div className="pb-2 border-b border-slate-100">
                  <h4 className="font-display text-sm font-semibold text-[#18181B]">
                    3. Examen Físico
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Signos vitales (si corresponde), inspección / observación clínica y palpación.
                  </p>
                </div>

                {/* Signos Vitales */}
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Signos Vitales (si corresponde)
                  </p>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div>
                      <label htmlFor="ev-vital-pa" className="block text-xs font-medium text-slate-700 mb-1">
                        Presión Arterial (PA)
                      </label>
                      <input
                        id="ev-vital-pa"
                        type="text"
                        value={vitalPA}
                        onChange={(e) => setVitalPA(e.target.value)}
                        placeholder="Ej. 120/75 mmHg"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-vital-fc" className="block text-xs font-medium text-slate-700 mb-1">
                        Frecuencia Cardíaca (FC)
                      </label>
                      <input
                        id="ev-vital-fc"
                        type="text"
                        value={vitalFC}
                        onChange={(e) => setVitalFC(e.target.value)}
                        placeholder="Ej. 68 lpm"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-vital-fr" className="block text-xs font-medium text-slate-700 mb-1">
                        Frecuencia Respiratoria (FR)
                      </label>
                      <input
                        id="ev-vital-fr"
                        type="text"
                        value={vitalFR}
                        onChange={(e) => setVitalFR(e.target.value)}
                        placeholder="Ej. 15 rpm"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-vital-spo2" className="block text-xs font-medium text-slate-700 mb-1">
                        Saturación O₂ (SpO₂)
                      </label>
                      <input
                        id="ev-vital-spo2"
                        type="text"
                        value={vitalSpO2}
                        onChange={(e) => setVitalSpO2(e.target.value)}
                        placeholder="Ej. 99%"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                  </div>
                </div>

                {/* Inspección (Observación) */}
                <div className="pt-3 border-t border-slate-100 space-y-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Inspección (Observación)
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="ev-general-state" className="block text-xs font-medium text-slate-700 mb-1">
                        Estado general y ayudas técnicas
                      </label>
                      <textarea
                        id="ev-general-state"
                        rows={2}
                        value={generalState}
                        onChange={(e) => setGeneralState(e.target.value)}
                        placeholder="Nivel de conciencia, estado de ánimo, uso de bastón, órtesis o silla de ruedas"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-posture" className="block text-xs font-medium text-slate-700 mb-1">
                        Postura (planos anterior, posterior y lateral)
                      </label>
                      <textarea
                        id="ev-posture"
                        rows={2}
                        value={posture}
                        onChange={(e) => setPosture(e.target.value)}
                        placeholder="Asimetrías, alineación de segmentos, descargas o compensaciones"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-volume" className="block text-xs font-medium text-slate-700 mb-1">
                        Volumen y trofismo
                      </label>
                      <textarea
                        id="ev-volume"
                        rows={2}
                        value={volumeTrophism}
                        onChange={(e) => setVolumeTrophism(e.target.value)}
                        placeholder="Presencia de edema, inflamación o atrofia muscular visible"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                {/* Palpación */}
                <div className="pt-3 border-t border-slate-100 space-y-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Palpación
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="ev-temp" className="block text-xs font-medium text-slate-700 mb-1">
                        Temperatura local
                      </label>
                      <input
                        id="ev-temp"
                        type="text"
                        value={localTemperature}
                        onChange={(e) => setLocalTemperature(e.target.value)}
                        placeholder="Normal, aumentada (inflamatoria) o disminuida"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-soft-tissues" className="block text-xs font-medium text-slate-700 mb-1">
                        Tejidos blandos
                      </label>
                      <textarea
                        id="ev-soft-tissues"
                        rows={2}
                        value={softTissues}
                        onChange={(e) => setSoftTissues(e.target.value)}
                        placeholder="Tono muscular, contracturas, puntos gatillo (trigger points), crepitaciones o adherencias"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-edema" className="block text-xs font-medium text-slate-700 mb-1">
                        Edema / Perimetría comparativa
                      </label>
                      <textarea
                        id="ev-edema"
                        rows={2}
                        value={edemaMeasurement}
                        onChange={(e) => setEdemaMeasurement(e.target.value)}
                        placeholder="Signo de la fóvea o medición perimetral con cinta métrica comparativa bilateral"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 4: EVALUACIÓN NEUROMUSCULOESQUELÉTICA Y FUNCIONAL */}
            {activeSection === 4 && (
              <div className="space-y-6">
                <div className="pb-2 border-b border-slate-100">
                  <h4 className="font-display text-sm font-semibold text-[#18181B]">
                    4. Evaluación Neuromusculoesquelética y Funcional
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Agrega todas las articulaciones (ROM) y grupos musculares (Daniels/MRC) que necesites evaluar.
                  </p>
                </div>

                {/* MULTI-JOINT ROM (GONIOMETRÍA) */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Rango de Movimiento (ROM — Goniometría)
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor="ev-rom-preset" className="sr-only">
                        Elegir articulación para agregar a ROM
                      </label>
                      <select
                        id="ev-rom-preset"
                        value=""
                        disabled={romRows.length >= 15}
                        onChange={(e) => {
                          if (e.target.value) {
                            addRomRowWithPreset(e.target.value);
                          }
                        }}
                        className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 disabled:opacity-50"
                      >
                        <option value="">+ Elegir articulación...</option>
                        {groupedRomOptions.map(([group, labels]) => (
                          <optgroup key={group} label={group}>
                            {labels.map((label) => (
                              <option key={label} value={label}>
                                {label}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={romRows.length >= 15}
                        onClick={() => addRomRowWithPreset('')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-[#18181B] hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Agregar articulación
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {romRows.map((row, idx) => (
                      <div
                        key={row.id}
                        className="bg-slate-50/70 border border-slate-200 rounded-lg p-3.5 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#0F766E] font-mono tabular-nums">
                            Articulación #{idx + 1}
                            {idx === 0 ? ' (Principal para comparativa)' : ''}
                          </span>
                          {romRows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeRomRow(row.id)}
                              aria-label={`Quitar articulación ${idx + 1}`}
                              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#B91C1C]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Quitar
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                          <div className="sm:col-span-2">
                            <label
                              htmlFor={`ev-joint-${idx}`}
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              Articulación / Movimiento *
                            </label>
                            <input
                              id={`ev-joint-${idx}`}
                              type="text"
                              value={row.jointLabel}
                              onChange={(e) => updateRomRow(row.id, { jointLabel: e.target.value })}
                              placeholder="Ej. Flexión rodilla derecha"
                              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`ev-rom-act-${idx}`}
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              ROM Activo (°) *
                            </label>
                            <input
                              id={`ev-rom-act-${idx}`}
                              type="number"
                              min={0}
                              max={360}
                              value={row.activeDegrees}
                              onChange={(e) => updateRomRow(row.id, { activeDegrees: e.target.value })}
                              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`ev-rom-pas-${idx}`}
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              ROM Pasivo (°)
                            </label>
                            <input
                              id={`ev-rom-pas-${idx}`}
                              type="number"
                              min={0}
                              max={360}
                              value={row.passiveDegrees}
                              onChange={(e) => updateRomRow(row.id, { passiveDegrees: e.target.value })}
                              placeholder="Opcional"
                              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`ev-rom-con-${idx}`}
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              Contralateral (°)
                            </label>
                            <input
                              id={`ev-rom-con-${idx}`}
                              type="number"
                              min={0}
                              max={360}
                              value={row.contralateralDegrees}
                              onChange={(e) =>
                                updateRomRow(row.id, { contralateralDegrees: e.target.value })
                              }
                              placeholder="Comparativo"
                              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor={`ev-endfeel-${idx}`}
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Sensación terminal (End-feel)
                          </label>
                          <input
                            id={`ev-endfeel-${idx}`}
                            type="text"
                            value={row.endFeel}
                            onChange={(e) => updateRomRow(row.id, { endFeel: e.target.value })}
                            placeholder="Ej. Firme elástico, blando, duro, vacío o limitado por dolor"
                            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* MULTI-MUSCLE STRENGTH & FLEXIBILITY */}
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Fuerza Muscular (Daniels / MRC) y Flexibilidad
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor="ev-muscle-preset" className="sr-only">
                        Elegir músculo para agregar a fuerza muscular
                      </label>
                      <select
                        id="ev-muscle-preset"
                        value=""
                        disabled={strengthRows.length >= 20}
                        onChange={(e) => {
                          if (e.target.value) {
                            addStrengthRowWithPreset(e.target.value);
                          }
                        }}
                        className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 disabled:opacity-50"
                      >
                        <option value="">+ Elegir músculo...</option>
                        {MUSCLE_STRENGTH_OPTIONS.map((muscle) => (
                          <option key={muscle} value={muscle}>
                            {muscle}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={strengthRows.length >= 20}
                        onClick={() => addStrengthRowWithPreset('')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-[#18181B] hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Agregar músculo
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {strengthRows.map((row, idx) => (
                      <div
                        key={row.id}
                        className="bg-slate-50/70 border border-slate-200 rounded-lg p-3.5 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#0F766E] font-mono tabular-nums">
                            Músculo #{idx + 1}
                            {idx === 0 ? ' (Principal para comparativa)' : ''}
                          </span>
                          {strengthRows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeStrengthRow(row.id)}
                              aria-label={`Quitar músculo ${idx + 1}`}
                              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#B91C1C]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Quitar
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
                          <div className="lg:col-span-4">
                            <label
                              htmlFor={`ev-muscle-${idx}`}
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              Músculo / Grupo muscular
                            </label>
                            <input
                              id={`ev-muscle-${idx}`}
                              type="text"
                              value={row.muscle}
                              onChange={(e) => updateStrengthRow(row.id, { muscle: e.target.value })}
                              placeholder="Ej. Cuádriceps, Glúteo medio..."
                              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                            />
                          </div>
                          <div className="lg:col-span-2">
                            <label
                              htmlFor={`ev-side-${idx}`}
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              Lado
                            </label>
                            <select
                              id={`ev-side-${idx}`}
                              value={row.side}
                              onChange={(e) =>
                                updateStrengthRow(row.id, { side: e.target.value as MuscleSide })
                              }
                              className="w-full px-2.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                            >
                              <option value="Derecho">Derecho</option>
                              <option value="Izquierdo">Izquierdo</option>
                              <option value="Bilateral">Bilateral</option>
                            </select>
                          </div>
                          <div className="lg:col-span-2">
                            <label
                              htmlFor={`ev-daniels-${idx}`}
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              Daniels (0–5) *
                            </label>
                            <input
                              id={`ev-daniels-${idx}`}
                              type="number"
                              step="0.5"
                              min={0}
                              max={5}
                              value={row.daniels}
                              onChange={(e) => updateStrengthRow(row.id, { daniels: e.target.value })}
                              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono"
                            />
                          </div>
                          <div className="lg:col-span-4">
                            <label
                              htmlFor={`ev-dyn-${idx}`}
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              Dinamometría / Observación
                            </label>
                            <input
                              id={`ev-dyn-${idx}`}
                              type="text"
                              value={row.dynamometry}
                              onChange={(e) =>
                                updateStrengthRow(row.id, { dynamometry: e.target.value })
                              }
                              placeholder="Ej. 32 kg / LSI 84% / dolor en contracción"
                              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                    <div>
                      <label htmlFor="ev-strength-notes" className="block text-xs font-medium text-slate-700 mb-1">
                        Observaciones generales de fuerza
                      </label>
                      <input
                        id="ev-strength-notes"
                        type="text"
                        value={strengthNotes}
                        onChange={(e) => setStrengthNotes(e.target.value)}
                        placeholder="Asimetrías globales, fatiga precoz o compensaciones observadas"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-flexibility" className="block text-xs font-medium text-slate-700 mb-1">
                        Flexibilidad y acortamientos (pruebas de longitud muscular)
                      </label>
                      <input
                        id="ev-flexibility"
                        type="text"
                        value={flexibility}
                        onChange={(e) => setFlexibility(e.target.value)}
                        placeholder="Ej. Thomas, Ober, ángulo poplíteo, Ely, longitud gastrocnemio"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                {/* Evaluación Neurológica */}
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Evaluación Neurológica (si aplica)
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="ev-neuro-sens" className="block text-xs font-medium text-slate-700 mb-1">
                        Sensibilidad superficial y profunda (dermatomas)
                      </label>
                      <input
                        id="ev-neuro-sens"
                        type="text"
                        value={neuroSensitivity}
                        onChange={(e) => setNeuroSensitivity(e.target.value)}
                        placeholder="Conservada, hipoestesia, parestesias..."
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-neuro-rot" className="block text-xs font-medium text-slate-700 mb-1">
                        Reflejos osteotendinosos (ROT)
                      </label>
                      <input
                        id="ev-neuro-rot"
                        type="text"
                        value={neuroReflexes}
                        onChange={(e) => setNeuroReflexes(e.target.value)}
                        placeholder="Ej. Rotuliano ++/++, Aquiliano ++/++"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-neuro-tone" className="block text-xs font-medium text-slate-700 mb-1">
                        Tono (Escala de Ashworth modificada)
                      </label>
                      <input
                        id="ev-neuro-tone"
                        type="text"
                        value={neuroToneAshworth}
                        onChange={(e) => setNeuroToneAshworth(e.target.value)}
                        placeholder="Normal / Grado 0 a 4 si hay espasticidad"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                {/* Pruebas Especiales y Control Motor / Marcha */}
                <div className="pt-3 border-t border-slate-100 space-y-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Pruebas Especiales, Control Motor, Equilibrio y Marcha
                  </p>
                  <div>
                    <label htmlFor="ev-special-tests" className="block text-xs font-medium text-slate-700 mb-1">
                      Pruebas especiales (ortopédicas, estabilidad articular o neurodinámicas)
                    </label>
                    <textarea
                      id="ev-special-tests"
                      rows={2}
                      value={specialTests}
                      onChange={(e) => setSpecialTests(e.target.value)}
                      placeholder="Ej. Lachman, McMurray, Hawkins, Jobe, Lasègue (SLR), Slump test..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label htmlFor="ev-gait" className="block text-xs font-medium text-slate-700 mb-1">
                      Análisis cualitativo de las fases de la marcha
                    </label>
                    <textarea
                      id="ev-gait"
                      rows={2}
                      value={gaitAnalysis}
                      onChange={(e) => setGaitAnalysis(e.target.value)}
                      placeholder="Contacto inicial, apoyo medio, despegue, simetría de paso, claudicación o compensaciones"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="md:col-span-2">
                      <label htmlFor="ev-fname" className="block text-xs font-medium text-slate-700 mb-1">
                        Prueba funcional estandarizada *
                      </label>
                      <input
                        id="ev-fname"
                        type="text"
                        value={functionalTestName}
                        onChange={(e) => setFunctionalTestName(e.target.value)}
                        placeholder="Ej. TUG, Test de Romberg, Sit-to-Stand, Marcha 6 min, Lysholm, Oswestry"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-fscore" className="block text-xs font-medium text-slate-700 mb-1">
                        Puntaje funcional (%) *
                      </label>
                      <input
                        id="ev-fscore"
                        type="number"
                        min={0}
                        max={100}
                        value={functionalScore}
                        onChange={(e) => setFunctionalScore(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="ev-func-notes" className="block text-xs font-medium text-slate-700 mb-1">
                      Resultados y observaciones de pruebas funcionales / equilibrio
                    </label>
                    <textarea
                      id="ev-func-notes"
                      rows={2}
                      value={functionalNotes}
                      onChange={(e) => setFunctionalNotes(e.target.value)}
                      placeholder="Ej. TUG 8.5 seg, Romberg negativo, 12 reps Sit-to-Stand en 30 seg, 6MWT 480 m"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label htmlFor="ev-summary" className="block text-xs font-medium text-slate-700 mb-1">
                      Diagnóstico kinésico y pronóstico *
                    </label>
                    <textarea
                      id="ev-summary"
                      rows={2}
                      value={clinicalSummary}
                      onChange={(e) => setClinicalSummary(e.target.value)}
                      placeholder="Diagnóstico kinésico funcional, hipótesis clínica y pronóstico de recuperación (sincronizado con la ficha del paciente)."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 5: COMPOSICIÓN CORPORAL (BÁSCULA XIAOMI) */}
            {activeSection === 5 && (
              <div className="space-y-6">
                <div className="pb-2 border-b border-slate-100">
                  <h4 className="font-display text-sm font-semibold text-[#18181B]">
                    5. Composición Corporal (Báscula Xiaomi)
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    El IMC se calcula automáticamente y el peso corporal actualiza la ficha del paciente.
                  </p>
                </div>

                {/* 1. Peso y estructura general */}
                <fieldset className="space-y-3">
                  <legend className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    1. Peso y estructura general
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    <div>
                      <label htmlFor="ev-bc-weight" className="block text-xs font-medium text-slate-700 mb-1">
                        Peso corporal (kg)
                      </label>
                      <input
                        id="ev-bc-weight"
                        type="number"
                        step="0.1"
                        min={1}
                        max={350}
                        value={bcWeightKg}
                        onChange={(e) => setBcWeightKg(e.target.value)}
                        placeholder="Ej. 61.0"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-bc-height" className="block text-xs font-medium text-slate-700 mb-1">
                        Estatura (cm)
                      </label>
                      <input
                        id="ev-bc-height"
                        type="number"
                        step="1"
                        min={30}
                        max={250}
                        value={bcHeightCm}
                        onChange={(e) => setBcHeightCm(e.target.value)}
                        placeholder="Ej. 165"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-bc-ffm" className="block text-xs font-medium text-slate-700 mb-1">
                        Peso libre de grasa (kg)
                      </label>
                      <input
                        id="ev-bc-ffm"
                        type="number"
                        step="0.1"
                        min={1}
                        max={250}
                        value={bcFatFreeMassKg}
                        onChange={(e) => setBcFatFreeMassKg(e.target.value)}
                        placeholder="Ej. 46.7"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                      />
                    </div>
                    <div>
                      <span className="block text-xs font-medium text-slate-700 mb-1">
                        IMC (automático)
                      </span>
                      <div
                        data-testid="ev-bc-bmi"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 tabular-nums"
                      >
                        {formLiveBmi ? (
                          <span className={`font-semibold ${formLiveBmi.colorClass}`}>
                            {formLiveBmi.value.toFixed(1)} · {formLiveBmi.category}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </div>
                    </div>
                    <div>
                      <label htmlFor="ev-bc-score" className="block text-xs font-medium text-slate-700 mb-1">
                        Puntuación corporal (0–100)
                      </label>
                      <input
                        id="ev-bc-score"
                        type="number"
                        step="1"
                        min={0}
                        max={100}
                        value={bcBodyScore}
                        onChange={(e) => setBcBodyScore(e.target.value)}
                        placeholder="Ej. 86"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                      />
                    </div>
                  </div>
                </fieldset>

                {/* 2. Grasa */}
                <fieldset className="space-y-3 pt-4 border-t border-slate-100">
                  <legend className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    2. Grasa
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="ev-bc-fat-pct" className="block text-xs font-medium text-slate-700 mb-1">
                        Porcentaje de grasa corporal (%)
                      </label>
                      <input
                        id="ev-bc-fat-pct"
                        type="number"
                        step="0.1"
                        min={0}
                        max={80}
                        value={bcBodyFatPercent}
                        onChange={(e) => setBcBodyFatPercent(e.target.value)}
                        placeholder="Ej. 23.4"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-bc-fat-kg" className="block text-xs font-medium text-slate-700 mb-1">
                        Masa grasa total (kg)
                      </label>
                      <input
                        id="ev-bc-fat-kg"
                        type="number"
                        step="0.1"
                        min={0}
                        max={250}
                        value={bcTotalFatMassKg}
                        onChange={(e) => setBcTotalFatMassKg(e.target.value)}
                        placeholder="Ej. 14.3"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-bc-visceral" className="block text-xs font-medium text-slate-700 mb-1">
                        Nivel de grasa visceral
                      </label>
                      <input
                        id="ev-bc-visceral"
                        type="number"
                        step="1"
                        min={1}
                        max={60}
                        value={bcVisceralFatLevel}
                        onChange={(e) => setBcVisceralFatLevel(e.target.value)}
                        placeholder="Ej. 5"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                      />
                    </div>
                  </div>
                </fieldset>

                {/* 3. Músculo y proteínas */}
                <fieldset className="space-y-3 pt-4 border-t border-slate-100">
                  <legend className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    3. Músculo y proteínas
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    <div>
                      <label htmlFor="ev-bc-muscle-kg" className="block text-xs font-medium text-slate-700 mb-1">
                        Masa muscular (kg)
                      </label>
                      <input
                        id="ev-bc-muscle-kg"
                        type="number"
                        step="0.1"
                        min={1}
                        max={200}
                        value={bcMuscleMassKg}
                        onChange={(e) => setBcMuscleMassKg(e.target.value)}
                        placeholder="Ej. 44.2"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-bc-muscle-pct" className="block text-xs font-medium text-slate-700 mb-1">
                        Porcentaje muscular (%)
                      </label>
                      <input
                        id="ev-bc-muscle-pct"
                        type="number"
                        step="0.1"
                        min={0}
                        max={100}
                        value={bcMusclePercent}
                        onChange={(e) => setBcMusclePercent(e.target.value)}
                        placeholder="Ej. 72.5"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-bc-skeletal-kg" className="block text-xs font-medium text-slate-700 mb-1">
                        Masa muscular esquelética (kg)
                      </label>
                      <input
                        id="ev-bc-skeletal-kg"
                        type="number"
                        step="0.1"
                        min={1}
                        max={150}
                        value={bcSkeletalMuscleMassKg}
                        onChange={(e) => setBcSkeletalMuscleMassKg(e.target.value)}
                        placeholder="Ej. 25.8"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-bc-protein-kg" className="block text-xs font-medium text-slate-700 mb-1">
                        Cantidad de proteína (kg)
                      </label>
                      <input
                        id="ev-bc-protein-kg"
                        type="number"
                        step="0.1"
                        min={0}
                        max={100}
                        value={bcProteinMassKg}
                        onChange={(e) => setBcProteinMassKg(e.target.value)}
                        placeholder="Ej. 10.6"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="ev-bc-protein-pct" className="block text-xs font-medium text-slate-700 mb-1">
                        Porcentaje de proteína (%)
                      </label>
                      <input
                        id="ev-bc-protein-pct"
                        type="number"
                        step="0.1"
                        min={0}
                        max={50}
                        value={bcProteinPercent}
                        onChange={(e) => setBcProteinPercent(e.target.value)}
                        placeholder="Ej. 17.4"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                      />
                    </div>
                  </div>
                </fieldset>

                {/* 4. Hidratación & 5. Hueso */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
                  <fieldset className="space-y-3">
                    <legend className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      4. Hidratación
                    </legend>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="ev-bc-water-kg" className="block text-xs font-medium text-slate-700 mb-1">
                          Agua corporal total (kg)
                        </label>
                        <input
                          id="ev-bc-water-kg"
                          type="number"
                          step="0.1"
                          min={1}
                          max={200}
                          value={bcBodyWaterKg}
                          onChange={(e) => setBcBodyWaterKg(e.target.value)}
                          placeholder="Ej. 34.0"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                        />
                      </div>
                      <div>
                        <label htmlFor="ev-bc-water-pct" className="block text-xs font-medium text-slate-700 mb-1">
                          Porcentaje de agua corporal (%)
                        </label>
                        <input
                          id="ev-bc-water-pct"
                          type="number"
                          step="0.1"
                          min={0}
                          max={90}
                          value={bcBodyWaterPercent}
                          onChange={(e) => setBcBodyWaterPercent(e.target.value)}
                          placeholder="Ej. 55.7"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                        />
                      </div>
                    </div>
                  </fieldset>

                  <fieldset className="space-y-3">
                    <legend className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      5. Hueso
                    </legend>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="ev-bc-bone-kg" className="block text-xs font-medium text-slate-700 mb-1">
                          Contenido mineral óseo / sal ósea (kg)
                        </label>
                        <input
                          id="ev-bc-bone-kg"
                          type="number"
                          step="0.1"
                          min={0.1}
                          max={20}
                          value={bcBoneMineralMassKg}
                          onChange={(e) => setBcBoneMineralMassKg(e.target.value)}
                          placeholder="Ej. 2.5"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                        />
                      </div>
                      <div>
                        <label htmlFor="ev-bc-bone-pct" className="block text-xs font-medium text-slate-700 mb-1">
                          Porcentaje mineral óseo (%)
                        </label>
                        <input
                          id="ev-bc-bone-pct"
                          type="number"
                          step="0.1"
                          min={0}
                          max={25}
                          value={bcBoneMineralPercent}
                          onChange={(e) => setBcBoneMineralPercent(e.target.value)}
                          placeholder="Ej. 4.1"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                        />
                      </div>
                    </div>
                  </fieldset>
                </div>

                <div className="pt-4 border-t border-slate-100">
                  <label htmlFor="ev-bc-notes" className="block text-xs font-medium text-slate-700 mb-1">
                    Observaciones de composición corporal (opcional)
                  </label>
                  <input
                    id="ev-bc-notes"
                    type="text"
                    value={bcNotes}
                    onChange={(e) => setBcNotes(e.target.value)}
                    placeholder="Ej. Medición inicial en báscula Xiaomi en ayunas."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            )}

            {/* Form Footer Navigation + Save */}
            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={activeSection === 1}
                  onClick={() => setActiveSection((s) => Math.max(1, s - 1) as EvalSectionId)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Anterior
                </button>
                {activeSection < 5 && (
                  <button
                    type="button"
                    onClick={() => setActiveSection((s) => Math.min(5, s + 1) as EvalSectionId)}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                  >
                    Siguiente sección
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCloseForm}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  data-testid="save-evaluation-btn"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-medium hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
                >
                  <BrandLogo variant="dark" size="btn" showWordmark={false} />
                  {isSaving
                    ? 'Guardando...'
                    : editingEvaluationId
                      ? 'Guardar cambios'
                      : 'Guardar evaluación'}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Saved Evaluations History */}
      {sortedEvaluations.length === 0 ? (
        !showForm && (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
            <p className="text-sm font-medium text-[#18181B]">Aún no hay evaluaciones registradas</p>
            <p className="text-xs text-slate-500 mt-1">
              Inicia la evaluación clínica integral para registrar anamnesis, dolor, examen físico y pruebas funcionales.
            </p>
          </div>
        )
      ) : (
        <div className="space-y-3">
          {sortedEvaluations.map((ev) => {
            const isExpanded = expandedEvalId === ev.id;
            const isBeingEdited = editingEvaluationId === ev.id;
            const hasAnamnesis = hasAnyValue(ev.anamnesis);
            const hasPainDetails = hasAnyValue(ev.painAssessment);
            const hasPhysical = hasAnyValue(ev.physicalExam);
            const hasNeuro = hasAnyValue(ev.neuroMsk);
            const hasBodyComp = hasAnyValue(ev.bodyComposition);

            const missingSections: Array<{ id: EvalSectionId; label: string }> = [];
            if (!hasAnamnesis) missingSections.push({ id: 1, label: 'Anamnesis' });
            if (!hasPainDetails) missingSections.push({ id: 2, label: 'Detalle del dolor' });
            if (!hasPhysical) missingSections.push({ id: 3, label: 'Examen físico' });
            if (!hasNeuro) missingSections.push({ id: 4, label: 'Neuromusculoesquelética' });
            if (!hasBodyComp) {
              missingSections.push({ id: 5, label: 'Composición corporal (Xiaomi)' });
            }

            const savedRomList: RomJointEntry[] =
              ev.neuroMsk?.romEntries && ev.neuroMsk.romEntries.length > 0
                ? ev.neuroMsk.romEntries
                : [
                    {
                      id: 'legacy-rom',
                      jointLabel: ev.romJointLabel,
                      activeDegrees: ev.romDegrees,
                      passiveDegrees: ev.neuroMsk?.romPassiveDegrees,
                      contralateralDegrees: ev.neuroMsk?.romContralateralDegrees,
                      endFeel: ev.neuroMsk?.endFeel,
                    },
                  ];

            const savedStrengthList: MuscleStrengthEntry[] = ev.neuroMsk?.strengthEntries ?? [];

            return (
              <article
                key={ev.id}
                className={`bg-white border rounded-xl overflow-hidden transition-colors ${
                  isBeingEdited ? 'border-teal-400 ring-1 ring-teal-200' : 'border-slate-200'
                }`}
              >
                <div className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                      <span className="font-semibold text-[#0F766E] font-sans">{ev.type}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatShortDateEs(ev.date)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans text-slate-700">{ev.romJointLabel}</span>
                      {isBeingEdited && (
                        <span className="font-sans inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 text-[#0F766E] border border-teal-200 text-[11px] font-semibold">
                          Editando arriba
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                      <p className="font-mono tabular-nums text-xs text-slate-600">
                        EVA {ev.painRestEva}/{ev.painMovementEva}
                        {ev.painAssessment?.painWorstEva !== undefined
                          ? ` (máx ${ev.painAssessment.painWorstEva})`
                          : ''}{' '}
                        · ROM {ev.romDegrees}° · Daniels {ev.strengthDaniels}/5 · {ev.functionalScore}%
                      </p>

                      {!hasBodyComp && (
                        <button
                          type="button"
                          data-testid={`complete-body-comp-${ev.id}`}
                          onClick={() => startEditingEvaluation(ev, 5)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-teal-200 bg-teal-50/70 text-[11px] font-semibold text-[#0F766E] hover:bg-teal-100/80 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Scale className="w-3 h-3" />
                          + Composición corporal
                        </button>
                      )}

                      <button
                        type="button"
                        data-testid={`edit-evaluation-${ev.id}`}
                        onClick={() => startEditingEvaluation(ev, 1)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        Editar
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedEvalId(isExpanded ? null : ev.id)}
                        aria-expanded={isExpanded}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:text-[#115E59] whitespace-nowrap cursor-pointer"
                      >
                        {isExpanded ? (
                          <>
                            Ocultar detalle
                            <ChevronUp className="w-3.5 h-3.5" />
                          </>
                        ) : (
                          <>
                            Ver evaluación completa
                            <ChevronDown className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1">
                    <p className="text-[11px] font-medium text-slate-500">
                      Diagnóstico kinésico y pronóstico
                    </p>
                    <p className="text-sm text-slate-700 leading-relaxed">{ev.clinicalSummary}</p>
                  </div>
                </div>

                {/* Expanded 5-Section Clinical Report */}
                {isExpanded && (
                  <div className="px-5 pb-5 pt-4 bg-slate-50/60 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {/* 1. Anamnesis */}
                    {hasAnamnesis && (
                      <div className="bg-white border border-slate-200/80 rounded-lg p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <h5 className="font-display text-xs font-semibold uppercase tracking-wide text-[#0F766E]">
                            1. Anamnesis
                          </h5>
                          <button
                            type="button"
                            onClick={() => startEditingEvaluation(ev, 1)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#0F766E] cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            Editar
                          </button>
                        </div>
                        <dl className="space-y-2">
                          <DetailRow label="Diagnóstico médico" value={ev.anamnesis?.medicalDiagnosis} />
                          <DetailRow label="Motivo de consulta" value={ev.anamnesis?.chiefComplaint} />
                          <DetailRow label="Anamnesis próxima" value={ev.anamnesis?.presentIllness} />
                          <DetailRow label="Antecedentes mórbidos" value={ev.anamnesis?.morbidHistory} />
                          <DetailRow
                            label="Antecedentes quirúrgicos / traum."
                            value={ev.anamnesis?.surgicalTraumaHistory}
                          />
                          <DetailRow label="Fármacos actuales" value={ev.anamnesis?.medications} />
                          <DetailRow label="Hábitos" value={ev.anamnesis?.habits} />
                          <DetailRow
                            label="Contexto psicosocial y red de apoyo"
                            value={ev.anamnesis?.psychosocialContext}
                          />
                        </dl>
                      </div>
                    )}

                    {/* 2. Dolor */}
                    {hasPainDetails && (
                      <div className="bg-white border border-slate-200/80 rounded-lg p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <h5 className="font-display text-xs font-semibold uppercase tracking-wide text-[#0F766E]">
                            2. Evaluación del Dolor
                          </h5>
                          <button
                            type="button"
                            onClick={() => startEditingEvaluation(ev, 2)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#0F766E] cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            Editar
                          </button>
                        </div>
                        <dl className="space-y-2">
                          <DetailRow
                            label="Intensidad EVA / ENA (0–10)"
                            value={`Reposo: ${ev.painRestEva}/10 · Movimiento: ${ev.painMovementEva}/10${
                              ev.painAssessment?.painWorstEva !== undefined
                                ? ` · Peor momento: ${ev.painAssessment.painWorstEva}/10`
                                : ''
                            }`}
                          />
                          <DetailRow
                            label="Localización e irradiación"
                            value={ev.painAssessment?.locationRadiation}
                          />
                          <DetailRow
                            label="Tipo / Carácter"
                            value={ev.painAssessment?.character?.join(', ')}
                          />
                          <DetailRow label="Comportamiento 24 horas" value={ev.painAssessment?.behavior24h} />
                          <DetailRow
                            label="Factores agravantes"
                            value={ev.painAssessment?.aggravatingFactors}
                          />
                          <DetailRow label="Factores de alivio" value={ev.painAssessment?.relievingFactors} />
                        </dl>
                      </div>
                    )}

                    {/* 3. Examen Físico */}
                    {hasPhysical && (
                      <div className="bg-white border border-slate-200/80 rounded-lg p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <h5 className="font-display text-xs font-semibold uppercase tracking-wide text-[#0F766E]">
                            3. Examen Físico
                          </h5>
                          <button
                            type="button"
                            onClick={() => startEditingEvaluation(ev, 3)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#0F766E] cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            Editar
                          </button>
                        </div>
                        <dl className="space-y-2">
                          {(ev.physicalExam?.vitalPA ||
                            ev.physicalExam?.vitalFC ||
                            ev.physicalExam?.vitalFR ||
                            ev.physicalExam?.vitalSpO2) && (
                            <DetailRow
                              label="Signos vitales"
                              value={[
                                ev.physicalExam?.vitalPA ? `PA ${ev.physicalExam.vitalPA}` : null,
                                ev.physicalExam?.vitalFC ? `FC ${ev.physicalExam.vitalFC}` : null,
                                ev.physicalExam?.vitalFR ? `FR ${ev.physicalExam.vitalFR}` : null,
                                ev.physicalExam?.vitalSpO2 ? `SpO₂ ${ev.physicalExam.vitalSpO2}` : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            />
                          )}
                          <DetailRow
                            label="Estado general y ayudas técnicas"
                            value={ev.physicalExam?.generalState}
                          />
                          <DetailRow label="Postura (ant / post / lat)" value={ev.physicalExam?.posture} />
                          <DetailRow label="Volumen y trofismo" value={ev.physicalExam?.volumeTrophism} />
                          <DetailRow label="Temperatura local" value={ev.physicalExam?.localTemperature} />
                          <DetailRow label="Tejidos blandos" value={ev.physicalExam?.softTissues} />
                          <DetailRow label="Edema / Perimetría" value={ev.physicalExam?.edemaMeasurement} />
                        </dl>
                      </div>
                    )}

                    {/* 4. Neuromusculoesquelética y Funcional */}
                    {hasNeuro && (
                      <div className="bg-white border border-slate-200/80 rounded-lg p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h5 className="font-display text-xs font-semibold uppercase tracking-wide text-[#0F766E]">
                            4. Evaluación Neuromusculoesquelética y Funcional
                          </h5>
                          <button
                            type="button"
                            onClick={() => startEditingEvaluation(ev, 4)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#0F766E] cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            Editar
                          </button>
                        </div>

                        {/* Multi-joint ROM list */}
                        <div>
                          <p className="text-[11px] font-medium text-slate-500 mb-1.5">
                            Rango de Movimiento (ROM — Goniometría)
                          </p>
                          <ul className="divide-y divide-slate-100 border border-slate-200/80 rounded-lg">
                            {savedRomList.map((rom) => (
                              <li key={rom.id} className="px-3 py-2 text-xs">
                                <div className="flex flex-wrap items-baseline justify-between gap-2">
                                  <span className="font-semibold text-[#18181B]">{rom.jointLabel}</span>
                                  <span className="font-mono tabular-nums text-slate-700">
                                    Act {rom.activeDegrees}°
                                    {rom.passiveDegrees !== undefined ? ` · Pas ${rom.passiveDegrees}°` : ''}
                                    {rom.contralateralDegrees !== undefined
                                      ? ` · Contra ${rom.contralateralDegrees}°`
                                      : ''}
                                  </span>
                                </div>
                                {rom.endFeel && (
                                  <p className="text-[11px] text-slate-500 mt-0.5">
                                    End-feel: {rom.endFeel}
                                  </p>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>

                        {/* Multi-muscle Strength list */}
                        <div>
                          <p className="text-[11px] font-medium text-slate-500 mb-1.5">
                            Fuerza Muscular (Daniels / MRC)
                          </p>
                          {savedStrengthList.length > 0 ? (
                            <ul className="divide-y divide-slate-100 border border-slate-200/80 rounded-lg">
                              {savedStrengthList.map((st) => (
                                <li key={st.id} className="px-3 py-2 text-xs">
                                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                                    <span className="font-semibold text-[#18181B]">
                                      {st.muscle}{' '}
                                      <span className="font-normal text-slate-500">({st.side})</span>
                                    </span>
                                    <span className="font-mono tabular-nums font-semibold text-[#0F766E]">
                                      {st.daniels}/5
                                    </span>
                                  </div>
                                  {st.dynamometry && (
                                    <p className="text-[11px] text-slate-500 mt-0.5">{st.dynamometry}</p>
                                  )}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-sm text-slate-800">
                              Daniels {ev.strengthDaniels}/5
                              {ev.neuroMsk?.strengthNotes ? ` — ${ev.neuroMsk.strengthNotes}` : ''}
                            </p>
                          )}
                          {savedStrengthList.length > 0 && ev.neuroMsk?.strengthNotes && (
                            <p className="text-xs text-slate-600 mt-1.5">{ev.neuroMsk.strengthNotes}</p>
                          )}
                        </div>

                        <dl className="space-y-2 pt-1">
                          <DetailRow label="Flexibilidad y acortamientos" value={ev.neuroMsk?.flexibility} />
                          <DetailRow label="Sensibilidad (dermatomas)" value={ev.neuroMsk?.neuroSensitivity} />
                          <DetailRow label="Reflejos osteotendinosos (ROT)" value={ev.neuroMsk?.neuroReflexes} />
                          <DetailRow label="Tono (Ashworth modificada)" value={ev.neuroMsk?.neuroToneAshworth} />
                          <DetailRow label="Pruebas especiales" value={ev.neuroMsk?.specialTests} />
                          <DetailRow label="Control motor y marcha" value={ev.neuroMsk?.gaitAnalysis} />
                          <DetailRow
                            label={`Prueba funcional (${ev.functionalTestName})`}
                            value={`${ev.functionalScore}%${
                              ev.neuroMsk?.functionalNotes ? ` — ${ev.neuroMsk.functionalNotes}` : ''
                            }`}
                          />
                        </dl>
                      </div>
                    )}

                    {/* 5. Composición Corporal (Báscula Xiaomi) */}
                    {hasBodyComp && (() => {
                      const bc = ev.bodyComposition!;
                      const bcBmi = calculateBmi(bc.weightKg, bc.heightCm ?? patient.heightCm);
                      const bcScoreInfo =
                        bc.bodyScore !== undefined ? describeBodyScore(bc.bodyScore) : null;
                      const bcVisceralInfo =
                        bc.visceralFatLevel !== undefined
                          ? describeVisceralFatLevel(bc.visceralFatLevel)
                          : null;

                      return (
                        <div className="lg:col-span-2 space-y-4 pt-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h5 className="font-display text-xs font-semibold uppercase tracking-wide text-[#0F766E]">
                              5. Composición Corporal (Báscula Xiaomi)
                            </h5>
                            <div className="flex items-center gap-3">
                              <span className="text-xs text-slate-500 tabular-nums">
                                {formatShortDateEs(ev.date)}
                              </span>
                              <button
                                type="button"
                                onClick={() => startEditingEvaluation(ev, 5)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#0F766E] cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                                Editar composición
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            {/* 1. Peso y estructura general */}
                            <div className="bg-white border border-slate-200/80 rounded-xl p-5 lg:col-span-2">
                              <h6 className="font-display text-sm font-semibold text-[#18181B] pb-3 border-b border-slate-100">
                                Peso y estructura general
                              </h6>
                              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-5 pt-4">
                                <div>
                                  <dt className="text-xs text-slate-500">Peso corporal</dt>
                                  <dd className="text-xl font-semibold text-[#18181B] tabular-nums mt-1">
                                    {formatBodyMetric(bc.weightKg, ' kg')}
                                  </dd>
                                </div>
                                <div>
                                  <dt className="text-xs text-slate-500">Peso libre de grasa (masa magra)</dt>
                                  <dd className="text-xl font-semibold text-[#18181B] tabular-nums mt-1">
                                    {formatBodyMetric(bc.fatFreeMassKg, ' kg')}
                                  </dd>
                                </div>
                                <div>
                                  <dt className="text-xs text-slate-500">IMC (Índice de Masa Corporal)</dt>
                                  <dd className="text-xl font-semibold tabular-nums mt-1">
                                    {bcBmi ? (
                                      <span className={bcBmi.colorClass}>{bcBmi.value.toFixed(1)}</span>
                                    ) : (
                                      <span className="text-slate-400">—</span>
                                    )}
                                  </dd>
                                  {bcBmi && (
                                    <p className={`text-xs font-medium mt-0.5 ${bcBmi.colorClass}`}>
                                      {bcBmi.category}
                                    </p>
                                  )}
                                </div>
                                <div>
                                  <dt className="text-xs text-slate-500">Puntuación corporal general</dt>
                                  <dd className="text-xl font-semibold tabular-nums mt-1 text-[#18181B]">
                                    {bc.bodyScore !== undefined ? (
                                      <>
                                        {Math.round(bc.bodyScore)}
                                        <span className="text-sm font-normal text-slate-400"> / 100</span>
                                      </>
                                    ) : (
                                      <span className="text-slate-400">—</span>
                                    )}
                                  </dd>
                                  {bcScoreInfo && (
                                    <p className={`text-xs font-medium mt-0.5 ${bcScoreInfo.colorClass}`}>
                                      {bcScoreInfo.label}
                                    </p>
                                  )}
                                </div>
                              </dl>
                            </div>

                            {/* 2. Grasa */}
                            <div className="bg-white border border-slate-200/80 rounded-xl p-5">
                              <h6 className="font-display text-sm font-semibold text-[#18181B] pb-3 border-b border-slate-100">
                                Grasa
                              </h6>
                              <dl className="grid grid-cols-3 gap-4 pt-4">
                                <div>
                                  <dt className="text-xs text-slate-500">Grasa corporal</dt>
                                  <dd className="text-lg font-semibold text-[#18181B] tabular-nums mt-1">
                                    {formatBodyMetric(bc.bodyFatPercent, '%')}
                                  </dd>
                                </div>
                                <div>
                                  <dt className="text-xs text-slate-500">Masa grasa total</dt>
                                  <dd className="text-lg font-semibold text-[#18181B] tabular-nums mt-1">
                                    {formatBodyMetric(bc.totalFatMassKg, ' kg')}
                                  </dd>
                                </div>
                                <div>
                                  <dt className="text-xs text-slate-500">Grasa visceral</dt>
                                  <dd className="text-lg font-semibold tabular-nums mt-1 text-[#18181B]">
                                    {bc.visceralFatLevel !== undefined
                                      ? `Nivel ${Math.round(bc.visceralFatLevel)}`
                                      : '—'}
                                  </dd>
                                  {bcVisceralInfo && (
                                    <p className={`text-xs font-medium mt-0.5 ${bcVisceralInfo.colorClass}`}>
                                      {bcVisceralInfo.label}
                                    </p>
                                  )}
                                </div>
                              </dl>
                            </div>

                            {/* 3. Músculo y proteínas */}
                            <div className="bg-white border border-slate-200/80 rounded-xl p-5">
                              <h6 className="font-display text-sm font-semibold text-[#18181B] pb-3 border-b border-slate-100">
                                Músculo y proteínas
                              </h6>
                              <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4">
                                <div>
                                  <dt className="text-xs text-slate-500">Masa muscular</dt>
                                  <dd className="text-lg font-semibold text-[#0F766E] tabular-nums mt-1">
                                    {formatBodyMetric(bc.muscleMassKg, ' kg')}
                                  </dd>
                                </div>
                                <div>
                                  <dt className="text-xs text-slate-500">Porcentaje muscular</dt>
                                  <dd className="text-lg font-semibold text-[#18181B] tabular-nums mt-1">
                                    {formatBodyMetric(bc.musclePercent, '%')}
                                  </dd>
                                </div>
                                <div>
                                  <dt className="text-xs text-slate-500">Masa muscular esquelética</dt>
                                  <dd className="text-lg font-semibold text-[#18181B] tabular-nums mt-1">
                                    {formatBodyMetric(bc.skeletalMuscleMassKg, ' kg')}
                                  </dd>
                                </div>
                                <div>
                                  <dt className="text-xs text-slate-500">Cantidad de proteína</dt>
                                  <dd className="text-lg font-semibold text-[#18181B] tabular-nums mt-1">
                                    {formatBodyMetric(bc.proteinMassKg, ' kg')}
                                  </dd>
                                </div>
                                <div>
                                  <dt className="text-xs text-slate-500">Porcentaje de proteína</dt>
                                  <dd className="text-lg font-semibold text-[#18181B] tabular-nums mt-1">
                                    {formatBodyMetric(bc.proteinPercent, '%')}
                                  </dd>
                                </div>
                              </dl>
                            </div>

                            {/* 4. Hidratación */}
                            <div className="bg-white border border-slate-200/80 rounded-xl p-5">
                              <h6 className="font-display text-sm font-semibold text-[#18181B] pb-3 border-b border-slate-100">
                                Hidratación
                              </h6>
                              <dl className="grid grid-cols-2 gap-4 pt-4">
                                <div>
                                  <dt className="text-xs text-slate-500">Agua corporal total</dt>
                                  <dd className="text-lg font-semibold text-[#18181B] tabular-nums mt-1">
                                    {formatBodyMetric(bc.bodyWaterKg, ' kg')}
                                  </dd>
                                </div>
                                <div>
                                  <dt className="text-xs text-slate-500">Porcentaje de agua corporal</dt>
                                  <dd className="text-lg font-semibold text-[#18181B] tabular-nums mt-1">
                                    {formatBodyMetric(bc.bodyWaterPercent, '%')}
                                  </dd>
                                </div>
                              </dl>
                            </div>

                            {/* 5. Hueso */}
                            <div className="bg-white border border-slate-200/80 rounded-xl p-5">
                              <h6 className="font-display text-sm font-semibold text-[#18181B] pb-3 border-b border-slate-100">
                                Hueso
                              </h6>
                              <dl className="grid grid-cols-2 gap-4 pt-4">
                                <div>
                                  <dt className="text-xs text-slate-500">Contenido mineral óseo (sal ósea)</dt>
                                  <dd className="text-lg font-semibold text-[#18181B] tabular-nums mt-1">
                                    {formatBodyMetric(bc.boneMineralMassKg, ' kg')}
                                  </dd>
                                </div>
                                <div>
                                  <dt className="text-xs text-slate-500">Porcentaje mineral óseo</dt>
                                  <dd className="text-lg font-semibold text-[#18181B] tabular-nums mt-1">
                                    {formatBodyMetric(bc.boneMineralPercent, '%')}
                                  </dd>
                                </div>
                              </dl>
                            </div>
                          </div>

                          {bc.notes && (
                            <div className="bg-white border border-slate-200/80 rounded-xl p-4">
                              <p className="text-xs font-medium text-slate-500">Observaciones de la medición</p>
                              <p className="text-sm text-slate-700 mt-1">{bc.notes}</p>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Pending / Unfilled Sections Quick-Complete Strip */}
                    {missingSections.length > 0 && (
                      <div className="lg:col-span-2 rounded-xl border border-dashed border-slate-300 bg-white/80 p-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-[#18181B]">
                            Datos pendientes por ingresar en esta evaluación
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Haz clic en cualquier sección para completarla sin crear una evaluación nueva.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {missingSections.map((sec) => (
                            <button
                              key={sec.id}
                              type="button"
                              onClick={() => startEditingEvaluation(ev, sec.id)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                                sec.id === 5
                                  ? 'bg-[#0F766E] text-white hover:bg-[#115E59]'
                                  : 'border border-slate-300 bg-white text-slate-700 hover:border-teal-400 hover:text-[#0F766E]'
                              }`}
                            >
                              {sec.id === 5 ? (
                                <Scale className="w-3.5 h-3.5" />
                              ) : (
                                <Plus className="w-3.5 h-3.5" />
                              )}
                              {sec.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
