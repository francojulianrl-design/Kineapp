import type {
  AffectedStructureType,
  AnatomicalAspect,
  AnatomicalZoneId,
  AppRole,
  Appointment,
  BodyCompositionRecord,
  ClinicalEvaluation,
  ClinicalEvolution,
  DailyCheckIn,
  DataMode,
  DayShort,
  DailyReminder,
  EvaluationAnamnesis,
  EvaluationBodyComposition,
  ExerciseVideoAttachment,
  HealthInsurance,
  JumpAssessmentRecord,
  JumpProtocolArms,
  JumpProtocolData,
  JumpProtocolId,
  JumpProtocolModality,
  JumpProtocolStance,
  JumpSeriesData,
  PainCharacter,
  Patient,
  PatientSex,
  PatientStatus,
  PrescribedExercise,
  RehabPhase,
  RoutineTimeOfDay,
  SavedRoutineExerciseItem,
  SelectableZoneId,
  TreatmentZoneDetail,
  WellnessScores,
  WorkoutLog,
} from '../types/clinical';

export const BLUEPRINT_LIMITS = {
  fullNameMin: 2,
  fullNameMax: 120,
  documentIdMin: 3,
  documentIdMax: 40,
  emailMax: 160,
  phoneMax: 40,
  medicalDiagnosisMax: 300,
  diagnosisMin: 2,
  diagnosisMax: 800,
  goalsMax: 500,
  accessCodePattern: /^[A-Z0-9-]+$/,
  datePattern: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  timePattern: /^[0-2][0-9]:[0-5][0-9]$/,
  exerciseTitleMin: 2,
  exerciseTitleMax: 120,
  tipsMin: 4,
  tipsMax: 600,
  cautionMax: 300,
  notesMax: 300,
  reminderTitleMin: 2,
  reminderTitleMax: 100,
  reminderMessageMax: 240,
} as const;

export const VALID_DAYS: readonly DayShort[] = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export const PAIN_CHARACTERS: readonly PainCharacter[] = [
  'Punzante',
  'Quemante',
  'Urente',
  'Sordo',
  'Opresivo',
  'Eléctrico',
];

export const ROM_JOINT_OPTIONS: readonly { group: string; label: string }[] = [
  { group: 'Hombro', label: 'Flexión hombro' },
  { group: 'Hombro', label: 'Abducción hombro' },
  { group: 'Hombro', label: 'Rotación externa hombro' },
  { group: 'Hombro', label: 'Rotación interna hombro' },
  { group: 'Codo', label: 'Flexión / Extensión codo' },
  { group: 'Muñeca', label: 'Flexión / Extensión muñeca' },
  { group: 'Columna', label: 'Rotación / Flexión cervical' },
  { group: 'Columna', label: 'Flexión / Extensión lumbar' },
  { group: 'Cadera', label: 'Flexión cadera' },
  { group: 'Cadera', label: 'Rotación interna / externa cadera' },
  { group: 'Rodilla', label: 'Flexión rodilla' },
  { group: 'Rodilla', label: 'Extensión rodilla' },
  { group: 'Tobillo', label: 'Dorsiflexión tobillo' },
  { group: 'Tobillo', label: 'Plantiflexión tobillo' },
];

export const MUSCLE_STRENGTH_OPTIONS: readonly string[] = [
  'Cuádriceps',
  'Isquiotibiales',
  'Glúteo medio',
  'Glúteo mayor',
  'Tríceps sural (Gemelos / Sóleo)',
  'Tibial anterior',
  'Manguito rotador (Rot. externos)',
  'Deltoides / Supraespinoso',
  'Estabilizadores escapulares',
  'Bíceps / Tríceps braquial',
  'Flexores cervicales profundos',
  'Core / Abdominales',
];

export const SESSION_THERAPY_OPTIONS: readonly string[] = [
  'Terapia manual / Movilización articular',
  'Masoterapia / Liberación miofascial',
  'Punción seca',
  'Electroterapia (TENS / EMS)',
  'Ultrasonido terapéutico',
  'Termoterapia (Calor local)',
  'Crioterapia (Hielo)',
  'Vendaje neuromuscular (Kinesiotape)',
  'Ejercicio terapéutico',
  'Educación y manejo de cargas',
];

export function formatIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysIso(baseIso: string, offsetDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatShortDateEs(iso: string): string {
  const [, m, d] = iso.split('-');
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const idx = Math.max(0, Math.min(11, Number(m) - 1));
  return `${Number(d)} ${months[idx]}`;
}

export function formatBirthDateDisplayEs(iso: string): string {
  if (!BLUEPRINT_LIMITS.datePattern.test(iso)) return iso;
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function calculateAgeFromBirthDate(
  birthDateIso: string,
  referenceIso: string = formatIsoDate(new Date()),
): number | null {
  if (!BLUEPRINT_LIMITS.datePattern.test(birthDateIso) || !BLUEPRINT_LIMITS.datePattern.test(referenceIso)) {
    return null;
  }
  const [by, bm, bd] = birthDateIso.split('-').map(Number);
  const [ry, rm, rd] = referenceIso.split('-').map(Number);

  // Verify calendar validity (rejects e.g. 2020-02-31)
  const check = new Date(Date.UTC(by, bm - 1, bd));
  if (
    check.getUTCFullYear() !== by ||
    check.getUTCMonth() !== bm - 1 ||
    check.getUTCDate() !== bd
  ) {
    return null;
  }

  let age = ry - by;
  if (rm < bm || (rm === bm && rd < bd)) {
    age -= 1;
  }

  if (age < 0 || age > 120) return null;
  return age;
}

export interface BmiResult {
  value: number;
  category: 'Bajo peso' | 'Normal' | 'Sobrepeso' | 'Obesidad';
  colorClass: string;
}

/**
 * Calculates Body Mass Index (IMC = kg / m²) from weightKg (1..350) and heightCm (30..250).
 */
export function calculateBmi(weightKg?: number, heightCm?: number): BmiResult | null {
  if (
    weightKg === undefined ||
    heightCm === undefined ||
    !Number.isFinite(weightKg) ||
    !Number.isFinite(heightCm) ||
    weightKg < 1 ||
    weightKg > 350 ||
    heightCm < 30 ||
    heightCm > 250
  ) {
    return null;
  }
  const heightM = heightCm / 100;
  const value = Number((weightKg / (heightM * heightM)).toFixed(1));

  if (value < 18.5) {
    return { value, category: 'Bajo peso', colorClass: 'text-[#B45309]' };
  }
  if (value < 25) {
    return { value, category: 'Normal', colorClass: 'text-[#15803D]' };
  }
  if (value < 30) {
    return { value, category: 'Sobrepeso', colorClass: 'text-[#B45309]' };
  }
  return { value, category: 'Obesidad', colorClass: 'text-[#B91C1C]' };
}

export function describeVisceralFatLevel(level: number): { label: string; colorClass: string } {
  if (level <= 9) return { label: 'Normal', colorClass: 'text-[#15803D]' };
  if (level <= 14) return { label: 'Elevado', colorClass: 'text-[#B45309]' };
  return { label: 'Alto', colorClass: 'text-[#B91C1C]' };
}

export function describeBodyScore(score: number): { label: string; colorClass: string } {
  if (score >= 80) return { label: 'Óptimo', colorClass: 'text-[#15803D]' };
  if (score >= 60) return { label: 'Adecuado', colorClass: 'text-[#0F766E]' };
  return { label: 'Por mejorar', colorClass: 'text-[#B45309]' };
}

export interface BodyCompositionInput {
  date: string;
  weightKg: number;
  heightCm?: number;
  fatFreeMassKg?: number;
  bodyScore?: number;
  bodyFatPercent?: number;
  totalFatMassKg?: number;
  visceralFatLevel?: number;
  muscleMassKg?: number;
  musclePercent?: number;
  skeletalMuscleMassKg?: number;
  proteinMassKg?: number;
  proteinPercent?: number;
  bodyWaterKg?: number;
  bodyWaterPercent?: number;
  boneMineralMassKg?: number;
  boneMineralPercent?: number;
  notes?: string;
}

export function validateOptionalBodyCompositionFields(
  input: EvaluationBodyComposition,
): string | null {
  const optionalRanges: Array<[keyof EvaluationBodyComposition, number, number, string]> = [
    ['weightKg', 1, 350, 'El peso corporal debe estar entre 1 y 350 kg.'],
    ['heightCm', 30, 250, 'La estatura debe estar entre 30 y 250 cm.'],
    ['fatFreeMassKg', 1, 250, 'El peso libre de grasa debe estar entre 1 y 250 kg.'],
    ['bodyScore', 0, 100, 'La puntuación corporal general debe estar entre 0 y 100.'],
    ['bodyFatPercent', 0, 80, 'El porcentaje de grasa corporal debe estar entre 0 y 80%.'],
    ['totalFatMassKg', 0, 250, 'La masa grasa total debe estar entre 0 y 250 kg.'],
    ['visceralFatLevel', 1, 60, 'El nivel de grasa visceral debe estar entre 1 y 60.'],
    ['muscleMassKg', 1, 200, 'La masa muscular debe estar entre 1 y 200 kg.'],
    ['musclePercent', 0, 100, 'El porcentaje muscular debe estar entre 0 y 100%.'],
    ['skeletalMuscleMassKg', 1, 150, 'La masa muscular esquelética debe estar entre 1 y 150 kg.'],
    ['proteinMassKg', 0, 100, 'La cantidad de proteína debe estar entre 0 y 100 kg.'],
    ['proteinPercent', 0, 50, 'El porcentaje de proteína debe estar entre 0 y 50%.'],
    ['bodyWaterKg', 1, 200, 'El agua corporal total debe estar entre 1 y 200 kg.'],
    ['bodyWaterPercent', 0, 90, 'El porcentaje de agua corporal debe estar entre 0 y 90%.'],
    ['boneMineralMassKg', 0.1, 20, 'El contenido mineral óseo debe estar entre 0.1 y 20 kg.'],
    ['boneMineralPercent', 0, 25, 'El porcentaje mineral óseo debe estar entre 0 y 25%.'],
  ];

  for (const [key, min, max, message] of optionalRanges) {
    const val = input[key];
    if (val !== undefined && (typeof val !== 'number' || !Number.isFinite(val) || val < min || val > max)) {
      return message;
    }
  }
  if ((input.notes ?? '').trim().length > 400) {
    return 'Las observaciones no pueden superar 400 caracteres.';
  }
  return null;
}

export function validateBodyCompositionInput(input: BodyCompositionInput): string | null {
  if (!BLUEPRINT_LIMITS.datePattern.test(input.date)) {
    return 'La fecha debe tener formato AAAA-MM-DD.';
  }
  if (!Number.isFinite(input.weightKg) || input.weightKg < 1 || input.weightKg > 350) {
    return 'El peso corporal debe estar entre 1 y 350 kg.';
  }
  return validateOptionalBodyCompositionFields(input);
}

export interface BodyCompositionSummary {
  latest: BodyCompositionRecord | null;
  previous: BodyCompositionRecord | null;
  weightDelta: number | null;
  bodyFatDelta: number | null;
  muscleMassDelta: number | null;
  visceralFatDelta: number | null;
}

export function calculateBodyCompositionSummary(
  records: BodyCompositionRecord[],
): BodyCompositionSummary {
  if (records.length === 0) {
    return {
      latest: null,
      previous: null,
      weightDelta: null,
      bodyFatDelta: null,
      muscleMassDelta: null,
      visceralFatDelta: null,
    };
  }
  const sorted = [...records].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
  );
  const latest = sorted[0];
  const previous = sorted[1] ?? null;
  const diff = (a?: number, b?: number) =>
    a !== undefined && b !== undefined ? Number((a - b).toFixed(1)) : null;

  return {
    latest,
    previous,
    weightDelta: diff(latest.weightKg, previous?.weightKg),
    bodyFatDelta: diff(latest.bodyFatPercent, previous?.bodyFatPercent),
    muscleMassDelta: diff(latest.muscleMassKg, previous?.muscleMassKg),
    visceralFatDelta: diff(latest.visceralFatLevel, previous?.visceralFatLevel),
  };
}

export function getDayShortFromIso(iso: string): DayShort {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const jsDay = dt.getUTCDay(); // 0 = Dom, 1 = Lun
  const map: DayShort[] = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  return map[jsDay];
}

export function generateAccessCode(fullName: string, seedNumber?: number): string {
  const letters = fullName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 3)
    .padEnd(3, 'K');
  const num = seedNumber ?? Math.floor(1000 + Math.random() * 9000);
  return `${letters}-${String(num).slice(0, 4)}`;
}

/**
 * Calculates adherence % over the last `daysWindow` days (inclusive of referenceIso).
 * Compares distinct active days with completed logs against expected active days (capped at 100%).
 */
export function calculateAdherencePercent(
  exercises: PrescribedExercise[],
  logs: WorkoutLog[],
  referenceIso: string,
  daysWindow = 7,
): number {
  const activeExercises = exercises.filter((ex) => ex.active);
  if (activeExercises.length === 0) return 0;

  const startIso = addDaysIso(referenceIso, -(daysWindow - 1));
  const windowLogs = logs.filter((l) => l.date >= startIso && l.date <= referenceIso);
  if (windowLogs.length === 0) return 0;

  // Clinical weekly adherence: distinct active training days vs 5 target days per week
  const activeDays = new Set(windowLogs.map((l) => l.date)).size;
  const targetDays = Math.max(1, Math.round((daysWindow * 5) / 7));
  return Math.min(100, Math.round((activeDays / targetDays) * 100));
}

/**
 * Counts consecutive days with at least 1 logged exercise ending at referenceIso (or yesterday if not logged today yet).
 */
export function calculateStreakDays(logs: WorkoutLog[], referenceIso: string): number {
  if (logs.length === 0) return 0;
  const datesSet = new Set(logs.map((l) => l.date));

  let cursor = referenceIso;
  if (!datesSet.has(cursor)) {
    const yesterday = addDaysIso(referenceIso, -1);
    if (!datesSet.has(yesterday)) {
      return 0;
    }
    cursor = yesterday;
  }

  let streak = 0;
  while (datesSet.has(cursor)) {
    streak += 1;
    cursor = addDaysIso(cursor, -1);
  }
  return streak;
}

export interface WeeklyDayPoint {
  iso: string;
  dayShort: DayShort;
  dayNum: number;
  completedCount: number;
  avgPain: number | null;
}

export function calculateWeeklyActivity(logs: WorkoutLog[], referenceIso: string): WeeklyDayPoint[] {
  const [y, m, d] = referenceIso.split('-').map(Number);
  const refUtc = new Date(Date.UTC(y, m - 1, d));
  const mondayOffset = (refUtc.getUTCDay() + 6) % 7; // 0 = Lun .. 6 = Dom
  const mondayIso = addDaysIso(referenceIso, -mondayOffset);

  const result: WeeklyDayPoint[] = [];
  for (let i = 0; i < 7; i += 1) {
    const iso = addDaysIso(mondayIso, i);
    const dayLogs = logs.filter((l) => l.date === iso);
    const avgPain =
      dayLogs.length > 0
        ? Number((dayLogs.reduce((acc, l) => acc + l.painEva, 0) / dayLogs.length).toFixed(1))
        : null;
    result.push({
      iso,
      dayShort: getDayShortFromIso(iso),
      dayNum: Number(iso.split('-')[2]),
      completedCount: dayLogs.length,
      avgPain,
    });
  }
  return result;
}

export interface PainTrendPoint {
  date: string;
  label: string;
  painEva: number;
  source: 'Evaluación' | 'Evolución' | 'Rutina';
}

export function calculatePainTrend(
  evaluations: ClinicalEvaluation[],
  evolutions: ClinicalEvolution[],
  logs: WorkoutLog[],
): PainTrendPoint[] {
  const byDate = new Map<string, { sum: number; count: number; source: PainTrendPoint['source'] }>();

  const pushPoint = (date: string, pain: number, source: PainTrendPoint['source']) => {
    const existing = byDate.get(date);
    if (!existing) {
      byDate.set(date, { sum: pain, count: 1, source });
    } else {
      existing.sum += pain;
      existing.count += 1;
      // Prioritize clinical source label if present
      if (source === 'Evaluación' || (source === 'Evolución' && existing.source === 'Rutina')) {
        existing.source = source;
      }
    }
  };

  for (const ev of evaluations) pushPoint(ev.date, ev.painMovementEva, 'Evaluación');
  for (const evo of evolutions) pushPoint(evo.date, evo.painEva, 'Evolución');
  for (const log of logs) pushPoint(log.date, log.painEva, 'Rutina');

  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([date, agg]) => ({
      date,
      label: formatShortDateEs(date),
      painEva: Number((agg.sum / agg.count).toFixed(1)),
      source: agg.source,
    }));
}

export interface EvaluationDelta {
  hasComparison: boolean;
  initial: ClinicalEvaluation | null;
  latest: ClinicalEvaluation | null;
  romDelta: number;
  functionalDelta: number;
  painMovementDelta: number;
  strengthDelta: number;
}

export function calculateEvaluationDelta(evaluations: ClinicalEvaluation[]): EvaluationDelta {
  if (evaluations.length === 0) {
    return {
      hasComparison: false,
      initial: null,
      latest: null,
      romDelta: 0,
      functionalDelta: 0,
      painMovementDelta: 0,
      strengthDelta: 0,
    };
  }
  const sorted = [...evaluations].sort((a, b) => a.date.localeCompare(b.date));
  const initial = sorted[0];
  const latest = sorted[sorted.length - 1];
  return {
    hasComparison: sorted.length >= 2,
    initial,
    latest,
    romDelta: latest.romDegrees - initial.romDegrees,
    functionalDelta: latest.functionalScore - initial.functionalScore,
    painMovementDelta: latest.painMovementEva - initial.painMovementEva,
    strengthDelta: Number((latest.strengthDaniels - initial.strengthDaniels).toFixed(1)),
  };
}

export interface ClinicalAlert {
  patientId: string;
  patientName: string;
  severity: 'alta' | 'media';
  label: string;
  detail: string;
}

export function getClinicalAlerts(
  patients: Patient[],
  exercisesByPatient: Record<string, PrescribedExercise[]>,
  logsByPatient: Record<string, WorkoutLog[]>,
  evolutionsByPatient: Record<string, ClinicalEvolution[]>,
  referenceIso: string,
): ClinicalAlert[] {
  const alerts: ClinicalAlert[] = [];

  for (const patient of patients) {
    if (patient.status === 'Alta') continue;

    const logs = logsByPatient[patient.id] ?? [];
    const evos = evolutionsByPatient[patient.id] ?? [];
    const exs = exercisesByPatient[patient.id] ?? [];

    const sortedLogs = [...logs].sort((a, b) => b.date.localeCompare(a.date));
    const latestLog = sortedLogs[0];
    const sortedEvos = [...evos].sort((a, b) => b.date.localeCompare(a.date));
    const latestEvo = sortedEvos[0];

    const latestPain = latestLog && (!latestEvo || latestLog.date >= latestEvo.date)
      ? latestLog.painEva
      : latestEvo?.painEva ?? 0;

    if (latestPain >= 7) {
      alerts.push({
        patientId: patient.id,
        patientName: patient.fullName,
        severity: 'alta',
        label: `Dolor elevado (EVA ${latestPain}/10)`,
        detail: latestLog ? `Reportado en ${latestLog.exerciseTitle}` : 'Registrado en última evolución clínica',
      });
    }

    const adherence = calculateAdherencePercent(exs, logs, referenceIso, 7);
    if (exs.some((e) => e.active) && adherence < 50) {
      alerts.push({
        patientId: patient.id,
        patientName: patient.fullName,
        severity: 'media',
        label: `Baja adherencia semanal (${adherence}%)`,
        detail: `Plan en ${patient.phase} · Conviene revisar recordatorios o carga`,
      });
    }
  }

  return alerts.sort((a, b) => (a.severity === 'alta' && b.severity !== 'alta' ? -1 : 1));
}

// --- Blueprint-Synchronized Form Validators ---

const VALID_INSURANCES: readonly HealthInsurance[] = ['Fonasa', 'Isapre', 'Particular'];

export function validatePatientInput(input: {
  fullName: string;
  documentId: string;
  birthDate: string;
  healthInsurance: HealthInsurance | string;
  patientEmail: string;
  weightKg?: number;
  heightCm?: number;
  medicalDiagnosis?: string;
  diagnosis: string;
  goals: string;
  accessCode: string;
}, referenceIso?: string): string | null {
  const name = input.fullName.trim();
  if (name.length < BLUEPRINT_LIMITS.fullNameMin || name.length > BLUEPRINT_LIMITS.fullNameMax) {
    return 'El nombre completo debe tener entre 2 y 120 caracteres.';
  }
  const doc = input.documentId.trim();
  if (doc.length < BLUEPRINT_LIMITS.documentIdMin || doc.length > BLUEPRINT_LIMITS.documentIdMax) {
    return 'El RUT debe tener entre 3 y 40 caracteres.';
  }
  const computedAge = calculateAgeFromBirthDate(input.birthDate.trim(), referenceIso);
  if (computedAge === null) {
    return 'Ingresa una fecha de nacimiento válida.';
  }
  if (!VALID_INSURANCES.includes(input.healthInsurance as HealthInsurance)) {
    return 'Selecciona una previsión válida (Fonasa, Isapre o Particular).';
  }
  if (
    input.weightKg !== undefined &&
    (!Number.isFinite(input.weightKg) || input.weightKg < 1 || input.weightKg > 350)
  ) {
    return 'El peso debe estar entre 1 y 350 kg.';
  }
  if (
    input.heightCm !== undefined &&
    (!Number.isFinite(input.heightCm) || input.heightCm < 30 || input.heightCm > 250)
  ) {
    return 'La estatura debe estar entre 30 y 250 cm.';
  }
  if (input.patientEmail.trim().length > BLUEPRINT_LIMITS.emailMax) {
    return 'El correo electrónico excede el límite de 160 caracteres.';
  }
  if (input.patientEmail.trim().length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.patientEmail.trim())) {
    return 'Ingresa un correo electrónico válido para vincular la app del paciente.';
  }
  const medDiag = (input.medicalDiagnosis ?? '').trim();
  if (medDiag.length > BLUEPRINT_LIMITS.medicalDiagnosisMax) {
    return `El diagnóstico médico no puede superar ${BLUEPRINT_LIMITS.medicalDiagnosisMax} caracteres.`;
  }
  const diag = input.diagnosis.trim();
  if (diag.length < BLUEPRINT_LIMITS.diagnosisMin || diag.length > BLUEPRINT_LIMITS.diagnosisMax) {
    return `El diagnóstico kinésico es obligatorio (${BLUEPRINT_LIMITS.diagnosisMin} a ${BLUEPRINT_LIMITS.diagnosisMax} caracteres).`;
  }
  if (input.goals.trim().length > BLUEPRINT_LIMITS.goalsMax) {
    return 'Los objetivos clínicos no pueden superar 500 caracteres.';
  }
  const code = input.accessCode.trim().toUpperCase();
  if (code.length < 4 || code.length > 16 || !BLUEPRINT_LIMITS.accessCodePattern.test(code)) {
    return 'El código de acceso debe tener 4 a 16 caracteres (letras mayúsculas, números o guión).';
  }
  return null;
}

export const MAX_VIDEOS_PER_EXERCISE = 10;

export function isValidHttpsVideoUrl(raw?: string | null): boolean {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || trimmed.length > 500) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function sanitizeExerciseVideos(raw?: unknown): ExerciseVideoAttachment[] {
  if (!Array.isArray(raw)) return [];
  const result: ExerciseVideoAttachment[] = [];

  for (let idx = 0; idx < raw.length && result.length < MAX_VIDEOS_PER_EXERCISE; idx += 1) {
    const item = raw[idx];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;

    const rawUrl = typeof rec.videoUrl === 'string' ? rec.videoUrl.trim().slice(0, 500) : '';
    const videoUrl = isValidHttpsVideoUrl(rawUrl) ? rawUrl : undefined;

    const rawVideoId = typeof rec.videoId === 'string' ? rec.videoId.trim().slice(0, 128) : '';
    const videoId = /^[a-zA-Z0-9_-]+$/.test(rawVideoId) ? rawVideoId : undefined;

    if (!videoUrl && !videoId) continue;

    const rawId = typeof rec.id === 'string' ? rec.id.trim().slice(0, 128) : '';
    const id = /^[a-zA-Z0-9_-]+$/.test(rawId) ? rawId : `vid-${idx + 1}`;

    const rawLabel = typeof rec.label === 'string' ? rec.label.trim().slice(0, 80) : '';
    const rawName = typeof rec.videoName === 'string' ? rec.videoName.trim().slice(0, 140) : '';

    const clean: ExerciseVideoAttachment = { id };
    if (rawLabel) clean.label = rawLabel;
    if (videoUrl) clean.videoUrl = videoUrl;
    if (videoId) clean.videoId = videoId;
    if (rawName) clean.videoName = rawName;
    result.push(clean);
  }

  return result;
}

/**
 * Returns the normalized ordered list of videos attached to an exercise,
 * transparently supporting both the multi-video `videos[]` array and legacy
 * single-video (`videoUrl` / `videoId`) fields.
 */
export const ROUTINE_TIME_OF_DAY_OPTIONS: readonly RoutineTimeOfDay[] = [
  'Mañana',
  'Tarde',
  'Noche',
  'Libre',
];

export function normalizeRoutineTimeOfDay(raw?: unknown): RoutineTimeOfDay | undefined {
  if (raw === 'Mañana' || raw === 'Tarde' || raw === 'Noche' || raw === 'Libre') {
    return raw;
  }
  return undefined;
}

export function getRoutineTimeOfDayOrder(timeOfDay?: RoutineTimeOfDay): number {
  switch (timeOfDay) {
    case 'Mañana':
      return 0;
    case 'Tarde':
      return 1;
    case 'Noche':
      return 2;
    default:
      return 3;
  }
}

export function sanitizeSavedRoutineExercises(raw?: unknown): SavedRoutineExerciseItem[] {
  if (!Array.isArray(raw)) return [];
  const result: SavedRoutineExerciseItem[] = [];

  for (let idx = 0; idx < raw.length && result.length < 30; idx += 1) {
    const item = raw[idx];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const title = typeof rec.title === 'string' ? rec.title.trim().slice(0, 120) : '';
    if (title.length < 2) continue;

    const category =
      typeof rec.category === 'string' && rec.category.trim().length >= 2
        ? rec.category.trim().slice(0, 60)
        : 'Rehabilitación';
    const setsRaw = Number(rec.sets);
    const sets = Number.isFinite(setsRaw) ? Math.max(1, Math.min(20, Math.round(setsRaw))) : 3;
    const reps =
      typeof rec.reps === 'string' && rec.reps.trim().length > 0
        ? rec.reps.trim().slice(0, 40)
        : '10 reps';
    const restRaw = Number(rec.restSeconds);
    const restSeconds = Number.isFinite(restRaw)
      ? Math.max(0, Math.min(600, Math.round(restRaw)))
      : 45;
    const load = typeof rec.load === 'string' ? rec.load.trim().slice(0, 80) : '';
    const tips = typeof rec.tips === 'string' ? rec.tips.trim().slice(0, 600) : '';
    const caution = typeof rec.caution === 'string' ? rec.caution.trim().slice(0, 300) : '';
    const videos = sanitizeExerciseVideos(rec.videos);

    const clean: SavedRoutineExerciseItem = {
      title,
      category,
      sets,
      reps,
      restSeconds,
      tips,
    };
    if (load) clean.load = load;
    if (caution) clean.caution = caution;
    if (videos.length > 0) clean.videos = videos;
    result.push(clean);
  }

  return result;
}

export function getExerciseVideos(
  ex: Pick<PrescribedExercise, 'videos' | 'videoUrl' | 'videoId' | 'videoName'>,
): ExerciseVideoAttachment[] {
  const fromArray = sanitizeExerciseVideos(ex.videos);
  if (fromArray.length > 0) return fromArray;
  return sanitizeExerciseVideos([
    {
      id: 'primary-video',
      videoUrl: ex.videoUrl,
      videoId: ex.videoId,
      videoName: ex.videoName,
    },
  ]);
}

export function validateExerciseInput(input: {
  title: string;
  category: string;
  sets: number;
  reps: string;
  restSeconds: number;
  frequency: string;
  tips: string;
  caution?: string;
  videoUrl?: string;
  videos?: Array<{
    label?: string;
    videoUrl?: string;
    videoId?: string;
    videoName?: string;
  }>;
  routineTitle?: string;
  routineVideoUrl?: string;
}): string | null {
  const title = input.title.trim();
  if (title.length < BLUEPRINT_LIMITS.exerciseTitleMin || title.length > BLUEPRINT_LIMITS.exerciseTitleMax) {
    return 'El nombre del ejercicio debe tener entre 2 y 120 caracteres.';
  }
  if (input.category.trim().length < 2 || input.category.trim().length > 60) {
    return 'La categoría es obligatoria (2 a 60 caracteres).';
  }
  if (!Number.isFinite(input.sets) || input.sets < 1 || input.sets > 20) {
    return 'Las series deben estar entre 1 y 20.';
  }
  if (input.reps.trim().length < 1 || input.reps.trim().length > 40) {
    return 'Especifica las repeticiones o tiempo (ej. 12 reps o 30 seg).';
  }
  if (!Number.isFinite(input.restSeconds) || input.restSeconds < 0 || input.restSeconds > 600) {
    return 'El descanso debe estar entre 0 y 600 segundos.';
  }
  if (input.frequency.trim().length < 2 || input.frequency.trim().length > 60) {
    return 'Especifica la frecuencia (ej. Diario o Lun-Mié-Vie).';
  }
  const tips = input.tips.trim();
  if (tips.length > BLUEPRINT_LIMITS.tipsMax) {
    return 'Los tips de ejecución no pueden superar 600 caracteres.';
  }
  if ((input.caution ?? '').trim().length > BLUEPRINT_LIMITS.cautionMax) {
    return 'La señal de alerta no puede superar 300 caracteres.';
  }
  if ((input.routineTitle ?? '').trim().length > 120) {
    return 'El nombre de la rutina no puede superar 120 caracteres.';
  }
  if ((input.videoUrl ?? '').trim().length > 0 && !isValidHttpsVideoUrl(input.videoUrl)) {
    return 'El enlace de video del ejercicio debe comenzar con https:// (YouTube, Google Drive, Vimeo, Dropbox o MP4).';
  }
  if (input.videos !== undefined) {
    if (input.videos.length > MAX_VIDEOS_PER_EXERCISE) {
      return `Puedes agregar hasta ${MAX_VIDEOS_PER_EXERCISE} videos por ejercicio.`;
    }
    for (let i = 0; i < input.videos.length; i += 1) {
      const v = input.videos[i];
      if ((v.label ?? '').trim().length > 80) {
        return `La etiqueta del video #${i + 1} no puede superar 80 caracteres.`;
      }
      const trimmedUrl = (v.videoUrl ?? '').trim();
      const trimmedId = (v.videoId ?? '').trim();
      if (trimmedUrl.length > 0 && !isValidHttpsVideoUrl(trimmedUrl)) {
        return `El enlace del video #${i + 1} debe comenzar con https:// (YouTube, Google Drive, Vimeo, Dropbox o MP4).`;
      }
      if (!trimmedUrl && !trimmedId) {
        return `El video #${i + 1} necesita un enlace https:// o un archivo MP4 subido.`;
      }
    }
  }
  if (
    (input.routineVideoUrl ?? '').trim().length > 0 &&
    !isValidHttpsVideoUrl(input.routineVideoUrl)
  ) {
    return 'El enlace de video de la rutina debe comenzar con https:// (YouTube, Google Drive, Vimeo, Dropbox o MP4).';
  }
  return null;
}

export function validateEvolutionInput(input: {
  date: string;
  sessionNumber: number;
  workDurationMinutes?: number;
  painEva: number;
  therapiesUsed?: string[];
  exercisesPerformed?: Array<{
    name: string;
    sets?: string;
    reps?: string;
    load?: string;
    notes?: string;
  }>;
  mobilityNotes: string;
  treatmentPerformed: string;
  nextPlan?: string;
}): string | null {
  if (!BLUEPRINT_LIMITS.datePattern.test(input.date)) {
    return 'La fecha debe tener formato AAAA-MM-DD.';
  }
  if (!Number.isFinite(input.sessionNumber) || input.sessionNumber < 1 || input.sessionNumber > 500) {
    return 'El número de sesión debe estar entre 1 y 500.';
  }
  if (
    input.workDurationMinutes !== undefined &&
    (!Number.isFinite(input.workDurationMinutes) ||
      input.workDurationMinutes < 5 ||
      input.workDurationMinutes > 240)
  ) {
    return 'El tiempo de trabajo debe estar entre 5 y 240 minutos.';
  }
  if (!Number.isFinite(input.painEva) || input.painEva < 0 || input.painEva > 10) {
    return 'El dolor EVA debe estar entre 0 y 10.';
  }
  const therapies = (input.therapiesUsed ?? []).map((t) => t.trim()).filter(Boolean);
  if (therapies.length > 20) {
    return 'Puedes registrar hasta 20 terapias por sesión.';
  }
  for (const t of therapies) {
    if (t.length > 80) {
      return 'Cada terapia registrada no puede superar 80 caracteres.';
    }
  }
  const exercises = input.exercisesPerformed ?? [];
  if (exercises.length > 30) {
    return 'Puedes registrar hasta 30 ejercicios por sesión.';
  }
  for (const ex of exercises) {
    if (ex.name.trim().length < 2 || ex.name.trim().length > 120) {
      return 'Cada ejercicio realizado debe tener un nombre válido (2 a 120 caracteres).';
    }
  }
  if (input.mobilityNotes.trim().length > 600) {
    return 'Las observaciones de estado y movilidad no pueden superar 600 caracteres.';
  }
  if (input.treatmentPerformed.trim().length > 600) {
    return 'El detalle del tratamiento no puede superar 600 caracteres.';
  }
  if ((input.nextPlan ?? '').trim().length > 400) {
    return 'El plan para la próxima sesión no puede superar 400 caracteres.';
  }
  const hasIntervention =
    therapies.length > 0 ||
    exercises.length > 0 ||
    input.treatmentPerformed.trim().length >= 2 ||
    (input.workDurationMinutes !== undefined && input.workDurationMinutes >= 5);
  if (!hasIntervention) {
    return 'Registra el tiempo de trabajo, una terapia utilizada, un ejercicio realizado o un detalle de la sesión.';
  }
  return null;
}

export function validateEvaluationInput(input: {
  date: string;
  painRestEva: number;
  painMovementEva: number;
  painWorstEva?: number;
  romDegrees: number;
  romPassiveDegrees?: number;
  romContralateralDegrees?: number;
  romJointLabel: string;
  romEntries?: Array<{
    jointLabel: string;
    activeDegrees: number;
    passiveDegrees?: number;
    contralateralDegrees?: number;
  }>;
  strengthDaniels: number;
  strengthEntries?: Array<{
    muscle: string;
    daniels: number;
  }>;
  functionalTestName: string;
  functionalScore: number;
  clinicalSummary: string;
  bodyComposition?: EvaluationBodyComposition;
}): string | null {
  if (!BLUEPRINT_LIMITS.datePattern.test(input.date)) {
    return 'La fecha debe tener formato AAAA-MM-DD.';
  }
  if (
    !Number.isFinite(input.painRestEva) ||
    !Number.isFinite(input.painMovementEva) ||
    input.painRestEva < 0 ||
    input.painRestEva > 10 ||
    input.painMovementEva < 0 ||
    input.painMovementEva > 10
  ) {
    return 'Los puntajes de dolor EVA deben estar entre 0 y 10.';
  }
  if (
    input.painWorstEva !== undefined &&
    (!Number.isFinite(input.painWorstEva) || input.painWorstEva < 0 || input.painWorstEva > 10)
  ) {
    return 'El dolor EVA en su peor momento debe estar entre 0 y 10.';
  }
  if (!Number.isFinite(input.romDegrees) || input.romDegrees < 0 || input.romDegrees > 360) {
    return 'El rango articular (ROM activo) debe estar entre 0° y 360°.';
  }
  if (
    input.romPassiveDegrees !== undefined &&
    (!Number.isFinite(input.romPassiveDegrees) || input.romPassiveDegrees < 0 || input.romPassiveDegrees > 360)
  ) {
    return 'El ROM pasivo debe estar entre 0° y 360°.';
  }
  if (
    input.romContralateralDegrees !== undefined &&
    (!Number.isFinite(input.romContralateralDegrees) ||
      input.romContralateralDegrees < 0 ||
      input.romContralateralDegrees > 360)
  ) {
    return 'El ROM contralateral debe estar entre 0° y 360°.';
  }
  if (input.romJointLabel.trim().length < 2 || input.romJointLabel.trim().length > 100) {
    return 'Indica la articulación / movimiento evaluado (ej. Flexión rodilla).';
  }
  if (input.romEntries) {
    if (input.romEntries.length > 15) {
      return 'Puedes registrar hasta 15 mediciones de ROM por evaluación.';
    }
    for (const entry of input.romEntries) {
      if (entry.jointLabel.trim().length < 2 || entry.jointLabel.trim().length > 100) {
        return 'Cada articulación agregada en ROM debe tener un nombre válido (2 a 100 caracteres).';
      }
      if (!Number.isFinite(entry.activeDegrees) || entry.activeDegrees < 0 || entry.activeDegrees > 360) {
        return `El ROM activo de "${entry.jointLabel.trim()}" debe estar entre 0° y 360°.`;
      }
      if (
        entry.passiveDegrees !== undefined &&
        (!Number.isFinite(entry.passiveDegrees) || entry.passiveDegrees < 0 || entry.passiveDegrees > 360)
      ) {
        return `El ROM pasivo de "${entry.jointLabel.trim()}" debe estar entre 0° y 360°.`;
      }
      if (
        entry.contralateralDegrees !== undefined &&
        (!Number.isFinite(entry.contralateralDegrees) ||
          entry.contralateralDegrees < 0 ||
          entry.contralateralDegrees > 360)
      ) {
        return `El ROM contralateral de "${entry.jointLabel.trim()}" debe estar entre 0° y 360°.`;
      }
    }
  }
  if (!Number.isFinite(input.strengthDaniels) || input.strengthDaniels < 0 || input.strengthDaniels > 5) {
    return 'La fuerza muscular (escala Daniels) debe estar entre 0 y 5.';
  }
  if (input.strengthEntries) {
    if (input.strengthEntries.length > 20) {
      return 'Puedes registrar hasta 20 grupos musculares por evaluación.';
    }
    for (const item of input.strengthEntries) {
      if (item.muscle.trim().length < 2 || item.muscle.trim().length > 80) {
        return 'Cada músculo agregado debe tener un nombre válido (2 a 80 caracteres).';
      }
      if (!Number.isFinite(item.daniels) || item.daniels < 0 || item.daniels > 5) {
        return `La fuerza Daniels de "${item.muscle.trim()}" debe estar entre 0 y 5.`;
      }
    }
  }
  if (input.functionalTestName.trim().length < 2 || input.functionalTestName.trim().length > 140) {
    return 'Indica el nombre del test funcional aplicado.';
  }
  if (!Number.isFinite(input.functionalScore) || input.functionalScore < 0 || input.functionalScore > 100) {
    return 'El puntaje funcional debe estar entre 0 y 100%.';
  }
  if (input.clinicalSummary.trim().length < 2 || input.clinicalSummary.trim().length > 1500) {
    return 'Agrega una conclusión clínica para la evaluación (2 a 1500 caracteres).';
  }
  if (input.bodyComposition) {
    const bcErr = validateOptionalBodyCompositionFields(input.bodyComposition);
    if (bcErr) return bcErr;
  }
  return null;
}

export function validateReminderInput(input: {
  title: string;
  time: string;
  days: DayShort[];
  message?: string;
}): string | null {
  const title = input.title.trim();
  if (title.length < BLUEPRINT_LIMITS.reminderTitleMin || title.length > BLUEPRINT_LIMITS.reminderTitleMax) {
    return 'El título del recordatorio debe tener entre 2 y 100 caracteres.';
  }
  if (!BLUEPRINT_LIMITS.timePattern.test(input.time)) {
    return 'La hora debe tener formato HH:MM (24h).';
  }
  if (!Array.isArray(input.days) || input.days.length < 1 || input.days.length > 7) {
    return 'Selecciona al menos un día de la semana.';
  }
  if ((input.message ?? '').trim().length > BLUEPRINT_LIMITS.reminderMessageMax) {
    return 'El mensaje no puede superar 240 caracteres.';
  }
  return null;
}

export function validateWorkoutLogInput(input: {
  painEva: number;
  rpe: number;
  completedSets: number;
  notes?: string;
}): string | null {
  if (input.painEva < 0 || input.painEva > 10) {
    return 'El dolor EVA debe estar entre 0 y 10.';
  }
  if (input.rpe < 1 || input.rpe > 10) {
    return 'El esfuerzo percibido (RPE) debe estar entre 1 y 10.';
  }
  if (input.completedSets < 1 || input.completedSets > 20) {
    return 'Las series completadas deben estar entre 1 y 20.';
  }
  if ((input.notes ?? '').trim().length > BLUEPRINT_LIMITS.notesMax) {
    return 'Las notas no pueden superar 300 caracteres.';
  }
  return null;
}

export function describeEvaSeverity(eva: number): { label: string; colorClass: string } {
  if (eva <= 2) return { label: 'Leve', colorClass: 'text-[#15803D]' };
  if (eva <= 5) return { label: 'Moderado', colorClass: 'text-[#B45309]' };
  return { label: 'Alto', colorClass: 'text-[#B91C1C]' };
}

export function getNextReminderSummary(reminders: DailyReminder[]): DailyReminder | null {
  const active = reminders.filter((r) => r.enabled);
  if (active.length === 0) return null;
  return [...active].sort((a, b) => a.time.localeCompare(b.time))[0];
}

export interface CalendarCell {
  iso: string;
  dayNum: number;
  inCurrentMonth: boolean;
}

/**
 * Builds a Monday-first monthly calendar grid (35 or 42 cells) for (year, monthIndex 0-11).
 */
export function buildMonthlyCalendarGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstDayUtc = new Date(Date.UTC(year, monthIndex, 1));
  const jsWeekday = firstDayUtc.getUTCDay(); // 0=Sun..6=Sat
  const mondayOffset = (jsWeekday + 6) % 7; // 0=Mon..6=Sun

  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const totalCells = mondayOffset + daysInMonth > 35 ? 42 : 35;

  const startDate = new Date(Date.UTC(year, monthIndex, 1 - mondayOffset));
  const cells: CalendarCell[] = [];

  for (let i = 0; i < totalCells; i += 1) {
    const dt = new Date(
      Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate() + i),
    );
    const y = dt.getUTCFullYear();
    const m = dt.getUTCMonth();
    const d = dt.getUTCDate();
    cells.push({
      iso: `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      dayNum: d,
      inCurrentMonth: m === monthIndex && y === year,
    });
  }

  return cells;
}

const MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const WEEKDAYS_FULL_ES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];

export function formatMonthYearEs(year: number, monthIndex: number): string {
  return `${MONTHS_ES[monthIndex] ?? ''} ${year}`;
}

export function formatFullDateEs(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekday = WEEKDAYS_FULL_ES[dt.getUTCDay()] ?? '';
  const month = (MONTHS_ES[m - 1] ?? '').toLowerCase();
  return `${weekday} ${d} de ${month}`;
}

export function validateAppointmentInput(input: {
  patientId: string;
  date: string;
  time: string;
  durationMinutes: number;
  notes?: string;
}): string | null {
  if (!input.patientId.trim()) {
    return 'Selecciona un paciente para el agendamiento.';
  }
  if (!BLUEPRINT_LIMITS.datePattern.test(input.date)) {
    return 'La fecha debe tener formato AAAA-MM-DD.';
  }
  if (!BLUEPRINT_LIMITS.timePattern.test(input.time)) {
    return 'La hora debe tener formato HH:MM (24h).';
  }
  if (!Number.isFinite(input.durationMinutes) || input.durationMinutes < 15 || input.durationMinutes > 180) {
    return 'La duración debe estar entre 15 y 180 minutos.';
  }
  if ((input.notes ?? '').trim().length > BLUEPRINT_LIMITS.notesMax) {
    return 'Las notas no pueden superar 300 caracteres.';
  }
  return null;
}

export function getUpcomingPatientAppointments(
  appointments: Appointment[],
  patientId: string,
  referenceIso: string,
): Appointment[] {
  return appointments
    .filter(
      (a) =>
        a.patientId === patientId &&
        a.status !== 'Cancelada' &&
        a.status !== 'Realizada' &&
        a.date >= referenceIso,
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
}

export function getNextPatientAppointment(
  appointments: Appointment[],
  patientId: string,
  referenceIso: string,
): Appointment | null {
  return getUpcomingPatientAppointments(appointments, patientId, referenceIso)[0] ?? null;
}

export function describeRelativeDaysEs(targetIso: string, referenceIso: string): string {
  const [ty, tm, td] = targetIso.split('-').map(Number);
  const [ry, rm, rd] = referenceIso.split('-').map(Number);
  const targetUtc = Date.UTC(ty, tm - 1, td);
  const refUtc = Date.UTC(ry, rm - 1, rd);
  const diffDays = Math.round((targetUtc - refUtc) / 86_400_000);
  if (diffDays === 0) return 'Hoy';
  if (diffDays === 1) return 'Mañana';
  if (diffDays > 1) return `En ${diffDays} días`;
  if (diffDays === -1) return 'Ayer';
  return `Hace ${Math.abs(diffDays)} días`;
}

export function isExerciseScheduledOnDate(
  ex: PrescribedExercise,
  isoDate: string,
  blockedDates?: Set<string>,
): boolean {
  if (!ex.active) return false;
  if (blockedDates?.has(isoDate)) return false;
  if (ex.scheduleMode === 'daily') {
    const startIso =
      ex.dailyStartDate && BLUEPRINT_LIMITS.datePattern.test(ex.dailyStartDate)
        ? ex.dailyStartDate
        : ex.createdAt?.slice(0, 10) || '1970-01-01';
    return isoDate >= startIso;
  }
  return sanitizeScheduledDates(ex.scheduledDates, blockedDates).includes(isoDate);
}

export function sortPrescribedExercisesForDisplay(
  list: PrescribedExercise[],
): PrescribedExercise[] {
  return [...list].sort((a, b) => {
    const rA = a.routineId ?? '';
    const rB = b.routineId ?? '';
    if (rA !== rB) {
      if (rA && !rB) return -1;
      if (!rA && rB) return 1;
      return rA.localeCompare(rB);
    }
    const oA = typeof a.routineOrder === 'number' ? a.routineOrder : 999;
    const oB = typeof b.routineOrder === 'number' ? b.routineOrder : 999;
    if (oA !== oB) return oA - oB;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function buildExercisesByDateMap(
  exercises: PrescribedExercise[],
  blockedDates?: Set<string>,
  visibleDates?: string[],
): Map<string, PrescribedExercise[]> {
  const map = new Map<string, PrescribedExercise[]>();
  const addForDate = (iso: string, ex: PrescribedExercise) => {
    const list = map.get(iso) ?? [];
    if (!list.some((item) => item.id === ex.id)) {
      list.push(ex);
      map.set(iso, list);
    }
  };

  for (const ex of exercises) {
    if (!ex.active) continue;
    if (ex.scheduleMode === 'daily') {
      if (visibleDates && visibleDates.length > 0) {
        const startIso =
          ex.dailyStartDate && BLUEPRINT_LIMITS.datePattern.test(ex.dailyStartDate)
            ? ex.dailyStartDate
            : ex.createdAt?.slice(0, 10) || '1970-01-01';
        for (const iso of visibleDates) {
          if (blockedDates?.has(iso)) continue;
          if (iso >= startIso) {
            addForDate(iso, ex);
          }
        }
      }
      continue;
    }

    const cleanDates = sanitizeScheduledDates(ex.scheduledDates, blockedDates);
    for (const iso of cleanDates) {
      addForDate(iso, ex);
    }
  }

  for (const [iso, list] of map.entries()) {
    map.set(iso, sortPrescribedExercisesForDisplay(list));
  }

  return map;
}

export interface ExerciseRoutineGroup {
  key: string;
  routineId: string | null;
  routineTitle: string;
  location: PrescribedExercise['location'];
  timeOfDay?: RoutineTimeOfDay;
  scheduleMode: 'daily' | 'dates';
  dailyStartDate?: string;
  scheduledDates: string[];
  routineVideoUrl?: string;
  routineVideoId?: string;
  routineVideoName?: string;
  exercises: PrescribedExercise[];
  hasAnyVideo: boolean;
  active: boolean;
}

/**
 * Groups prescribed exercises by routineId (preserving routineOrder) while keeping
 * standalone/legacy exercises cleanly represented as individual entries.
 * Orders routines chronologically within the day: Mañana -> Tarde -> Noche -> Libre.
 */
export function groupExercisesIntoRoutines(
  exercises: PrescribedExercise[],
): ExerciseRoutineGroup[] {
  const byRoutine = new Map<string, PrescribedExercise[]>();
  const standalone: PrescribedExercise[] = [];

  for (const ex of exercises) {
    if (ex.routineId && ex.routineId.trim().length > 0) {
      const list = byRoutine.get(ex.routineId) ?? [];
      list.push(ex);
      byRoutine.set(ex.routineId, list);
    } else {
      standalone.push(ex);
    }
  }

  const groups: ExerciseRoutineGroup[] = [];

  for (const [routineId, rawList] of byRoutine.entries()) {
    const ordered = sortPrescribedExercisesForDisplay(rawList);
    const first = ordered[0];
    const allDates = Array.from(
      new Set(ordered.flatMap((ex) => sanitizeScheduledDates(ex.scheduledDates))),
    ).sort();
    const isDaily = ordered.some((ex) => ex.scheduleMode === 'daily');
    const dailyStart = ordered.find((ex) => ex.dailyStartDate)?.dailyStartDate;
    const timeOfDay = normalizeRoutineTimeOfDay(
      ordered.find((ex) => ex.timeOfDay)?.timeOfDay,
    );
    const routineVideoUrl = ordered.find((ex) => ex.routineVideoUrl)?.routineVideoUrl;
    const routineVideoId = ordered.find((ex) => ex.routineVideoId)?.routineVideoId;
    const routineVideoName = ordered.find((ex) => ex.routineVideoName)?.routineVideoName;
    const hasAnyVideo =
      Boolean(routineVideoUrl || routineVideoId) ||
      ordered.some((ex) => getExerciseVideos(ex).length > 0);

    groups.push({
      key: routineId,
      routineId,
      routineTitle: first.routineTitle?.trim() || `Rutina ${first.location}`,
      location: first.location,
      timeOfDay,
      scheduleMode: isDaily ? 'daily' : 'dates',
      dailyStartDate: dailyStart,
      scheduledDates: allDates,
      routineVideoUrl,
      routineVideoId,
      routineVideoName,
      exercises: ordered,
      hasAnyVideo,
      active: ordered.some((ex) => ex.active),
    });
  }

  for (const ex of standalone) {
    groups.push({
      key: `single-${ex.id}`,
      routineId: null,
      routineTitle: ex.routineTitle?.trim() || ex.title,
      location: ex.location,
      timeOfDay: normalizeRoutineTimeOfDay(ex.timeOfDay),
      scheduleMode: ex.scheduleMode === 'daily' ? 'daily' : 'dates',
      dailyStartDate: ex.dailyStartDate,
      scheduledDates: sanitizeScheduledDates(ex.scheduledDates),
      routineVideoUrl: ex.routineVideoUrl,
      routineVideoId: ex.routineVideoId,
      routineVideoName: ex.routineVideoName,
      exercises: [ex],
      hasAnyVideo: Boolean(ex.routineVideoUrl || ex.routineVideoId || getExerciseVideos(ex).length > 0),
      active: ex.active,
    });
  }

  return groups
    .map((group, index) => ({ group, index }))
    .sort((a, b) => {
      const orderDiff =
        getRoutineTimeOfDayOrder(a.group.timeOfDay) -
        getRoutineTimeOfDayOrder(b.group.timeOfDay);
      if (orderDiff !== 0) return orderDiff;
      return a.index - b.index;
    })
    .map((item) => item.group);
}

export const DEFAULT_PLAN_SESSIONS = 10;
export const DEFAULT_WEEKLY_SESSIONS_TARGET = 3;

export interface PatientSessionMetrics {
  planTotalSessions: number;
  completedSessions: number;
  pendingSessions: number;
  weeklyCompletedSessions: number;
  weeklyTargetSessions: number;
  nextAppointment: Appointment | null;
}

/**
 * Computes clinical session metrics aligned with Chilean kinesiology 10-session order cycles,
 * based exclusively on scheduled appointments in the Agenda:
 * - planTotalSessions: total sessions in the patient's medical order (default 10)
 * - completedSessions: appointments explicitly marked 'Realizada' on or before referenceIso
 *   (never counting 'Cancelada', 'Confirmada', 'Pendiente', future appointments, or separate evolution notes)
 * - pendingSessions: remaining sessions within the plan (max(0, planTotalSessions - completedSessions))
 * - weeklyCompletedSessions: 'Realizada' appointments in the current Monday–Sunday week (up to referenceIso)
 * - weeklyTargetSessions: target weekly sessions for this patient (e.g. 3 or 5, default 3)
 */
export function calculatePatientSessionMetrics(
  appointments: Appointment[],
  _evolutions: ClinicalEvolution[],
  patientId: string,
  referenceIso: string,
  planTotalSessions: number = DEFAULT_PLAN_SESSIONS,
  weeklyTargetSessions: number = DEFAULT_WEEKLY_SESSIONS_TARGET,
): PatientSessionMetrics {
  const safePlanTotal = Math.max(1, Math.min(50, Math.round(planTotalSessions || DEFAULT_PLAN_SESSIONS)));
  const safeWeeklyTarget = Math.max(1, Math.min(7, Math.round(weeklyTargetSessions || DEFAULT_WEEKLY_SESSIONS_TARGET)));

  const patientAppts = appointments.filter((a) => a.patientId === patientId);

  // Count strictly from the Agenda: only appointments explicitly marked 'Realizada' on or before today.
  // Canceled ('Cancelada'), upcoming ('Confirmada'/'Pendiente'), and future appointments never count.
  const completedAppts = patientAppts.filter(
    (a) => a.status === 'Realizada' && a.date <= referenceIso,
  );

  const completedSessions = completedAppts.length;
  const pendingSessions = Math.max(0, safePlanTotal - completedSessions);

  const [y, m, d] = referenceIso.split('-').map(Number);
  const refUtc = new Date(Date.UTC(y, m - 1, d));
  const mondayOffset = (refUtc.getUTCDay() + 6) % 7; // 0 = Mon .. 6 = Sun
  const weekStartIso = addDaysIso(referenceIso, -mondayOffset);
  const weekEndIso = addDaysIso(weekStartIso, 6);

  const weeklyCompletedSessions = completedAppts.filter(
    (a) => a.date >= weekStartIso && a.date <= weekEndIso,
  ).length;

  const nextAppointment = getNextPatientAppointment(appointments, patientId, referenceIso);

  return {
    planTotalSessions: safePlanTotal,
    completedSessions,
    pendingSessions,
    weeklyCompletedSessions,
    weeklyTargetSessions: safeWeeklyTarget,
    nextAppointment,
  };
}

/**
 * Returns a Map of ISO dates (YYYY-MM-DD) blocked by non-cancelled kinesiology appointments
 * for a specific patient, sorted by appointment time.
 */
export function getBlockedSessionDatesForPatient(
  appointments: Appointment[],
  patientId: string,
): Map<string, Appointment[]> {
  const map = new Map<string, Appointment[]>();
  for (const appt of appointments) {
    if (appt.patientId !== patientId || appt.status === 'Cancelada') continue;
    const list = map.get(appt.date) ?? [];
    list.push(appt);
    map.set(appt.date, list);
  }
  for (const [dateKey, list] of map.entries()) {
    map.set(
      dateKey,
      [...list].sort((a, b) => a.time.localeCompare(b.time)),
    );
  }
  return map;
}

/**
 * Deduplicates, validates (YYYY-MM-DD), optionally filters out blocked session dates,
 * caps at 90 entries (matching Firestore rules), and sorts chronologically.
 */
export function sanitizeScheduledDates(
  dates: string[] | undefined,
  blockedDates?: Set<string>,
): string[] {
  if (!Array.isArray(dates)) return [];
  const unique = new Set<string>();
  for (const raw of dates) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!BLUEPRINT_LIMITS.datePattern.test(trimmed)) continue;
    if (blockedDates?.has(trimmed)) continue;
    unique.add(trimmed);
  }
  return Array.from(unique).sort((a, b) => a.localeCompare(b)).slice(0, 90);
}

export interface ToggleExerciseDateResult {
  dates: string[];
  blocked: boolean;
  changed: boolean;
}

/**
 * Toggles an exercise on a specific ISO date, blocking any date that has a scheduled kinesiology session.
 */
export function toggleExerciseScheduledDate(
  currentDates: string[] | undefined,
  isoDate: string,
  blockedDates: Set<string>,
): ToggleExerciseDateResult {
  const cleanCurrent = sanitizeScheduledDates(currentDates, blockedDates);
  if (!BLUEPRINT_LIMITS.datePattern.test(isoDate)) {
    return { dates: cleanCurrent, blocked: false, changed: false };
  }
  if (blockedDates.has(isoDate)) {
    return { dates: cleanCurrent, blocked: true, changed: false };
  }
  const exists = cleanCurrent.includes(isoDate);
  if (exists) {
    return {
      dates: cleanCurrent.filter((d) => d !== isoDate),
      blocked: false,
      changed: true,
    };
  }
  if (cleanCurrent.length >= 90) {
    return { dates: cleanCurrent, blocked: false, changed: false };
  }
  return {
    dates: [...cleanCurrent, isoDate].sort((a, b) => a.localeCompare(b)),
    blocked: false,
    changed: true,
  };
}

export const SELECTABLE_ZONES: readonly { id: SelectableZoneId; label: string }[] = [
  { id: 'cabeza', label: 'Cabeza' },
  { id: 'cervical', label: 'Columna cervical' },
  { id: 'espalda-alta', label: 'Zona torácica / Dorsal' },
  { id: 'lumbar', label: 'Columna lumbar' },
  { id: 'hombro-der', label: 'Hombro derecho' },
  { id: 'hombro-izq', label: 'Hombro izquierdo' },
  { id: 'brazo-der', label: 'Brazo derecho' },
  { id: 'brazo-izq', label: 'Brazo izquierdo' },
  { id: 'codo-der', label: 'Codo derecho' },
  { id: 'codo-izq', label: 'Codo izquierdo' },
  { id: 'antebrazo-der', label: 'Antebrazo derecho' },
  { id: 'antebrazo-izq', label: 'Antebrazo izquierdo' },
  { id: 'muneca-der', label: 'Muñeca derecha' },
  { id: 'muneca-izq', label: 'Muñeca izquierda' },
  { id: 'mano-der', label: 'Mano derecha' },
  { id: 'mano-izq', label: 'Mano izquierda' },
  { id: 'cadera-der', label: 'Cadera derecha' },
  { id: 'cadera-izq', label: 'Cadera izquierda' },
  { id: 'muslo-der', label: 'Muslo derecho' },
  { id: 'muslo-izq', label: 'Muslo izquierdo' },
  { id: 'rodilla-der', label: 'Rodilla derecha' },
  { id: 'rodilla-izq', label: 'Rodilla izquierda' },
  { id: 'pantorrilla-der', label: 'Pantorrilla derecha' },
  { id: 'pantorrilla-izq', label: 'Pantorrilla izquierda' },
  { id: 'tobillo-der', label: 'Tobillo derecho' },
  { id: 'tobillo-izq', label: 'Tobillo izquierdo' },
  { id: 'pie-der', label: 'Pie derecho' },
  { id: 'pie-izq', label: 'Pie izquierdo' },
];

export const VALID_SELECTABLE_ZONE_IDS: readonly SelectableZoneId[] = SELECTABLE_ZONES.map((z) => z.id);

const SELECTABLE_ZONE_SET = new Set<string>(VALID_SELECTABLE_ZONE_IDS);
const SELECTABLE_ZONE_LABEL_MAP = new Map<SelectableZoneId, string>(
  SELECTABLE_ZONES.map((z) => [z.id, z.label]),
);

export const TREATMENT_AREA_OPTIONS: readonly string[] = SELECTABLE_ZONES.map((z) => z.label);

export function getSelectableZoneLabel(zoneId: SelectableZoneId): string {
  return SELECTABLE_ZONE_LABEL_MAP.get(zoneId) ?? zoneId;
}

export function expandAnatomicalZoneToSelectable(zoneId: AnatomicalZoneId): SelectableZoneId[] {
  switch (zoneId) {
    case 'hombro-bilateral':
      return ['hombro-der', 'hombro-izq'];
    case 'brazo-bilateral':
      return ['brazo-der', 'brazo-izq'];
    case 'antebrazo-bilateral':
      return ['antebrazo-der', 'antebrazo-izq'];
    case 'mano-bilateral':
      return ['mano-der', 'mano-izq'];
    case 'cadera-bilateral':
      return ['cadera-der', 'cadera-izq'];
    case 'muslo-bilateral':
      return ['muslo-der', 'muslo-izq'];
    case 'rodilla-bilateral':
      return ['rodilla-der', 'rodilla-izq'];
    case 'pantorrilla-bilateral':
      return ['pantorrilla-der', 'pantorrilla-izq'];
    case 'tobillo-bilateral':
      return ['tobillo-der', 'tobillo-izq'];
    case 'pie-bilateral':
      return ['pie-der', 'pie-izq'];
    default:
      return [zoneId];
  }
}

export function sanitizeAffectedAreas(areas: unknown): SelectableZoneId[] {
  if (!Array.isArray(areas)) return [];
  const seen = new Set<SelectableZoneId>();
  const result: SelectableZoneId[] = [];
  for (const raw of areas) {
    if (typeof raw !== 'string') continue;
    if (!SELECTABLE_ZONE_SET.has(raw)) continue;
    const id = raw as SelectableZoneId;
    if (!seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result.slice(0, SELECTABLE_ZONES.length);
}

export function toggleTreatmentZone(
  currentZones: SelectableZoneId[],
  zoneId: SelectableZoneId,
): SelectableZoneId[] {
  const clean = sanitizeAffectedAreas(currentZones);
  if (!SELECTABLE_ZONE_SET.has(zoneId)) return clean;
  if (clean.includes(zoneId)) {
    return clean.filter((id) => id !== zoneId);
  }
  return [...clean, zoneId];
}

export function formatTreatmentAreasSummary(zoneIds: SelectableZoneId[]): string {
  const clean = sanitizeAffectedAreas(zoneIds);
  if (clean.length === 0) return '';
  return clean.map(getSelectableZoneLabel).join(', ').slice(0, 80);
}

export const ANATOMICAL_ASPECTS: readonly AnatomicalAspect[] = [
  'Anterior',
  'Posterior',
  'Lateral',
  'Medial',
];

export const AFFECTED_STRUCTURE_TYPES: readonly AffectedStructureType[] = [
  'Músculo',
  'Articulación',
  'Hueso',
  'Tendón / Ligamento',
  'Mixto',
];

const ANATOMICAL_ASPECT_SET = new Set<string>(ANATOMICAL_ASPECTS);
const AFFECTED_STRUCTURE_TYPE_SET = new Set<string>(AFFECTED_STRUCTURE_TYPES);
const POSTERIOR_DEFAULT_ZONES = new Set<SelectableZoneId>([
  'cervical',
  'espalda-alta',
  'lumbar',
  'pantorrilla-der',
  'pantorrilla-izq',
]);

export const MAX_TREATMENT_ZONE_DETAILS = 28;
export const MAX_ZONE_STRUCTURES_LENGTH = 240;

export function getDefaultAspectForZone(zoneId: SelectableZoneId): AnatomicalAspect {
  return POSTERIOR_DEFAULT_ZONES.has(zoneId) ? 'Posterior' : 'Anterior';
}

export function getZoneDetailKey(zoneId: SelectableZoneId, aspect: AnatomicalAspect): string {
  return `${zoneId}::${aspect}`;
}

export function sanitizeTreatmentZoneDetails(details: unknown): TreatmentZoneDetail[] {
  if (!Array.isArray(details)) return [];
  const seen = new Set<string>();
  const result: TreatmentZoneDetail[] = [];

  for (const raw of details) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    if (typeof item.zoneId !== 'string' || !SELECTABLE_ZONE_SET.has(item.zoneId)) continue;
    const zoneId = item.zoneId as SelectableZoneId;

    const aspect: AnatomicalAspect =
      typeof item.aspect === 'string' && ANATOMICAL_ASPECT_SET.has(item.aspect)
        ? (item.aspect as AnatomicalAspect)
        : getDefaultAspectForZone(zoneId);

    const key = getZoneDetailKey(zoneId, aspect);
    if (seen.has(key)) continue;
    seen.add(key);

    const clean: TreatmentZoneDetail = { zoneId, aspect };

    if (
      typeof item.structureType === 'string' &&
      AFFECTED_STRUCTURE_TYPE_SET.has(item.structureType)
    ) {
      clean.structureType = item.structureType as AffectedStructureType;
    }

    if (typeof item.structures === 'string') {
      const trimmed = item.structures.trim().slice(0, MAX_ZONE_STRUCTURES_LENGTH);
      if (trimmed.length > 0) {
        clean.structures = trimmed;
      }
    }

    result.push(clean);
    if (result.length >= MAX_TREATMENT_ZONE_DETAILS) break;
  }

  return result;
}

export function extractUniqueZoneIdsFromDetails(
  details: TreatmentZoneDetail[],
): SelectableZoneId[] {
  const clean = sanitizeTreatmentZoneDetails(details);
  return sanitizeAffectedAreas(clean.map((d) => d.zoneId));
}

export function upsertTreatmentZoneDetail(
  currentDetails: TreatmentZoneDetail[],
  detail: TreatmentZoneDetail,
  previousKey?: string,
): TreatmentZoneDetail[] {
  const clean = sanitizeTreatmentZoneDetails(currentDetails);
  if (!SELECTABLE_ZONE_SET.has(detail.zoneId)) return clean;

  const normalized = sanitizeTreatmentZoneDetails([detail])[0];
  if (!normalized) return clean;

  const nextKey = getZoneDetailKey(normalized.zoneId, normalized.aspect);
  const filtered = clean.filter((entry) => {
    const k = getZoneDetailKey(entry.zoneId, entry.aspect);
    if (previousKey && k === previousKey) return false;
    if (k === nextKey) return false;
    return true;
  });

  if (previousKey) {
    const existingIdx = clean.findIndex(
      (entry) => getZoneDetailKey(entry.zoneId, entry.aspect) === previousKey,
    );
    if (existingIdx >= 0) {
      const copy = [...filtered];
      copy.splice(Math.min(existingIdx, copy.length), 0, normalized);
      return copy.slice(0, MAX_TREATMENT_ZONE_DETAILS);
    }
  }

  return [...filtered, normalized].slice(0, MAX_TREATMENT_ZONE_DETAILS);
}

export function removeTreatmentZoneDetail(
  currentDetails: TreatmentZoneDetail[],
  zoneId: SelectableZoneId,
  aspect: AnatomicalAspect,
): TreatmentZoneDetail[] {
  const targetKey = getZoneDetailKey(zoneId, aspect);
  return sanitizeTreatmentZoneDetails(currentDetails).filter(
    (entry) => getZoneDetailKey(entry.zoneId, entry.aspect) !== targetKey,
  );
}

export function formatTreatmentZoneDetailsSummary(details: TreatmentZoneDetail[]): string {
  const clean = sanitizeTreatmentZoneDetails(details);
  if (clean.length === 0) return '';
  return clean
    .map((entry) => `${getSelectableZoneLabel(entry.zoneId)} (${entry.aspect})`)
    .join(', ')
    .slice(0, 80);
}

const COMMON_FEMALE_NAMES = new Set([
  'sofia', 'valentina', 'camila', 'martina', 'isidora', 'florencia', 'emilia', 'antonia',
  'catalina', 'fernanda', 'paula', 'maria', 'lucia', 'daniela', 'javiera', 'constanza',
  'francisca', 'andrea', 'carolina', 'natalia', 'claudia', 'alejandra', 'macarena',
  'gabriela', 'barbara', 'karina', 'veronica', 'patricia', 'lorena', 'monica', 'carmen',
  'elena', 'ana', 'laura', 'sara', 'julieta', 'trinidad', 'amanda', 'belen', 'rocio',
  'pilar', 'ines', 'beatriz', 'raquel', 'silvia', 'teresa', 'marta', 'marisol',
]);

const COMMON_MALE_NAMES = new Set([
  'martin', 'diego', 'franco', 'mateo', 'benjamin', 'vicente', 'lucas', 'matias',
  'sebastian', 'nicolas', 'tomas', 'cristobal', 'agustin', 'joaquin', 'felipe', 'rodrigo',
  'ignacio', 'gabriel', 'daniel', 'carlos', 'juan', 'jose', 'pedro', 'pablo', 'luis',
  'jorge', 'miguel', 'andres', 'alejandro', 'francisco', 'ricardo', 'eduardo', 'fernando',
  'roberto', 'sergio', 'hector', 'cristian', 'gonzalo', 'claudio', 'patricio', 'marcelo',
  'mauricio', 'raul', 'oscar', 'esteban', 'alonso', 'maximiliano', 'bruno', 'emilio',
]);

/**
 * Returns explicit patient sex if stored, or infers Hombre/Mujer gracefully from Spanish first name
 * for legacy records created before sex was captured.
 */
export function inferPatientSex(patient: { sex?: PatientSex; fullName: string }): PatientSex {
  if (patient.sex === 'Hombre' || patient.sex === 'Mujer') {
    return patient.sex;
  }
  const firstRaw = patient.fullName.trim().split(/\s+/)[0] ?? '';
  const first = firstRaw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (COMMON_FEMALE_NAMES.has(first)) return 'Mujer';
  if (COMMON_MALE_NAMES.has(first)) return 'Hombre';
  if (first.endsWith('a') && !first.endsWith('ia') && first !== 'luca') return 'Mujer';
  if (first.endsWith('ia')) return 'Mujer';
  return 'Hombre';
}

export interface TreatmentZoneInfo {
  zoneId: AnatomicalZoneId;
  label: string;
}

function normalizeForMatch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Maps explicit affectedArea, clinical diagnosis, and optional ROM joint label to an anatomical zone
 * and clean Spanish display label for the patient body silhouette.
 */
export function detectTreatmentZone(
  diagnosis: string,
  affectedArea?: string,
  romJointLabel?: string,
): TreatmentZoneInfo {
  const combined = normalizeForMatch([affectedArea ?? '', diagnosis, romJointLabel ?? ''].join(' '));

  const isBilateral =
    /\bbilateral\b|\bamb[oa]s\b|\brodillas\b|\bhombros\b|\btobillos\b|\bcaderas\b|\bmuslos\b|\bpantorrillas\b|\bpies\b|\bmanos\b|\bbrazos\b|\bantebrazos\b/.test(
      combined,
    );
  const isLeft = /\bizquierd[oa]?\b|\bizq\b/.test(combined);
  const isRight = /\bderech[oa]?\b|\bder\b/.test(combined);

  const pickSide = (defaultSide: 'der' | 'izq' = 'der'): 'der' | 'izq' | 'bilateral' => {
    if (isBilateral) return 'bilateral';
    if (isLeft && !isRight) return 'izq';
    if (isRight && !isLeft) return 'der';
    return defaultSide;
  };

  if (/cabeza|craneo|cefalea|atm|temporomandibular|mandibul|vestibular|vertigo/.test(combined)) {
    return { zoneId: 'cabeza', label: 'Cabeza' };
  }

  if (/cervical|cuello|torticolis|latigazo/.test(combined)) {
    return { zoneId: 'cervical', label: 'Columna cervical' };
  }

  if (/lumbar|lumbalgia|lumbociatica|ciatica|espalda baja|disco l[1-5]|sacro/.test(combined)) {
    return { zoneId: 'lumbar', label: 'Columna lumbar' };
  }

  if (/dorsal|toracic|torax|escapul|espalda alta|cifosis|costilla/.test(combined)) {
    return { zoneId: 'espalda-alta', label: 'Zona torácica / Dorsal' };
  }

  if (/rodilla|lca|ligamento cruzado|menisc|rotul|patel|condromalacia/.test(combined)) {
    const side = pickSide('der');
    if (side === 'bilateral') return { zoneId: 'rodilla-bilateral', label: 'Ambas rodillas' };
    return side === 'izq'
      ? { zoneId: 'rodilla-izq', label: 'Rodilla izquierda' }
      : { zoneId: 'rodilla-der', label: 'Rodilla derecha' };
  }

  if (/muslo|isquiotibial|cuadriceps|aductor|femur|femoral|sartorio/.test(combined)) {
    const side = pickSide('der');
    if (side === 'bilateral') return { zoneId: 'muslo-bilateral', label: 'Ambos muslos' };
    return side === 'izq'
      ? { zoneId: 'muslo-izq', label: 'Muslo izquierdo' }
      : { zoneId: 'muslo-der', label: 'Muslo derecho' };
  }

  if (/pantorrilla|gemelo|soleo|gastrocnemio|tibia|periostitis|shin splint/.test(combined)) {
    const side = pickSide('der');
    if (side === 'bilateral') return { zoneId: 'pantorrilla-bilateral', label: 'Ambas pantorrillas' };
    return side === 'izq'
      ? { zoneId: 'pantorrilla-izq', label: 'Pantorrilla izquierda' }
      : { zoneId: 'pantorrilla-der', label: 'Pantorrilla derecha' };
  }

  if (/hombro|manguito|supraespinoso|subacromial|clavicula|glenohumeral|deltoides/.test(combined)) {
    const side = pickSide('der');
    if (side === 'bilateral') return { zoneId: 'hombro-bilateral', label: 'Ambos hombros' };
    return side === 'izq'
      ? { zoneId: 'hombro-izq', label: 'Hombro izquierdo' }
      : { zoneId: 'hombro-der', label: 'Hombro derecho' };
  }

  if (/antebrazo|radio|cubito|pronador|supinador/.test(combined)) {
    const side = pickSide('der');
    if (side === 'bilateral') return { zoneId: 'antebrazo-bilateral', label: 'Ambos antebrazos' };
    return side === 'izq'
      ? { zoneId: 'antebrazo-izq', label: 'Antebrazo izquierdo' }
      : { zoneId: 'antebrazo-der', label: 'Antebrazo derecho' };
  }

  if (/brazo|biceps|triceps|humero|braquial/.test(combined)) {
    const side = pickSide('der');
    if (side === 'bilateral') return { zoneId: 'brazo-bilateral', label: 'Ambos brazos' };
    return side === 'izq'
      ? { zoneId: 'brazo-izq', label: 'Brazo izquierdo' }
      : { zoneId: 'brazo-der', label: 'Brazo derecho' };
  }

  if (/tobillo|esguince|lpaa|aquil|perone|talocrural/.test(combined)) {
    const side = pickSide('der');
    if (side === 'bilateral') return { zoneId: 'tobillo-bilateral', label: 'Ambos tobillos' };
    return side === 'izq'
      ? { zoneId: 'tobillo-izq', label: 'Tobillo izquierdo' }
      : { zoneId: 'tobillo-der', label: 'Tobillo derecho' };
  }

  if (/pie\b|pies\b|plantar|fascitis|metatarso|talon|espolon|hallux/.test(combined)) {
    const side = pickSide('der');
    if (side === 'bilateral') return { zoneId: 'pie-bilateral', label: 'Ambos pies' };
    return side === 'izq'
      ? { zoneId: 'pie-izq', label: 'Pie izquierdo' }
      : { zoneId: 'pie-der', label: 'Pie derecho' };
  }

  if (/cadera|gluteo|trocanter|pubalgia|inguinal|coxofemoral|piriforme/.test(combined)) {
    const side = pickSide('der');
    if (side === 'bilateral') return { zoneId: 'cadera-bilateral', label: 'Ambas caderas' };
    return side === 'izq'
      ? { zoneId: 'cadera-izq', label: 'Cadera izquierda' }
      : { zoneId: 'cadera-der', label: 'Cadera derecha' };
  }

  if (/codo|epicondilitis|epitrocleitis|olecranon/.test(combined)) {
    const side = pickSide('der');
    return side === 'izq'
      ? { zoneId: 'codo-izq', label: 'Codo izquierdo' }
      : { zoneId: 'codo-der', label: 'Codo derecho' };
  }

  if (/mano\b|manos\b|dedo|pulgar|palma|metacarpo/.test(combined)) {
    const side = pickSide('der');
    if (side === 'bilateral') return { zoneId: 'mano-bilateral', label: 'Ambas manos' };
    return side === 'izq'
      ? { zoneId: 'mano-izq', label: 'Mano izquierda' }
      : { zoneId: 'mano-der', label: 'Mano derecha' };
  }

  if (/muneca|tunel carpiano|carpo/.test(combined)) {
    const side = pickSide('der');
    return side === 'izq'
      ? { zoneId: 'muneca-izq', label: 'Muñeca izquierda' }
      : { zoneId: 'muneca-der', label: 'Muñeca derecha' };
  }

  return { zoneId: 'lumbar', label: affectedArea?.trim() || 'Zona lumbar / Core' };
}

export interface ResolvedTreatmentZones {
  zoneIds: SelectableZoneId[];
  labels: string[];
  zoneDetails: TreatmentZoneDetail[];
}

/**
 * Resolves the active illuminated zones and structured view/structure notes for a patient's
 * 4-view body silhouette. Respects explicit `affectedZoneDetails` (including an intentionally
 * cleared `[]`), falls back to `affectedAreas`, and finally falls back to diagnosis detection.
 */
export function resolvePatientTreatmentZones(
  patient: {
    affectedZoneDetails?: TreatmentZoneDetail[];
    affectedAreas?: SelectableZoneId[];
    affectedArea?: string;
    diagnosis: string;
  },
  romJointLabel?: string,
): ResolvedTreatmentZones {
  if (Array.isArray(patient.affectedZoneDetails)) {
    const zoneDetails = sanitizeTreatmentZoneDetails(patient.affectedZoneDetails);
    const zoneIds = extractUniqueZoneIdsFromDetails(zoneDetails);
    return {
      zoneIds,
      labels: zoneIds.map(getSelectableZoneLabel),
      zoneDetails,
    };
  }
  if (Array.isArray(patient.affectedAreas)) {
    const zoneIds = sanitizeAffectedAreas(patient.affectedAreas);
    const zoneDetails: TreatmentZoneDetail[] = zoneIds.map((zoneId) => ({
      zoneId,
      aspect: getDefaultAspectForZone(zoneId),
    }));
    return {
      zoneIds,
      labels: zoneIds.map(getSelectableZoneLabel),
      zoneDetails,
    };
  }
  const detected = detectTreatmentZone(patient.diagnosis, patient.affectedArea, romJointLabel);
  const zoneIds = expandAnatomicalZoneToSelectable(detected.zoneId);
  const zoneDetails: TreatmentZoneDetail[] = zoneIds.map((zoneId) => ({
    zoneId,
    aspect: getDefaultAspectForZone(zoneId),
  }));
  return {
    zoneIds,
    labels: zoneIds.map(getSelectableZoneLabel),
    zoneDetails,
  };
}

export type WeeklyDayKind = 'kine' | 'casa' | 'gym' | 'casa-gym' | 'libre';

export interface PatientWeeklyDayPlan {
  iso: string;
  dayShort: DayShort;
  dayNum: number;
  isToday: boolean;
  isPast: boolean;
  isFuture: boolean;
  hasKineSession: boolean;
  kineAppointment: Appointment | null;
  scheduledHomeCount: number;
  scheduledGymCount: number;
  scheduledExerciseTitles: string[];
  completedLogCount: number;
  dayKind: WeeklyDayKind;
}

/**
 * Builds the Monday–Sunday weekly training schedule for a patient, explicitly separating
 * scheduled kinesiology sessions ("kine") from Home / Gym workout days ("casa", "gym", "casa-gym")
 * and rest days ("libre").
 */
export function buildPatientWeeklyPlan(
  referenceIso: string,
  appointments: Appointment[],
  exercises: PrescribedExercise[],
  logs: WorkoutLog[],
  patientId: string,
): PatientWeeklyDayPlan[] {
  const [y, m, d] = referenceIso.split('-').map(Number);
  const refUtc = new Date(Date.UTC(y, m - 1, d));
  const mondayOffset = (refUtc.getUTCDay() + 6) % 7; // 0 = Lun .. 6 = Dom
  const mondayIso = addDaysIso(referenceIso, -mondayOffset);

  const kineSessionsByDate = getBlockedSessionDatesForPatient(appointments, patientId);
  const activeExercises = exercises.filter((ex) => ex.active);

  const plan: PatientWeeklyDayPlan[] = [];

  for (let i = 0; i < 7; i += 1) {
    const iso = addDaysIso(mondayIso, i);
    const kineAppt = kineSessionsByDate.get(iso)?.[0] ?? null;
    const hasKineSession = kineAppt !== null;

    let scheduledHomeCount = 0;
    let scheduledGymCount = 0;
    const scheduledExerciseTitles: string[] = [];

    for (const ex of activeExercises) {
      if (isExerciseScheduledOnDate(ex, iso)) {
        scheduledExerciseTitles.push(ex.title);
        if (ex.location === 'Casa') {
          scheduledHomeCount += 1;
        } else if (ex.location === 'Gimnasio') {
          scheduledGymCount += 1;
        } else {
          scheduledHomeCount += 1;
          scheduledGymCount += 1;
        }
      }
    }

    const dayLogs = logs.filter((l) => l.date === iso);
    const loggedHome = dayLogs.some((l) => l.location === 'Casa');
    const loggedGym = dayLogs.some((l) => l.location === 'Gimnasio');

    let dayKind: WeeklyDayKind = 'libre';
    if (hasKineSession) {
      dayKind = 'kine';
    } else {
      const hasHome = scheduledHomeCount > 0 || loggedHome;
      const hasGym = scheduledGymCount > 0 || loggedGym;
      if (hasHome && hasGym) {
        dayKind = 'casa-gym';
      } else if (hasGym) {
        dayKind = 'gym';
      } else if (hasHome) {
        dayKind = 'casa';
      }
    }

    plan.push({
      iso,
      dayShort: getDayShortFromIso(iso),
      dayNum: Number(iso.split('-')[2]),
      isToday: iso === referenceIso,
      isPast: iso < referenceIso,
      isFuture: iso > referenceIso,
      hasKineSession,
      kineAppointment: kineAppt,
      scheduledHomeCount,
      scheduledGymCount,
      scheduledExerciseTitles,
      completedLogCount: dayLogs.length,
      dayKind,
    });
  }

  return plan;
}

export interface SyncedPatientDiagnoses {
  medicalDiagnosis: string;
  kinesicDiagnosisAndPrognosis: string;
}

/**
 * Resolves the synchronized medical diagnosis and kinesic diagnosis / prognosis
 * for pre-filling new evaluations or displaying on the patient silhouette card.
 * Prefers the master Patient fields and gracefully falls back to the latest
 * clinical evaluation for older records created before medicalDiagnosis existed.
 */
export function resolveSyncedPatientDiagnoses(
  patient: Pick<Patient, 'medicalDiagnosis' | 'diagnosis'>,
  evaluations: ClinicalEvaluation[] = [],
): SyncedPatientDiagnoses {
  const sortedEvals = [...evaluations].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
  );
  const latestEvalMedicalDiag = sortedEvals
    .map((ev) => ev.anamnesis?.medicalDiagnosis?.trim() ?? '')
    .find((val) => val.length > 0);

  const medicalDiagnosis = (patient.medicalDiagnosis ?? '').trim() || latestEvalMedicalDiag || '';
  const kinesicDiagnosisAndPrognosis = (patient.diagnosis ?? '').trim();

  return {
    medicalDiagnosis,
    kinesicDiagnosisAndPrognosis,
  };
}

/**
 * Builds the master Patient sync patch whenever a clinical evaluation is saved,
 * ensuring medicalDiagnosis (Section 1 Anamnesis) and diagnosis / prognosis
 * (Section 4 clinicalSummary) remain synchronized across dossier, evaluations,
 * and the patient app silhouette card.
 */
export function buildPatientDiagnosisSyncPatch(evaluation: {
  anamnesis?: EvaluationAnamnesis;
  clinicalSummary?: string;
}): Partial<Pick<Patient, 'medicalDiagnosis' | 'diagnosis'>> {
  const patch: Partial<Pick<Patient, 'medicalDiagnosis' | 'diagnosis'>> = {};

  const medDiag = evaluation.anamnesis?.medicalDiagnosis?.trim();
  if (medDiag && medDiag.length > 0) {
    patch.medicalDiagnosis = medDiag.slice(0, BLUEPRINT_LIMITS.medicalDiagnosisMax);
  }

  const kinesicSummary = evaluation.clinicalSummary?.trim();
  if (kinesicSummary && kinesicSummary.length >= BLUEPRINT_LIMITS.diagnosisMin) {
    patch.diagnosis = kinesicSummary.slice(0, BLUEPRINT_LIMITS.diagnosisMax);
  }

  return patch;
}

export const KINESIOLOGIST_EMAILS = ['francojulianrl@gmail.com'] as const;

export function normalizeEmailAddress(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

export function isKinesiologistEmail(email: string | null | undefined): boolean {
  const normalized = normalizeEmailAddress(email);
  if (!normalized) return false;
  return (KINESIOLOGIST_EMAILS as readonly string[]).includes(normalized);
}

/**
 * Automatically detects the user's application role from their authenticated Google email:
 * the kinesiologist account enters the Kinesiologist portal; any other email enters the Patient App.
 */
export function resolveRoleForAuthenticatedEmail(email: string | null | undefined): AppRole {
  return isKinesiologistEmail(email) ? 'kinesiologist' : 'patient';
}

/**
 * Determines whether the active session is allowed to toggle between Kinesiologist and Patient views.
 * Only true for the authenticated kinesiologist account (patients stay in the Patient App).
 */
export function canUserSwitchRole(mode: DataMode, email: string | null | undefined): boolean {
  if (mode !== 'cloud') return false;
  return isKinesiologistEmail(email);
}

// =============================================================================
// Daily Wellness (Hooper / McLean 5-25), Borg CR-10 RPE (1-10) & Hydration
// =============================================================================

export interface WellnessDimensionMeta {
  key: keyof WellnessScores;
  label: string;
  shortLabel: string;
  lowLabel: string;
  highLabel: string;
  levels: readonly [string, string, string, string, string];
}

export const WELLNESS_DIMENSIONS: readonly WellnessDimensionMeta[] = [
  {
    key: 'sleep',
    label: 'Calidad del sueño',
    shortLabel: 'Sueño',
    lowLabel: 'Muy mal',
    highLabel: 'Reparador',
    levels: ['Insomnio', 'Malo', 'Regular', 'Bueno', 'Reparador'],
  },
  {
    key: 'fatigue',
    label: 'Nivel de energía',
    shortLabel: 'Energía',
    lowLabel: 'Agotado',
    highLabel: 'Con energía',
    levels: ['Agotado', 'Cansado', 'Normal', 'Activo', 'Full energía'],
  },
  {
    key: 'soreness',
    label: 'Estado muscular',
    shortLabel: 'Músculos',
    lowLabel: 'Muy adolorido',
    highLabel: 'Sin molestias',
    levels: ['Muy tenso', 'Adolorido', 'Leve carga', 'Bien', 'Suelto'],
  },
  {
    key: 'stress',
    label: 'Nivel de calma',
    shortLabel: 'Estrés',
    lowLabel: 'Muy estresado',
    highLabel: 'Relajado',
    levels: ['Muy alto', 'Estresado', 'Moderado', 'Tranquilo', 'Relajado'],
  },
  {
    key: 'mood',
    label: 'Estado de ánimo',
    shortLabel: 'Ánimo',
    lowLabel: 'Bajo',
    highLabel: 'Excelente',
    levels: ['Muy bajo', 'Decaído', 'Neutro', 'Positivo', 'Excelente'],
  },
] as const;

export interface RpeLevelMeta {
  value: number;
  label: string;
  shortLabel: string;
  zone: string;
  tone: 'teal' | 'sky' | 'amber' | 'rose';
}

export const RPE_SCALE_OPTIONS: readonly RpeLevelMeta[] = [
  { value: 1, label: 'Reposo activo', shortLabel: 'Muy suave', zone: 'Recuperación', tone: 'sky' },
  { value: 2, label: 'Muy suave', shortLabel: 'Muy suave', zone: 'Recuperación', tone: 'sky' },
  { value: 3, label: 'Suave', shortLabel: 'Suave', zone: 'Ligero', tone: 'teal' },
  { value: 4, label: 'Algo moderado', shortLabel: 'Suave+', zone: 'Ligero', tone: 'teal' },
  { value: 5, label: 'Moderado', shortLabel: 'Moderado', zone: 'Moderado', tone: 'teal' },
  { value: 6, label: 'Moderado alto', shortLabel: 'Moderado+', zone: 'Moderado', tone: 'amber' },
  { value: 7, label: 'Exigente', shortLabel: 'Intenso', zone: 'Exigente', tone: 'amber' },
  { value: 8, label: 'Muy exigente', shortLabel: 'Muy intenso', zone: 'Exigente', tone: 'amber' },
  { value: 9, label: 'Casi máximo', shortLabel: 'Casi máx.', zone: 'Máximo', tone: 'rose' },
  { value: 10, label: 'Esfuerzo máximo', shortLabel: 'Máximo', zone: 'Máximo', tone: 'rose' },
] as const;

export const DEFAULT_WATER_GOAL_ML = 2500;

/**
 * Estimates daily hydration goal in ml (~35 ml/kg rounded to nearest 250 ml, clamped 1750..4000).
 * Falls back to 2500 ml when weight is not recorded.
 */
export function calculateWaterGoalMl(weightKg?: number): number {
  if (typeof weightKg !== 'number' || !Number.isFinite(weightKg) || weightKg < 30 || weightKg > 250) {
    return DEFAULT_WATER_GOAL_ML;
  }
  const raw = weightKg * 35;
  const rounded = Math.round(raw / 250) * 250;
  return Math.max(1750, Math.min(4000, rounded));
}

export function calculateWellnessTotal(scores: WellnessScores): number {
  return scores.sleep + scores.fatigue + scores.soreness + scores.stress + scores.mood;
}

export function describeWellnessStatus(total: number): {
  label: 'Óptimo' | 'Moderado' | 'Fatiga';
  detail: string;
  tone: 'emerald' | 'amber' | 'rose';
} {
  if (total >= 20) {
    return {
      label: 'Óptimo',
      detail: 'Buena recuperación y predisposición para entrenar.',
      tone: 'emerald',
    };
  }
  if (total >= 15) {
    return {
      label: 'Moderado',
      detail: 'Recuperación intermedia; regula intensidad según sensaciones.',
      tone: 'amber',
    };
  }
  return {
    label: 'Fatiga',
    detail: 'Señal de cansancio o carga alta; prioriza técnica y descanso.',
    tone: 'rose',
  };
}

export function describeRpeLevel(rpe: number): RpeLevelMeta {
  const clamped = Math.max(1, Math.min(10, Math.round(rpe)));
  return RPE_SCALE_OPTIONS[clamped - 1];
}

export function describeHydrationStatus(
  waterMl: number,
  goalMl: number,
): {
  percent: number;
  label: 'Óptima' | 'En progreso' | 'Baja';
  tone: 'emerald' | 'sky' | 'amber';
} {
  const safeGoal = Math.max(1000, goalMl || DEFAULT_WATER_GOAL_ML);
  const safeWater = Math.max(0, waterMl || 0);
  const percent = Math.min(100, Math.round((safeWater / safeGoal) * 100));
  if (percent >= 85) {
    return { percent, label: 'Óptima', tone: 'emerald' };
  }
  if (percent >= 45) {
    return { percent, label: 'En progreso', tone: 'sky' };
  }
  return { percent, label: 'Baja', tone: 'amber' };
}

export function formatLitersEs(ml: number): string {
  const liters = Math.max(0, ml) / 1000;
  if (Number.isInteger(liters)) return `${liters} L`;
  return `${Number(liters.toFixed(2)).toString().replace('.', ',')} L`;
}

export function validateDailyCheckInInput(input: {
  date: string;
  wellness?: WellnessScores;
  rpe?: number;
  waterMl: number;
  waterGoalMl: number;
}): string | null {
  if (!BLUEPRINT_LIMITS.datePattern.test(input.date)) {
    return 'La fecha del registro diario debe tener formato AAAA-MM-DD.';
  }
  if (input.wellness) {
    const keys: Array<keyof WellnessScores> = ['sleep', 'fatigue', 'soreness', 'stress', 'mood'];
    for (const k of keys) {
      const v = input.wellness[k];
      if (!Number.isFinite(v) || v < 1 || v > 5 || !Number.isInteger(v)) {
        return 'Cada ítem del Test Wellness debe estar entre 1 y 5.';
      }
    }
  }
  if (
    input.rpe !== undefined &&
    (!Number.isFinite(input.rpe) || input.rpe < 1 || input.rpe > 10 || !Number.isInteger(input.rpe))
  ) {
    return 'La percepción de esfuerzo (RPE) debe estar entre 1 y 10.';
  }
  if (!Number.isFinite(input.waterMl) || input.waterMl < 0 || input.waterMl > 10000) {
    return 'La ingesta de agua debe estar entre 0 y 10.000 ml.';
  }
  if (!Number.isFinite(input.waterGoalMl) || input.waterGoalMl < 1000 || input.waterGoalMl > 6000) {
    return 'La meta diaria de hidratación debe estar entre 1.000 y 6.000 ml.';
  }
  return null;
}

export function getCheckInForDate(
  checkIns: DailyCheckIn[],
  dateIso: string,
): DailyCheckIn | null {
  return checkIns.find((c) => c.date === dateIso) ?? null;
}

export function getLatestDailyCheckIn(checkIns: DailyCheckIn[]): DailyCheckIn | null {
  if (checkIns.length === 0) return null;
  return [...checkIns].sort((a, b) => b.date.localeCompare(a.date))[0];
}

export interface InternalLoadZoneMeta {
  label: 'Carga baja' | 'Carga óptima' | 'Carga exigente' | 'Carga muy alta';
  detail: string;
  tone: 'sky' | 'teal' | 'amber' | 'rose';
}

/**
 * Calculates Foster's Session-RPE internal load (UA = RPE × workDurationMinutes).
 */
export function calculateInternalLoadAu(
  rpe?: number | null,
  workDurationMinutes?: number | null,
): number | null {
  if (
    typeof rpe !== 'number' ||
    !Number.isFinite(rpe) ||
    rpe < 1 ||
    rpe > 10 ||
    typeof workDurationMinutes !== 'number' ||
    !Number.isFinite(workDurationMinutes) ||
    workDurationMinutes < 5 ||
    workDurationMinutes > 240
  ) {
    return null;
  }
  return Math.round(rpe * workDurationMinutes);
}

export function describeInternalLoadZone(loadAu: number): InternalLoadZoneMeta {
  if (loadAu < 200) {
    return {
      label: 'Carga baja',
      detail: 'Sesión regenerativa o de baja exigencia.',
      tone: 'sky',
    };
  }
  if (loadAu <= 400) {
    return {
      label: 'Carga óptima',
      detail: 'Estímulo terapéutico adecuado y bien tolerado.',
      tone: 'teal',
    };
  }
  if (loadAu <= 600) {
    return {
      label: 'Carga exigente',
      detail: 'Alta demanda física; priorizar recuperación.',
      tone: 'amber',
    };
  }
  return {
    label: 'Carga muy alta',
    detail: 'Sobrecarga elevada; vigilar fatiga y dolor.',
    tone: 'rose',
  };
}

/**
 * Returns total recorded session work duration (minutes) on a specific date, or null if none.
 */
export function getSessionDurationForDate(
  evolutions: ClinicalEvolution[],
  dateIso: string,
): number | null {
  let total = 0;
  let found = false;
  for (const evo of evolutions) {
    if (
      evo.date === dateIso &&
      typeof evo.workDurationMinutes === 'number' &&
      Number.isFinite(evo.workDurationMinutes) &&
      evo.workDurationMinutes >= 5
    ) {
      total += evo.workDurationMinutes;
      found = true;
    }
  }
  return found ? Math.min(240, Math.round(total)) : null;
}

/**
 * Resolves the effective RPE for a specific date (DailyCheckIn RPE first, then avg WorkoutLog RPE).
 */
export function getEffectiveRpeForDate(
  checkIns: DailyCheckIn[],
  workoutLogs: WorkoutLog[],
  dateIso: string,
): number | null {
  const chk = checkIns.find((c) => c.date === dateIso);
  if (typeof chk?.rpe === 'number' && Number.isFinite(chk.rpe)) {
    return chk.rpe;
  }
  const dayLogs = workoutLogs.filter((l) => l.date === dateIso);
  if (dayLogs.length === 0) return null;
  return Number((dayLogs.reduce((acc, l) => acc + l.rpe, 0) / dayLogs.length).toFixed(1));
}

export interface SessionInternalLoadSummary {
  date: string;
  rpe: number;
  workDurationMinutes: number;
  loadAu: number;
  zone: InternalLoadZoneMeta;
  sessionNumber?: number;
  isToday: boolean;
}

/**
 * Finds the most recent session date where both RPE and kinesiologist workDurationMinutes exist,
 * returning the calculated internal load in UA.
 */
export function resolveLatestSessionInternalLoad(
  checkIns: DailyCheckIn[],
  evolutions: ClinicalEvolution[],
  workoutLogs: WorkoutLog[],
  todayIso: string,
): SessionInternalLoadSummary | null {
  const datedEvos = evolutions
    .filter(
      (e) =>
        typeof e.workDurationMinutes === 'number' &&
        Number.isFinite(e.workDurationMinutes) &&
        e.workDurationMinutes >= 5,
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.sessionNumber - a.sessionNumber);

  const seenDates = new Set<string>();
  for (const evo of datedEvos) {
    if (seenDates.has(evo.date)) continue;
    seenDates.add(evo.date);
    const duration = getSessionDurationForDate(evolutions, evo.date);
    const rpe = getEffectiveRpeForDate(checkIns, workoutLogs, evo.date);
    const loadAu = calculateInternalLoadAu(rpe, duration);
    if (loadAu !== null && rpe !== null && duration !== null) {
      return {
        date: evo.date,
        rpe,
        workDurationMinutes: duration,
        loadAu,
        zone: describeInternalLoadZone(loadAu),
        sessionNumber: evo.sessionNumber,
        isToday: evo.date === todayIso,
      };
    }
  }
  return null;
}

export interface DailyReadinessTrendPoint {
  date: string;
  label: string;
  wellnessTotal: number | null;
  rpe: number | null;
  workDurationMinutes: number | null;
  internalLoadAu: number | null;
  waterLiters: number;
  waterMl: number;
  waterGoalLiters: number;
}

/**
 * Builds a chronological readiness series merging DailyCheckIn records (Wellness, RPE, Hydration),
 * WorkoutLog RPE fallback, and ClinicalEvolution workDurationMinutes to auto-compute internal load (UA).
 */
export function buildDailyReadinessTrend(
  checkIns: DailyCheckIn[],
  workoutLogs: WorkoutLog[],
  fallbackGoalMl: number = DEFAULT_WATER_GOAL_ML,
  maxPoints: number = 14,
  evolutions: ClinicalEvolution[] = [],
): DailyReadinessTrendPoint[] {
  const byDate = new Map<
    string,
    {
      wellnessTotal: number | null;
      rpe: number | null;
      waterMl: number;
      waterGoalMl: number;
      logRpes: number[];
      workDurationMinutes: number | null;
    }
  >();

  for (const chk of checkIns) {
    const computedWellness =
      typeof chk.wellnessTotal === 'number'
        ? chk.wellnessTotal
        : chk.wellness
          ? calculateWellnessTotal(chk.wellness)
          : null;
    byDate.set(chk.date, {
      wellnessTotal: computedWellness,
      rpe: typeof chk.rpe === 'number' ? chk.rpe : null,
      waterMl: Math.max(0, chk.waterMl ?? 0),
      waterGoalMl: chk.waterGoalMl || fallbackGoalMl,
      logRpes: [],
      workDurationMinutes: null,
    });
  }

  for (const log of workoutLogs) {
    const existing = byDate.get(log.date);
    if (existing) {
      existing.logRpes.push(log.rpe);
    } else {
      byDate.set(log.date, {
        wellnessTotal: null,
        rpe: null,
        waterMl: 0,
        waterGoalMl: fallbackGoalMl,
        logRpes: [log.rpe],
        workDurationMinutes: null,
      });
    }
  }

  for (const evo of evolutions) {
    if (
      typeof evo.workDurationMinutes !== 'number' ||
      !Number.isFinite(evo.workDurationMinutes) ||
      evo.workDurationMinutes < 5
    ) {
      continue;
    }
    const existing = byDate.get(evo.date);
    if (existing) {
      existing.workDurationMinutes = Math.min(
        240,
        Math.round((existing.workDurationMinutes ?? 0) + evo.workDurationMinutes),
      );
    }
  }

  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-maxPoints)
    .map(([date, item]) => {
      const avgLogRpe =
        item.logRpes.length > 0
          ? Number(
              (item.logRpes.reduce((sum, v) => sum + v, 0) / item.logRpes.length).toFixed(1),
            )
          : null;
      const effectiveRpe = item.rpe ?? avgLogRpe;
      const internalLoadAu = calculateInternalLoadAu(effectiveRpe, item.workDurationMinutes);
      return {
        date,
        label: formatShortDateEs(date),
        wellnessTotal: item.wellnessTotal,
        rpe: effectiveRpe,
        workDurationMinutes: item.workDurationMinutes,
        internalLoadAu,
        waterMl: item.waterMl,
        waterLiters: Number((item.waterMl / 1000).toFixed(2)),
        waterGoalLiters: Number((item.waterGoalMl / 1000).toFixed(2)),
      };
    });
}

// --- Jump & Neuromuscular Power Assessment (CMJ, Abalakov, SL-CMJ, RJ-3) ---

export interface AbalakovContributionSummary {
  percent: number;
  label: string;
  tone: 'emerald' | 'amber' | 'sky';
}

export function calculateAbalakovContribution(
  cmjStandardCm?: number | null,
  abalakovCm?: number | null,
): AbalakovContributionSummary | null {
  if (
    typeof cmjStandardCm !== 'number' ||
    typeof abalakovCm !== 'number' ||
    !Number.isFinite(cmjStandardCm) ||
    !Number.isFinite(abalakovCm) ||
    cmjStandardCm <= 0
  ) {
    return null;
  }
  const percent = Number((((abalakovCm - cmjStandardCm) / cmjStandardCm) * 100).toFixed(1));
  if (percent >= 10) {
    return { percent, label: 'Aporte óptimo de brazos (≥10%)', tone: 'emerald' };
  }
  if (percent >= 5) {
    return { percent, label: 'Aporte moderado de brazos', tone: 'sky' };
  }
  return { percent, label: 'Coordinación tren sup./inf. a trabajar', tone: 'amber' };
}

export interface UnilateralJumpSymmetrySummary {
  asymmetryPct: number;
  lsiPct: number;
  strongerSide: 'Derecha' | 'Izquierda' | 'Simétrico';
  tone: 'emerald' | 'amber' | 'rose';
  label: string;
}

export function calculateUnilateralJumpSymmetry(
  leftCm?: number | null,
  rightCm?: number | null,
): UnilateralJumpSymmetrySummary | null {
  if (
    typeof leftCm !== 'number' ||
    typeof rightCm !== 'number' ||
    !Number.isFinite(leftCm) ||
    !Number.isFinite(rightCm) ||
    leftCm <= 0 ||
    rightCm <= 0
  ) {
    return null;
  }
  const maxVal = Math.max(leftCm, rightCm);
  const minVal = Math.min(leftCm, rightCm);
  const asymmetryPct = Number((((maxVal - minVal) / maxVal) * 100).toFixed(1));
  const lsiPct = Number(((minVal / maxVal) * 100).toFixed(1));
  const strongerSide: 'Derecha' | 'Izquierda' | 'Simétrico' =
    Math.abs(rightCm - leftCm) < 0.2 ? 'Simétrico' : rightCm > leftCm ? 'Derecha' : 'Izquierda';

  if (asymmetryPct <= 10) {
    return {
      asymmetryPct,
      lsiPct,
      strongerSide,
      tone: 'emerald',
      label: 'Simetría óptima (≤10%)',
    };
  }
  if (asymmetryPct <= 15) {
    return {
      asymmetryPct,
      lsiPct,
      strongerSide,
      tone: 'amber',
      label: 'Asimetría leve (10–15%)',
    };
  }
  return {
    asymmetryPct,
    lsiPct,
    strongerSide,
    tone: 'rose',
    label: 'Asimetría relevante (>15%)',
  };
}

export interface RepeatedJumps3Summary {
  jumps: Array<{ index: 1 | 2 | 3; cm?: number; flightMs?: number }>;
  avgCm: number | null;
  bestCm: number | null;
  avgFlightMs: number | null;
  fatiguePct: number | null;
  rsi: number | null;
}

export function calculateRj3Summary(
  rjJump1Cm?: number | null,
  rjJump2Cm?: number | null,
  rjJump3Cm?: number | null,
  rjAvgContactTimeMs?: number | null,
  rjJump1FlightMs?: number | null,
  rjJump2FlightMs?: number | null,
  rjJump3FlightMs?: number | null,
): RepeatedJumps3Summary | null {
  const rawEntries: Array<{
    index: 1 | 2 | 3;
    cm?: number;
    flightMs?: number;
  }> = [
    {
      index: 1,
      cm: typeof rjJump1Cm === 'number' && Number.isFinite(rjJump1Cm) && rjJump1Cm > 0 ? rjJump1Cm : undefined,
      flightMs:
        typeof rjJump1FlightMs === 'number' && Number.isFinite(rjJump1FlightMs) && rjJump1FlightMs > 0
          ? Math.round(rjJump1FlightMs)
          : undefined,
    },
    {
      index: 2,
      cm: typeof rjJump2Cm === 'number' && Number.isFinite(rjJump2Cm) && rjJump2Cm > 0 ? rjJump2Cm : undefined,
      flightMs:
        typeof rjJump2FlightMs === 'number' && Number.isFinite(rjJump2FlightMs) && rjJump2FlightMs > 0
          ? Math.round(rjJump2FlightMs)
          : undefined,
    },
    {
      index: 3,
      cm: typeof rjJump3Cm === 'number' && Number.isFinite(rjJump3Cm) && rjJump3Cm > 0 ? rjJump3Cm : undefined,
      flightMs:
        typeof rjJump3FlightMs === 'number' && Number.isFinite(rjJump3FlightMs) && rjJump3FlightMs > 0
          ? Math.round(rjJump3FlightMs)
          : undefined,
    },
  ];

  const jumps = rawEntries.filter((j) => j.cm !== undefined || j.flightMs !== undefined);
  if (jumps.length === 0) return null;

  const heightValues = jumps.map((j) => j.cm).filter((v): v is number => typeof v === 'number');
  const flightValues = jumps.map((j) => j.flightMs).filter((v): v is number => typeof v === 'number');

  const avgCm =
    heightValues.length > 0
      ? Number((heightValues.reduce((acc, v) => acc + v, 0) / heightValues.length).toFixed(1))
      : null;
  const bestCm = heightValues.length > 0 ? Math.max(...heightValues) : null;
  const avgFlightMs =
    flightValues.length > 0
      ? Math.round(flightValues.reduce((acc, v) => acc + v, 0) / flightValues.length)
      : null;

  const fatiguePct =
    typeof rjJump1Cm === 'number' &&
    typeof rjJump3Cm === 'number' &&
    rjJump1Cm > 0
      ? Number((((rjJump1Cm - rjJump3Cm) / rjJump1Cm) * 100).toFixed(1))
      : typeof rjJump1FlightMs === 'number' &&
          typeof rjJump3FlightMs === 'number' &&
          rjJump1FlightMs > 0
        ? Number((((rjJump1FlightMs - rjJump3FlightMs) / rjJump1FlightMs) * 100).toFixed(1))
        : null;

  const rsi =
    avgCm !== null &&
    typeof rjAvgContactTimeMs === 'number' &&
    Number.isFinite(rjAvgContactTimeMs) &&
    rjAvgContactTimeMs >= 80
      ? Number(((avgCm / 100) / (rjAvgContactTimeMs / 1000)).toFixed(2))
      : null;

  return { jumps, avgCm, bestCm, avgFlightMs, fatiguePct, rsi };
}

export interface JumpProtocolDefinition {
  id: JumpProtocolId;
  stance: JumpProtocolStance;
  modality: JumpProtocolModality;
  arms: JumpProtocolArms;
  isRepeated3: boolean;
  isDrop: boolean;
  title: string;
  shortTitle: string;
  armsLabel: string;
  modalityLabel: string;
  description: string;
  accent: 'teal' | 'sky' | 'amber' | 'violet' | 'indigo' | 'emerald';
}

export const JUMP_PROTOCOL_CATALOG: readonly JumpProtocolDefinition[] = [
  // --- BIPODAL (2 piernas) ---
  {
    id: 'sj_hip',
    stance: 'bipodal',
    modality: 'single',
    arms: 'hips',
    isRepeated3: false,
    isDrop: false,
    title: 'Squat Jump (SJ · manos en la cadera)',
    shortTitle: 'Squat Jump (SJ)',
    armsLabel: 'Manos en cadera',
    modalityLabel: '1 salto',
    description: 'Salto concéntrico puro desde semisentadilla estática sin contramovimiento; base para calcular el Índice de Elasticidad (IE).',
    accent: 'emerald',
  },
  {
    id: 'cmj_hip',
    stance: 'bipodal',
    modality: 'single',
    arms: 'hips',
    isRepeated3: false,
    isDrop: false,
    title: 'CMJ estándar (manos en la cadera)',
    shortTitle: 'CMJ · Cadera',
    armsLabel: 'Manos en cadera',
    modalityLabel: '1 salto',
    description: 'Modelo de referencia: aísla la fuerza explosiva de las piernas sin impulso de brazos.',
    accent: 'teal',
  },
  {
    id: 'cmj_free',
    stance: 'bipodal',
    modality: 'single',
    arms: 'free',
    isRepeated3: false,
    isDrop: false,
    title: 'CMJ brazos libres · Abalakov (ABK)',
    shortTitle: 'Abalakov · Libres',
    armsLabel: 'Brazos libres',
    modalityLabel: '1 salto',
    description: 'Balanceo libre de brazos; evalúa coordinación tren superior/inferior (>10% esperado).',
    accent: 'sky',
  },
  {
    id: 'rj3_hip',
    stance: 'bipodal',
    modality: 'repeated3',
    arms: 'hips',
    isRepeated3: true,
    isDrop: false,
    title: '3 Saltos repetidos · manos en la cadera',
    shortTitle: '3 Saltos · Cadera',
    armsLabel: 'Manos en cadera',
    modalityLabel: '3 saltos',
    description: 'Serie continua de 3 saltos con manos en la cintura para medir resistencia a la potencia y rigidez.',
    accent: 'violet',
  },
  {
    id: 'rj3_free',
    stance: 'bipodal',
    modality: 'repeated3',
    arms: 'free',
    isRepeated3: true,
    isDrop: false,
    title: '3 Saltos repetidos · brazos libres',
    shortTitle: '3 Saltos · Libres',
    armsLabel: 'Brazos libres',
    modalityLabel: '3 saltos',
    description: 'Serie continua de 3 saltos con impulso de brazos para evaluar potencia repetida y coordinación.',
    accent: 'indigo',
  },
  {
    id: 'dj_hip',
    stance: 'bipodal',
    modality: 'drop1',
    arms: 'hips',
    isRepeated3: false,
    isDrop: true,
    title: 'Salto bajando de altura · manos en la cadera (DJ)',
    shortTitle: 'Drop Jump · Cadera',
    armsLabel: 'Manos en cadera',
    modalityLabel: 'Caída + 1 salto',
    description: 'Salto reactivo inmediato tras bajar de una altura con manos fijas en la cintura (ciclo estiramiento-acortamiento).',
    accent: 'amber',
  },
  {
    id: 'dj_free',
    stance: 'bipodal',
    modality: 'drop1',
    arms: 'free',
    isRepeated3: false,
    isDrop: true,
    title: 'Salto bajando de altura · brazos libres (DJ)',
    shortTitle: 'Drop Jump · Libres',
    armsLabel: 'Brazos libres',
    modalityLabel: 'Caída + 1 salto',
    description: 'Salto reactivo inmediato tras bajar de una altura utilizando el impulso natural de los brazos.',
    accent: 'emerald',
  },
  {
    id: 'dj3_hip',
    stance: 'bipodal',
    modality: 'drop3',
    arms: 'hips',
    isRepeated3: true,
    isDrop: true,
    title: '3 Saltos bajando de altura · manos en la cadera',
    shortTitle: 'Drop 3 Saltos · Cadera',
    armsLabel: 'Manos en cadera',
    modalityLabel: 'Caída + 3 saltos',
    description: 'Caída desde altura seguida de 3 saltos continuos con manos en cintura para evaluar reactividad sostenida.',
    accent: 'amber',
  },
  {
    id: 'dj3_free',
    stance: 'bipodal',
    modality: 'drop3',
    arms: 'free',
    isRepeated3: true,
    isDrop: true,
    title: '3 Saltos bajando de altura · brazos libres',
    shortTitle: 'Drop 3 Saltos · Libres',
    armsLabel: 'Brazos libres',
    modalityLabel: 'Caída + 3 saltos',
    description: 'Caída desde altura seguida de 3 saltos continuos con brazos libres para medir potencia reactiva global.',
    accent: 'emerald',
  },

  // --- UNIPODAL (Izquierda / Derecha) ---
  {
    id: 'sl_cmj_hip',
    stance: 'unipodal',
    modality: 'single',
    arms: 'hips',
    isRepeated3: false,
    isDrop: false,
    title: 'CMJ Unipodal · manos en la cintura',
    shortTitle: 'SL-CMJ · Cintura',
    armsLabel: 'Manos en cintura',
    modalityLabel: '1 salto / pie',
    description: 'Despegue y aterrizaje a una pierna con manos en cintura para aislar asimetrías de fuerza.',
    accent: 'teal',
  },
  {
    id: 'sl_cmj_free',
    stance: 'unipodal',
    modality: 'single',
    arms: 'free',
    isRepeated3: false,
    isDrop: false,
    title: 'CMJ Unipodal · brazos libres',
    shortTitle: 'SL-CMJ · Libres',
    armsLabel: 'Brazos libres',
    modalityLabel: '1 salto / pie',
    description: 'Salto a una pierna con balanceo libre de brazos para evaluar rendimiento funcional por extremidad.',
    accent: 'sky',
  },
  {
    id: 'sl_rj3_hip',
    stance: 'unipodal',
    modality: 'repeated3',
    arms: 'hips',
    isRepeated3: true,
    isDrop: false,
    title: '3 Saltos Unipodales · manos en la cintura',
    shortTitle: 'SL 3 Saltos · Cintura',
    armsLabel: 'Manos en cintura',
    modalityLabel: '3 saltos / pie',
    description: '3 saltos continuos con cada pie y manos en cintura para medir rigidez y fatiga unilateral.',
    accent: 'violet',
  },
  {
    id: 'sl_rj3_free',
    stance: 'unipodal',
    modality: 'repeated3',
    arms: 'free',
    isRepeated3: true,
    isDrop: false,
    title: '3 Saltos Unipodales · brazos libres',
    shortTitle: 'SL 3 Saltos · Libres',
    armsLabel: 'Brazos libres',
    modalityLabel: '3 saltos / pie',
    description: '3 saltos continuos con cada pie y brazos libres para valorar estabilidad y potencia repetida unilateral.',
    accent: 'indigo',
  },
  {
    id: 'sl_dj_hip',
    stance: 'unipodal',
    modality: 'drop1',
    arms: 'hips',
    isRepeated3: false,
    isDrop: true,
    title: 'Unipodal bajando de altura · manos en la cintura',
    shortTitle: 'SL Drop · Cintura',
    armsLabel: 'Manos en cintura',
    modalityLabel: 'Caída + 1 salto / pie',
    description: 'Drop Jump a una pierna con manos en cintura para evaluar absorción y rebote por extremidad.',
    accent: 'amber',
  },
  {
    id: 'sl_dj_free',
    stance: 'unipodal',
    modality: 'drop1',
    arms: 'free',
    isRepeated3: false,
    isDrop: true,
    title: 'Unipodal bajando de altura · brazos libres',
    shortTitle: 'SL Drop · Libres',
    armsLabel: 'Brazos libres',
    modalityLabel: 'Caída + 1 salto / pie',
    description: 'Drop Jump a una pierna con brazos libres para medir control dinámico y potencia reactiva unilateral.',
    accent: 'emerald',
  },
  {
    id: 'sl_dj3_hip',
    stance: 'unipodal',
    modality: 'drop3',
    arms: 'hips',
    isRepeated3: true,
    isDrop: true,
    title: '3 Saltos Unipodales bajando de altura · cintura',
    shortTitle: 'SL Drop 3 · Cintura',
    armsLabel: 'Manos en cintura',
    modalityLabel: 'Caída + 3 saltos / pie',
    description: 'Caída desde altura + 3 saltos continuos con cada pie y manos en cintura.',
    accent: 'amber',
  },
  {
    id: 'sl_dj3_free',
    stance: 'unipodal',
    modality: 'drop3',
    arms: 'free',
    isRepeated3: true,
    isDrop: true,
    title: '3 Saltos Unipodales bajando de altura · brazos libres',
    shortTitle: 'SL Drop 3 · Libres',
    armsLabel: 'Brazos libres',
    modalityLabel: 'Caída + 3 saltos / pie',
    description: 'Caída desde altura + 3 saltos continuos con cada pie y brazos libres.',
    accent: 'emerald',
  },
];

export const VALID_JUMP_PROTOCOL_IDS: readonly JumpProtocolId[] = JUMP_PROTOCOL_CATALOG.map((p) => p.id);

export function getJumpProtocolDefinition(id: JumpProtocolId): JumpProtocolDefinition {
  return JUMP_PROTOCOL_CATALOG.find((p) => p.id === id) ?? JUMP_PROTOCOL_CATALOG[0];
}

export function hasJumpSeriesValues(series?: JumpSeriesData): boolean {
  if (!series) return false;
  return (
    typeof series.jump1Cm === 'number' ||
    typeof series.jump1FlightMs === 'number' ||
    typeof series.jump2Cm === 'number' ||
    typeof series.jump2FlightMs === 'number' ||
    typeof series.jump3Cm === 'number' ||
    typeof series.jump3FlightMs === 'number'
  );
}

export function hasJumpProtocolValues(data?: JumpProtocolData): boolean {
  if (!data) return false;
  return (
    hasJumpSeriesValues(data.bipodal) ||
    hasJumpSeriesValues(data.left) ||
    hasJumpSeriesValues(data.right) ||
    Boolean(data.videoId?.trim()) ||
    Boolean(data.videoUrl?.trim())
  );
}

export interface JumpSeriesSummary {
  jumps: Array<{ index: 1 | 2 | 3; cm?: number; flightMs?: number }>;
  primaryCm: number | null;
  primaryFlightMs: number | null;
  avgCm: number | null;
  bestCm: number | null;
  avgFlightMs: number | null;
  fatiguePct: number | null;
  contactTimeMs: number | null;
  rsi: number | null;
}

export function summarizeJumpSeries(
  series?: JumpSeriesData,
  isRepeated3 = false,
): JumpSeriesSummary | null {
  if (!series) return null;
  const rj = calculateRj3Summary(
    series.jump1Cm,
    isRepeated3 ? series.jump2Cm : undefined,
    isRepeated3 ? series.jump3Cm : undefined,
    series.contactTimeMs,
    series.jump1FlightMs,
    isRepeated3 ? series.jump2FlightMs : undefined,
    isRepeated3 ? series.jump3FlightMs : undefined,
  );
  if (!rj) return null;
  const primaryCm = isRepeated3 ? rj.avgCm : (series.jump1Cm ?? null);
  const primaryFlightMs = isRepeated3 ? rj.avgFlightMs : (series.jump1FlightMs ?? null);
  const contactTimeMs =
    typeof series.contactTimeMs === 'number' && Number.isFinite(series.contactTimeMs)
      ? Math.round(series.contactTimeMs)
      : null;
  const rsi =
    primaryCm !== null && contactTimeMs !== null && contactTimeMs >= 80
      ? Number(((primaryCm / 100) / (contactTimeMs / 1000)).toFixed(2))
      : null;

  return {
    jumps: rj.jumps,
    primaryCm,
    primaryFlightMs,
    avgCm: rj.avgCm,
    bestCm: rj.bestCm,
    avgFlightMs: rj.avgFlightMs,
    fatiguePct: isRepeated3 ? rj.fatiguePct : null,
    contactTimeMs,
    rsi,
  };
}

function cleanJumpSeries(series?: JumpSeriesData): JumpSeriesData | undefined {
  if (!series) return undefined;
  const cleaned: JumpSeriesData = {};
  if (typeof series.jump1Cm === 'number' && Number.isFinite(series.jump1Cm)) {
    cleaned.jump1Cm = Math.round(series.jump1Cm * 10) / 10;
  }
  if (typeof series.jump1FlightMs === 'number' && Number.isFinite(series.jump1FlightMs)) {
    cleaned.jump1FlightMs = Math.round(series.jump1FlightMs);
  }
  if (typeof series.jump2Cm === 'number' && Number.isFinite(series.jump2Cm)) {
    cleaned.jump2Cm = Math.round(series.jump2Cm * 10) / 10;
  }
  if (typeof series.jump2FlightMs === 'number' && Number.isFinite(series.jump2FlightMs)) {
    cleaned.jump2FlightMs = Math.round(series.jump2FlightMs);
  }
  if (typeof series.jump3Cm === 'number' && Number.isFinite(series.jump3Cm)) {
    cleaned.jump3Cm = Math.round(series.jump3Cm * 10) / 10;
  }
  if (typeof series.jump3FlightMs === 'number' && Number.isFinite(series.jump3FlightMs)) {
    cleaned.jump3FlightMs = Math.round(series.jump3FlightMs);
  }
  if (typeof series.contactTimeMs === 'number' && Number.isFinite(series.contactTimeMs)) {
    cleaned.contactTimeMs = Math.round(series.contactTimeMs);
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

export function sanitizeJumpProtocols(
  protocols?: Partial<Record<JumpProtocolId, JumpProtocolData>>,
): Partial<Record<JumpProtocolId, JumpProtocolData>> | undefined {
  if (!protocols) return undefined;
  const result: Partial<Record<JumpProtocolId, JumpProtocolData>> = {};
  for (const id of VALID_JUMP_PROTOCOL_IDS) {
    const raw = protocols[id];
    if (!raw) continue;
    const bipodal = cleanJumpSeries(raw.bipodal);
    const left = cleanJumpSeries(raw.left);
    const right = cleanJumpSeries(raw.right);
    const dropHeightCm =
      typeof raw.dropHeightCm === 'number' && Number.isFinite(raw.dropHeightCm)
        ? Math.round(raw.dropHeightCm * 10) / 10
        : undefined;
    const rawVideoId = raw.videoId?.trim() ?? '';
    const videoId =
      rawVideoId && /^[a-zA-Z0-9_-]{1,128}$/.test(rawVideoId) ? rawVideoId : undefined;
    const rawVideoUrl = raw.videoUrl?.trim() ?? '';
    const videoUrl =
      rawVideoUrl && rawVideoUrl.startsWith('https://') ? rawVideoUrl.slice(0, 500) : undefined;
    const videoName = raw.videoName?.trim() ? raw.videoName.trim().slice(0, 160) : undefined;

    if (!bipodal && !left && !right && !videoId && !videoUrl) continue;

    const entry: JumpProtocolData = {};
    if (bipodal) entry.bipodal = bipodal;
    if (left) entry.left = left;
    if (right) entry.right = right;
    if (dropHeightCm !== undefined) entry.dropHeightCm = dropHeightCm;
    if (videoId) entry.videoId = videoId;
    if (videoUrl) entry.videoUrl = videoUrl;
    if (videoName) entry.videoName = videoName;
    result[id] = entry;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

/**
 * Merges legacy flat fields (cmjStandardCm, abalakovCm, slCmjLeftCm/RightCm, rjJump1..3)
 * with the structured `protocols` map so existing records and new 16-protocol records share one unified API.
 */
export function getResolvedJumpProtocols(
  record: JumpAssessmentRecord,
): Partial<Record<JumpProtocolId, JumpProtocolData>> {
  const merged: Partial<Record<JumpProtocolId, JumpProtocolData>> = {};

  if (
    typeof record.cmjStandardCm === 'number' ||
    typeof record.cmjStandardFlightMs === 'number'
  ) {
    merged.cmj_hip = {
      bipodal: {
        jump1Cm: record.cmjStandardCm,
        jump1FlightMs: record.cmjStandardFlightMs,
      },
    };
  }
  if (
    typeof record.abalakovCm === 'number' ||
    typeof record.abalakovFlightMs === 'number'
  ) {
    merged.cmj_free = {
      bipodal: {
        jump1Cm: record.abalakovCm,
        jump1FlightMs: record.abalakovFlightMs,
      },
    };
  }
  if (
    typeof record.slCmjLeftCm === 'number' ||
    typeof record.slCmjLeftFlightMs === 'number' ||
    typeof record.slCmjRightCm === 'number' ||
    typeof record.slCmjRightFlightMs === 'number'
  ) {
    merged.sl_cmj_hip = {
      ...(typeof record.slCmjLeftCm === 'number' || typeof record.slCmjLeftFlightMs === 'number'
        ? {
            left: {
              jump1Cm: record.slCmjLeftCm,
              jump1FlightMs: record.slCmjLeftFlightMs,
            },
          }
        : {}),
      ...(typeof record.slCmjRightCm === 'number' || typeof record.slCmjRightFlightMs === 'number'
        ? {
            right: {
              jump1Cm: record.slCmjRightCm,
              jump1FlightMs: record.slCmjRightFlightMs,
            },
          }
        : {}),
    };
  }
  if (
    typeof record.rjJump1Cm === 'number' ||
    typeof record.rjJump2Cm === 'number' ||
    typeof record.rjJump3Cm === 'number' ||
    typeof record.rjJump1FlightMs === 'number' ||
    typeof record.rjJump2FlightMs === 'number' ||
    typeof record.rjJump3FlightMs === 'number'
  ) {
    merged.rj3_hip = {
      bipodal: {
        jump1Cm: record.rjJump1Cm,
        jump1FlightMs: record.rjJump1FlightMs,
        jump2Cm: record.rjJump2Cm,
        jump2FlightMs: record.rjJump2FlightMs,
        jump3Cm: record.rjJump3Cm,
        jump3FlightMs: record.rjJump3FlightMs,
        contactTimeMs: record.rjAvgContactTimeMs,
      },
    };
  }

  if (record.protocols) {
    for (const id of VALID_JUMP_PROTOCOL_IDS) {
      const explicit = record.protocols[id];
      if (explicit && hasJumpProtocolValues(explicit)) {
        merged[id] = explicit;
      }
    }
  }

  return merged;
}

export function validateJumpAssessmentInput(input: {
  date: string;
  protocols?: Partial<Record<JumpProtocolId, JumpProtocolData>>;
  cmjStandardCm?: number;
  cmjStandardFlightMs?: number;
  abalakovCm?: number;
  abalakovFlightMs?: number;
  slCmjLeftCm?: number;
  slCmjLeftFlightMs?: number;
  slCmjRightCm?: number;
  slCmjRightFlightMs?: number;
  rjJump1Cm?: number;
  rjJump1FlightMs?: number;
  rjJump2Cm?: number;
  rjJump2FlightMs?: number;
  rjJump3Cm?: number;
  rjJump3FlightMs?: number;
  rjAvgContactTimeMs?: number;
  notes?: string;
}): string | null {
  if (!BLUEPRINT_LIMITS.datePattern.test(input.date)) {
    return 'La fecha debe tener formato AAAA-MM-DD.';
  }

  const rangeCheck = (
    val: number | undefined,
    label: string,
    min: number,
    max: number,
    unit: string,
  ): string | null => {
    if (val === undefined) return null;
    if (!Number.isFinite(val) || val < min || val > max) {
      if (unit === 'ms' && Number.isFinite(val) && val > 0 && val < min) {
        return `${label} debe estar en milisegundos (${min}–${max} ms). Si lo mediste en segundos, multiplícalo por 1000 (ej. 0,48 s = 480 ms).`;
      }
      return `${label} debe estar entre ${min} y ${max} ${unit}.`;
    }
    return null;
  };

  const checks = [
    rangeCheck(input.cmjStandardCm, 'CMJ estándar (altura)', 0.5, 120, 'cm'),
    rangeCheck(input.cmjStandardFlightMs, 'CMJ estándar (tiempo de vuelo)', 50, 1500, 'ms'),
    rangeCheck(input.abalakovCm, 'CMJ brazos libres / Abalakov (altura)', 0.5, 120, 'cm'),
    rangeCheck(input.abalakovFlightMs, 'CMJ brazos libres / Abalakov (tiempo de vuelo)', 50, 1500, 'ms'),
    rangeCheck(input.slCmjLeftCm, 'CMJ Unipodal izquierdo (altura)', 0.5, 90, 'cm'),
    rangeCheck(input.slCmjLeftFlightMs, 'CMJ Unipodal izquierdo (tiempo de vuelo)', 50, 1500, 'ms'),
    rangeCheck(input.slCmjRightCm, 'CMJ Unipodal derecho (altura)', 0.5, 90, 'cm'),
    rangeCheck(input.slCmjRightFlightMs, 'CMJ Unipodal derecho (tiempo de vuelo)', 50, 1500, 'ms'),
    rangeCheck(input.rjJump1Cm, 'Salto repetido #1 (altura)', 0.5, 120, 'cm'),
    rangeCheck(input.rjJump1FlightMs, 'Salto repetido #1 (tiempo de vuelo)', 50, 1500, 'ms'),
    rangeCheck(input.rjJump2Cm, 'Salto repetido #2 (altura)', 0.5, 120, 'cm'),
    rangeCheck(input.rjJump2FlightMs, 'Salto repetido #2 (tiempo de vuelo)', 50, 1500, 'ms'),
    rangeCheck(input.rjJump3Cm, 'Salto repetido #3 (altura)', 0.5, 120, 'cm'),
    rangeCheck(input.rjJump3FlightMs, 'Salto repetido #3 (tiempo de vuelo)', 50, 1500, 'ms'),
    rangeCheck(input.rjAvgContactTimeMs, 'Tiempo de contacto promedio', 50, 1200, 'ms'),
  ];
  for (const err of checks) {
    if (err) return err;
  }

  let hasAnyProtocolMetric = false;
  if (input.protocols) {
    for (const id of VALID_JUMP_PROTOCOL_IDS) {
      const p = input.protocols[id];
      if (!p) continue;
      const def = getJumpProtocolDefinition(id);
      const maxHeight = def.stance === 'unipodal' ? 90 : 120;

      const dropErr = rangeCheck(p.dropHeightCm, `${def.shortTitle} (altura de caída)`, 5, 120, 'cm');
      if (dropErr) return dropErr;

      const checkSeries = (s: JumpSeriesData | undefined, sideLabel: string): string | null => {
        if (!s) return null;
        const seriesChecks = [
          rangeCheck(s.jump1Cm, `${def.shortTitle}${sideLabel} salto 1 (altura)`, 0.5, maxHeight, 'cm'),
          rangeCheck(s.jump1FlightMs, `${def.shortTitle}${sideLabel} salto 1 (vuelo)`, 50, 1500, 'ms'),
          rangeCheck(s.jump2Cm, `${def.shortTitle}${sideLabel} salto 2 (altura)`, 0.5, maxHeight, 'cm'),
          rangeCheck(s.jump2FlightMs, `${def.shortTitle}${sideLabel} salto 2 (vuelo)`, 50, 1500, 'ms'),
          rangeCheck(s.jump3Cm, `${def.shortTitle}${sideLabel} salto 3 (altura)`, 0.5, maxHeight, 'cm'),
          rangeCheck(s.jump3FlightMs, `${def.shortTitle}${sideLabel} salto 3 (vuelo)`, 50, 1500, 'ms'),
          rangeCheck(s.contactTimeMs, `${def.shortTitle}${sideLabel} tiempo de contacto`, 50, 1200, 'ms'),
        ];
        for (const e of seriesChecks) {
          if (e) return e;
        }
        return null;
      };

      const errB = checkSeries(p.bipodal, '');
      if (errB) return errB;
      const errL = checkSeries(p.left, ' izq.');
      if (errL) return errL;
      const errR = checkSeries(p.right, ' der.');
      if (errR) return errR;

      if (p.videoUrl && p.videoUrl.trim().length > 0) {
        const u = p.videoUrl.trim();
        if (u.length > 500 || !u.startsWith('https://')) {
          return `${def.shortTitle}: el enlace de video MP4 debe comenzar con https:// y tener máximo 500 caracteres.`;
        }
      }
      if (p.videoName && p.videoName.trim().length > 160) {
        return `${def.shortTitle}: el nombre del video no puede superar 160 caracteres.`;
      }
      if (hasJumpProtocolValues(p)) {
        hasAnyProtocolMetric = true;
      }
    }
  }

  const hasAnyLegacyMetric =
    input.cmjStandardCm !== undefined ||
    input.cmjStandardFlightMs !== undefined ||
    input.abalakovCm !== undefined ||
    input.abalakovFlightMs !== undefined ||
    input.slCmjLeftCm !== undefined ||
    input.slCmjLeftFlightMs !== undefined ||
    input.slCmjRightCm !== undefined ||
    input.slCmjRightFlightMs !== undefined ||
    input.rjJump1Cm !== undefined ||
    input.rjJump1FlightMs !== undefined ||
    input.rjJump2Cm !== undefined ||
    input.rjJump2FlightMs !== undefined ||
    input.rjJump3Cm !== undefined ||
    input.rjJump3FlightMs !== undefined;

  if (!hasAnyProtocolMetric && !hasAnyLegacyMetric) {
    return 'Ingresa al menos una medición de salto (altura o tiempo de vuelo) para guardar el registro.';
  }

  if (input.notes && input.notes.trim().length > 400) {
    return 'Las observaciones no pueden superar los 400 caracteres.';
  }

  return null;
}

export interface JumpTrendPoint {
  date: string;
  label: string;
  sjHipCm: number | null;
  cmjStandardCm: number | null;
  abalakovCm: number | null;
  rjAvgCm: number | null;
  djHipCm: number | null;
  asymmetryPct: number | null;
}

export function buildJumpTrend(records: JumpAssessmentRecord[]): JumpTrendPoint[] {
  return [...records]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
    .map((rec) => {
      const resolved = getResolvedJumpProtocols(rec);
      const sjHip = resolved.sj_hip?.bipodal?.jump1Cm ?? null;
      const cmjHip = resolved.cmj_hip?.bipodal?.jump1Cm ?? rec.cmjStandardCm ?? null;
      const cmjFree = resolved.cmj_free?.bipodal?.jump1Cm ?? rec.abalakovCm ?? null;
      const rjHipSummary = summarizeJumpSeries(resolved.rj3_hip?.bipodal, true);
      const djHip = resolved.dj_hip?.bipodal?.jump1Cm ?? null;
      const slLeft = resolved.sl_cmj_hip?.left?.jump1Cm ?? rec.slCmjLeftCm;
      const slRight = resolved.sl_cmj_hip?.right?.jump1Cm ?? rec.slCmjRightCm;
      const sym = calculateUnilateralJumpSymmetry(slLeft, slRight);
      return {
        date: rec.date,
        label: formatShortDateEs(rec.date),
        sjHipCm: sjHip,
        cmjStandardCm: cmjHip,
        abalakovCm: cmjFree,
        rjAvgCm: rjHipSummary?.avgCm ?? null,
        djHipCm: djHip,
        asymmetryPct: sym?.asymmetryPct ?? null,
      };
    });
}

// --- Advanced Jump Biomechanics (Direct, Force/Power, Neuromuscular Indices & Reactive) ---

export const JUMP_GRAVITY_MS2 = 9.81;

export interface JumpSeriesBiomechanics {
  // 1. Direct variables (tv & h)
  heightCm: number;
  flightMs: number;
  takeoffVelocityMs: number; // v0 = g*tv/2 or sqrt(2*g*h)
  velocitySource: 'flight' | 'height';
  // 2. Force & Power variables (requiring body mass m in kg)
  massKg: number | null;
  peakPowerSayersW: number | null; // (60.7 * h_cm) + (45.3 * m_kg) - 2055
  meanPowerLewisW: number | null; // sqrt(4.9) * m * g * sqrt(h_m)
  relativePeakPowerWKg: number | null; // W/kg
  relativeMeanPowerWKg: number | null; // W/kg
  mechanicalImpulseNs: number | null; // I = m * v0 (N·s)
  potentialEnergyJ: number | null; // Ep = m * g * h (J)
  // 4. Reactive variables (requiring contact time tc in ms)
  contactTimeMs: number | null;
  rsiHeightContact: number | null; // h_m / tc_s (m/s)
  rsiFlightContact: number | null; // tv / tc (ratio)
  meanReactiveForceRelBw: number | null; // 1 + tv/tc (BW)
  meanReactiveForceRelNKg: number | null; // g * (1 + tv/tc) (N/kg)
  meanReactiveForceN: number | null; // m * g * (1 + tv/tc) (N)
  legStiffnessRelNMKg: number | null; // Dalleau relative stiffness (N/m/kg)
  legStiffnessKnM: number | null; // Dalleau vertical leg stiffness (kN/m)
}

export interface JumpElasticityIndexSummary {
  percent: number;
  cmjCm: number;
  sjCm: number;
  label: string;
  tone: 'emerald' | 'sky' | 'amber' | 'rose';
}

export interface JumpBilateralDeficitSummary {
  percent: number; // ((h_bi - (h_left + h_right)) / (h_left + h_right)) * 100
  bipodalCm: number;
  unipodalSumCm: number;
  leftCm: number;
  rightCm: number;
  sourceLabel: string;
  label: string;
  tone: 'emerald' | 'sky' | 'amber';
}

export interface JumpBiomechanicsProfile {
  massKg: number | null;
  referenceProtocolId: JumpProtocolId | null;
  referenceProtocolTitle: string | null;
  referenceSideLabel: string | null;
  directAndPower: JumpSeriesBiomechanics | null;
  elasticityIndex: JumpElasticityIndexSummary | null;
  armUtilizationIndex: AbalakovContributionSummary | null;
  armUtilizationDetail: { cmjCm: number; abkCm: number } | null;
  bilateralDeficit: JumpBilateralDeficitSummary | null;
  reactiveProtocolId: JumpProtocolId | null;
  reactiveProtocolTitle: string | null;
  reactive: JumpSeriesBiomechanics | null;
}

/**
 * Resolves the most up-to-date body mass (kg) for a patient from bioimpedance scale records,
 * clinical evaluations, or the patient's clinical dossier profile.
 */
export function resolveEffectivePatientWeightKg(
  patient: Pick<Patient, 'weightKg'>,
  bodyCompositions?: ReadonlyArray<Pick<BodyCompositionRecord, 'date' | 'weightKg'>>,
  evaluations?: ReadonlyArray<Pick<ClinicalEvaluation, 'date' | 'bodyComposition'>>,
): number | null {
  const datedWeights: Array<{ date: string; weightKg: number }> = [];
  if (bodyCompositions) {
    for (const rec of bodyCompositions) {
      if (typeof rec.weightKg === 'number' && Number.isFinite(rec.weightKg) && rec.weightKg >= 10 && rec.weightKg <= 350) {
        datedWeights.push({ date: rec.date, weightKg: rec.weightKg });
      }
    }
  }
  if (evaluations) {
    for (const ev of evaluations) {
      const w = ev.bodyComposition?.weightKg;
      if (typeof w === 'number' && Number.isFinite(w) && w >= 10 && w <= 350) {
        datedWeights.push({ date: ev.date, weightKg: w });
      }
    }
  }
  if (datedWeights.length > 0) {
    datedWeights.sort((a, b) => b.date.localeCompare(a.date));
    return Number(datedWeights[0].weightKg.toFixed(1));
  }
  if (
    typeof patient.weightKg === 'number' &&
    Number.isFinite(patient.weightKg) &&
    patient.weightKg >= 10 &&
    patient.weightKg <= 350
  ) {
    return Number(patient.weightKg.toFixed(1));
  }
  return null;
}

export function calculateJumpSeriesBiomechanics(input: {
  heightCm?: number | null;
  flightMs?: number | null;
  contactTimeMs?: number | null;
  massKg?: number | null;
}): JumpSeriesBiomechanics | null {
  const rawH =
    typeof input.heightCm === 'number' && Number.isFinite(input.heightCm) && input.heightCm > 0
      ? input.heightCm
      : null;
  const rawTvMs =
    typeof input.flightMs === 'number' && Number.isFinite(input.flightMs) && input.flightMs > 0
      ? input.flightMs
      : null;

  if (rawH === null && rawTvMs === null) return null;

  const g = JUMP_GRAVITY_MS2;
  const flightSec =
    rawTvMs !== null ? rawTvMs / 1000 : Math.sqrt((8 * ((rawH as number) / 100)) / g);
  const heightM =
    rawH !== null ? rawH / 100 : (g * flightSec * flightSec) / 8;
  const heightCm = Number((heightM * 100).toFixed(1));
  const flightMs = Math.round(flightSec * 1000);

  // 1. Direct variable: takeoff velocity v0
  const velocitySource: 'flight' | 'height' = rawTvMs !== null ? 'flight' : 'height';
  const v0Raw = rawTvMs !== null ? (g * flightSec) / 2 : Math.sqrt(2 * g * heightM);
  const takeoffVelocityMs = Number(v0Raw.toFixed(2));

  // 2. Force & Power variables (with mass m in kg)
  const validMass =
    typeof input.massKg === 'number' &&
    Number.isFinite(input.massKg) &&
    input.massKg >= 10 &&
    input.massKg <= 350
      ? Number(input.massKg.toFixed(1))
      : null;

  let peakPowerSayersW: number | null = null;
  let meanPowerLewisW: number | null = null;
  let relativePeakPowerWKg: number | null = null;
  let relativeMeanPowerWKg: number | null = null;
  let mechanicalImpulseNs: number | null = null;
  let potentialEnergyJ: number | null = null;

  if (validMass !== null) {
    const sayersRaw = Math.max(0, 60.7 * heightCm + 45.3 * validMass - 2055);
    const lewisRaw = Math.sqrt(4.9) * validMass * g * Math.sqrt(heightM);
    peakPowerSayersW = Math.round(sayersRaw);
    meanPowerLewisW = Math.round(lewisRaw);
    relativePeakPowerWKg = Number((sayersRaw / validMass).toFixed(1));
    relativeMeanPowerWKg = Number((lewisRaw / validMass).toFixed(1));
    mechanicalImpulseNs = Number((validMass * v0Raw).toFixed(1));
    potentialEnergyJ = Number((validMass * g * heightM).toFixed(1));
  }

  // 4. Reactive variables (with contact time tc)
  const validTcMs =
    typeof input.contactTimeMs === 'number' &&
    Number.isFinite(input.contactTimeMs) &&
    input.contactTimeMs >= 50 &&
    input.contactTimeMs <= 1200
      ? Math.round(input.contactTimeMs)
      : null;

  let rsiHeightContact: number | null = null;
  let rsiFlightContact: number | null = null;
  let meanReactiveForceRelBw: number | null = null;
  let meanReactiveForceRelNKg: number | null = null;
  let meanReactiveForceN: number | null = null;
  let legStiffnessRelNMKg: number | null = null;
  let legStiffnessKnM: number | null = null;

  if (validTcMs !== null) {
    const tcSec = validTcMs / 1000;
    rsiHeightContact = Number((heightM / tcSec).toFixed(2));
    rsiFlightContact = Number((flightSec / tcSec).toFixed(2));
    const forceBw = 1 + flightSec / tcSec;
    meanReactiveForceRelBw = Number(forceBw.toFixed(2));
    meanReactiveForceRelNKg = Number((g * forceBw).toFixed(1));
    if (validMass !== null) {
      meanReactiveForceN = Math.round(validMass * g * forceBw);
    }

    // Dalleau et al. (2004) vertical leg stiffness:
    // K_vert = (m * pi * (tv + tc)) / (tc^2 * ((tv + tc)/pi - tc/4))
    const denom = tcSec * tcSec * ((flightSec + tcSec) / Math.PI - tcSec / 4);
    if (denom > 0) {
      const kRel = (Math.PI * (flightSec + tcSec)) / denom; // N/m/kg
      if (Number.isFinite(kRel) && kRel > 0) {
        legStiffnessRelNMKg = Math.round(kRel);
        if (validMass !== null) {
          legStiffnessKnM = Number(((kRel * validMass) / 1000).toFixed(2));
        }
      }
    }
  }

  return {
    heightCm,
    flightMs,
    takeoffVelocityMs,
    velocitySource,
    massKg: validMass,
    peakPowerSayersW,
    meanPowerLewisW,
    relativePeakPowerWKg,
    relativeMeanPowerWKg,
    mechanicalImpulseNs,
    potentialEnergyJ,
    contactTimeMs: validTcMs,
    rsiHeightContact,
    rsiFlightContact,
    meanReactiveForceRelBw,
    meanReactiveForceRelNKg,
    meanReactiveForceN,
    legStiffnessRelNMKg,
    legStiffnessKnM,
  };
}

export function calculateElasticityIndex(
  cmjCm?: number | null,
  sjCm?: number | null,
): JumpElasticityIndexSummary | null {
  if (
    typeof cmjCm !== 'number' ||
    typeof sjCm !== 'number' ||
    !Number.isFinite(cmjCm) ||
    !Number.isFinite(sjCm) ||
    cmjCm <= 0 ||
    sjCm <= 0
  ) {
    return null;
  }
  const percent = Number((((cmjCm - sjCm) / sjCm) * 100).toFixed(1));
  if (percent >= 10 && percent <= 20) {
    return {
      percent,
      cmjCm,
      sjCm,
      label: 'Aprovechamiento elástico óptimo (10–20%)',
      tone: 'emerald',
    };
  }
  if (percent > 20) {
    return {
      percent,
      cmjCm,
      sjCm,
      label: 'Alta elasticidad (>20% · reforzar fuerza concéntrica)',
      tone: 'sky',
    };
  }
  if (percent >= 5) {
    return {
      percent,
      cmjCm,
      sjCm,
      label: 'Elasticidad moderada (5–10% · potenciar CEA)',
      tone: 'amber',
    };
  }
  return {
    percent,
    cmjCm,
    sjCm,
    label: 'Déficit elástico (<5% · priorizar pliometría)',
    tone: 'rose',
  };
}

export function calculateBilateralDeficit(
  bipodalCm?: number | null,
  leftCm?: number | null,
  rightCm?: number | null,
  sourceLabel = 'CMJ cadera',
): JumpBilateralDeficitSummary | null {
  if (
    typeof bipodalCm !== 'number' ||
    typeof leftCm !== 'number' ||
    typeof rightCm !== 'number' ||
    !Number.isFinite(bipodalCm) ||
    !Number.isFinite(leftCm) ||
    !Number.isFinite(rightCm) ||
    bipodalCm <= 0 ||
    leftCm <= 0 ||
    rightCm <= 0
  ) {
    return null;
  }
  const unipodalSumCm = Number((leftCm + rightCm).toFixed(1));
  const percent = Number((((bipodalCm - unipodalSumCm) / unipodalSumCm) * 100).toFixed(1));

  if (percent >= 0) {
    return {
      percent,
      bipodalCm,
      unipodalSumCm,
      leftCm,
      rightCm,
      sourceLabel,
      label: 'Facilitación bilateral (sin déficit)',
      tone: 'emerald',
    };
  }
  if (percent >= -15) {
    return {
      percent,
      bipodalCm,
      unipodalSumCm,
      leftCm,
      rightCm,
      sourceLabel,
      label: 'Déficit bilateral fisiológico (0 a -15%)',
      tone: 'sky',
    };
  }
  return {
    percent,
    bipodalCm,
    unipodalSumCm,
    leftCm,
    rightCm,
    sourceLabel,
    label: 'Déficit bilateral marcado (<-15%)',
    tone: 'amber',
  };
}

export function buildJumpBiomechanicsProfile(
  record: JumpAssessmentRecord,
  massKg?: number | null,
): JumpBiomechanicsProfile {
  const resolved = getResolvedJumpProtocols(record);
  const validMass =
    typeof massKg === 'number' && Number.isFinite(massKg) && massKg >= 10 && massKg <= 350
      ? Number(massKg.toFixed(1))
      : null;

  const getPrimaryMetrics = (
    id: JumpProtocolId,
  ): {
    heightCm: number | null;
    flightMs: number | null;
    contactTimeMs: number | null;
    sideLabel: string | null;
  } | null => {
    const def = getJumpProtocolDefinition(id);
    const data = resolved[id];
    if (!data) return null;
    if (def.stance === 'bipodal') {
      const s = summarizeJumpSeries(data.bipodal, def.isRepeated3);
      if (!s || (s.primaryCm === null && s.primaryFlightMs === null)) return null;
      return {
        heightCm: s.primaryCm,
        flightMs: s.primaryFlightMs,
        contactTimeMs: s.contactTimeMs,
        sideLabel: null,
      };
    }
    const l = summarizeJumpSeries(data.left, def.isRepeated3);
    const r = summarizeJumpSeries(data.right, def.isRepeated3);
    const lScore = l?.primaryCm ?? l?.primaryFlightMs ?? -1;
    const rScore = r?.primaryCm ?? r?.primaryFlightMs ?? -1;
    if (lScore <= 0 && rScore <= 0) return null;
    const pickLeft = lScore >= rScore;
    const chosen = pickLeft ? l : r;
    if (!chosen) return null;
    return {
      heightCm: chosen.primaryCm,
      flightMs: chosen.primaryFlightMs,
      contactTimeMs: chosen.contactTimeMs,
      sideLabel: pickLeft ? 'Pierna izquierda' : 'Pierna derecha',
    };
  };

  // 1 & 2. Pick primary reference jump for direct + force/power metrics
  const refPriority: JumpProtocolId[] = [
    'cmj_hip',
    'cmj_free',
    'sj_hip',
    'dj_hip',
    'dj_free',
    'rj3_hip',
    'rj3_free',
    'dj3_hip',
    'dj3_free',
    'sl_cmj_hip',
    'sl_cmj_free',
    'sl_dj_hip',
    'sl_dj_free',
    'sl_rj3_hip',
    'sl_rj3_free',
    'sl_dj3_hip',
    'sl_dj3_free',
  ];

  let referenceProtocolId: JumpProtocolId | null = null;
  let referenceProtocolTitle: string | null = null;
  let referenceSideLabel: string | null = null;
  let directAndPower: JumpSeriesBiomechanics | null = null;

  for (const id of refPriority) {
    const m = getPrimaryMetrics(id);
    if (m) {
      const bio = calculateJumpSeriesBiomechanics({
        heightCm: m.heightCm,
        flightMs: m.flightMs,
        contactTimeMs: m.contactTimeMs,
        massKg: validMass,
      });
      if (bio) {
        referenceProtocolId = id;
        referenceProtocolTitle = getJumpProtocolDefinition(id).shortTitle;
        referenceSideLabel = m.sideLabel;
        directAndPower = bio;
        break;
      }
    }
  }

  // 3. Neuromuscular comparative indices
  const sjCm = summarizeJumpSeries(resolved.sj_hip?.bipodal, false)?.primaryCm ?? null;
  const cmjHipCm = summarizeJumpSeries(resolved.cmj_hip?.bipodal, false)?.primaryCm ?? null;
  const cmjFreeCm = summarizeJumpSeries(resolved.cmj_free?.bipodal, false)?.primaryCm ?? null;

  const elasticityIndex = calculateElasticityIndex(cmjHipCm, sjCm);
  const armUtilizationIndex = calculateAbalakovContribution(cmjHipCm, cmjFreeCm);
  const armUtilizationDetail =
    armUtilizationIndex && cmjHipCm !== null && cmjFreeCm !== null
      ? { cmjCm: cmjHipCm, abkCm: cmjFreeCm }
      : null;

  const slHipLeft = summarizeJumpSeries(resolved.sl_cmj_hip?.left, false)?.primaryCm ?? null;
  const slHipRight = summarizeJumpSeries(resolved.sl_cmj_hip?.right, false)?.primaryCm ?? null;
  const slFreeLeft = summarizeJumpSeries(resolved.sl_cmj_free?.left, false)?.primaryCm ?? null;
  const slFreeRight = summarizeJumpSeries(resolved.sl_cmj_free?.right, false)?.primaryCm ?? null;

  const bilateralDeficit =
    calculateBilateralDeficit(cmjHipCm, slHipLeft, slHipRight, 'CMJ cadera') ??
    calculateBilateralDeficit(cmjFreeCm, slFreeLeft, slFreeRight, 'Abalakov / brazos libres');

  // 4. Reactive variables (first protocol with contactTimeMs recorded)
  const reactivePriority: JumpProtocolId[] = [
    'dj_hip',
    'dj_free',
    'rj3_hip',
    'rj3_free',
    'dj3_hip',
    'dj3_free',
    'sl_dj_hip',
    'sl_dj_free',
    'sl_rj3_hip',
    'sl_rj3_free',
    'sl_dj3_hip',
    'sl_dj3_free',
    'cmj_hip',
    'cmj_free',
  ];

  let reactiveProtocolId: JumpProtocolId | null = null;
  let reactiveProtocolTitle: string | null = null;
  let reactive: JumpSeriesBiomechanics | null = null;

  for (const id of reactivePriority) {
    const m = getPrimaryMetrics(id);
    if (m && m.contactTimeMs !== null) {
      const bio = calculateJumpSeriesBiomechanics({
        heightCm: m.heightCm,
        flightMs: m.flightMs,
        contactTimeMs: m.contactTimeMs,
        massKg: validMass,
      });
      if (bio && bio.rsiHeightContact !== null) {
        reactiveProtocolId = id;
        reactiveProtocolTitle = m.sideLabel
          ? `${getJumpProtocolDefinition(id).shortTitle} (${m.sideLabel})`
          : getJumpProtocolDefinition(id).shortTitle;
        reactive = bio;
        break;
      }
    }
  }

  return {
    massKg: validMass,
    referenceProtocolId,
    referenceProtocolTitle,
    referenceSideLabel,
    directAndPower,
    elasticityIndex,
    armUtilizationIndex,
    armUtilizationDetail,
    bilateralDeficit,
    reactiveProtocolId,
    reactiveProtocolTitle,
    reactive,
  };
}

export function formatClinicalSaveError(
  error: unknown,
  fallback = 'No se pudo guardar el registro. Verifica tu conexión e intenta nuevamente.',
): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const lower = raw.toLowerCase();
  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
    return 'No se pudo guardar por permisos o validación de datos. Revisa los campos ingresados o vuelve a iniciar sesión.';
  }
  if (lower.includes('network') || lower.includes('offline') || lower.includes('unavailable')) {
    return 'Sin conexión con la nube en este momento. Revisa tu internet e intenta nuevamente.';
  }
  if (raw && !raw.startsWith('{') && raw.length <= 220) {
    return raw;
  }
  return fallback;
}

export type ClinicalTrafficTone = 'good' | 'regular' | 'bad' | 'neutral';

export interface ClinicalMetricStatus {
  tone: ClinicalTrafficTone;
  label: 'Bien' | 'Regular' | 'Mal' | 'Sin dato';
}

export interface RehabStageSummary {
  label: 'Recuperación' | 'Readaptación' | 'Al 100%';
  step: 1 | 2 | 3;
  tone: ClinicalTrafficTone;
}

export function describePatientRehabStage(
  phase: RehabPhase,
  status: PatientStatus,
): RehabStageSummary {
  if (phase === 'Alta' || status === 'Alta') {
    return { label: 'Al 100%', step: 3, tone: 'good' };
  }
  if (phase === 'Readaptación') {
    return { label: 'Readaptación', step: 2, tone: 'regular' };
  }
  if (phase === 'Aguda') {
    return { label: 'Recuperación', step: 1, tone: 'bad' };
  }
  return { label: 'Recuperación', step: 1, tone: 'regular' };
}

export function evaluateWeightStatus(
  weightKg?: number,
  heightCm?: number,
): ClinicalMetricStatus | null {
  const bmi = calculateBmi(weightKg, heightCm);
  if (!bmi) return null;
  if (bmi.value >= 18.5 && bmi.value < 25) {
    return { tone: 'good', label: 'Bien' };
  }
  if ((bmi.value >= 17.5 && bmi.value < 18.5) || (bmi.value >= 25 && bmi.value < 30)) {
    return { tone: 'regular', label: 'Regular' };
  }
  return { tone: 'bad', label: 'Mal' };
}

export function evaluateBodyFatPercent(
  bodyFatPercent: number | undefined,
  sex: PatientSex,
): ClinicalMetricStatus | null {
  if (typeof bodyFatPercent !== 'number' || !Number.isFinite(bodyFatPercent)) return null;
  if (sex === 'Mujer') {
    if (bodyFatPercent >= 16 && bodyFatPercent <= 28) {
      return { tone: 'good', label: 'Bien' };
    }
    if ((bodyFatPercent >= 14 && bodyFatPercent < 16) || (bodyFatPercent > 28 && bodyFatPercent <= 33)) {
      return { tone: 'regular', label: 'Regular' };
    }
    return { tone: 'bad', label: 'Mal' };
  }
  if (bodyFatPercent >= 8 && bodyFatPercent <= 20) {
    return { tone: 'good', label: 'Bien' };
  }
  if ((bodyFatPercent >= 6 && bodyFatPercent < 8) || (bodyFatPercent > 20 && bodyFatPercent <= 25)) {
    return { tone: 'regular', label: 'Regular' };
  }
  return { tone: 'bad', label: 'Mal' };
}

export function evaluateProteinPercent(
  proteinPercent: number | undefined,
  sex: PatientSex,
): ClinicalMetricStatus | null {
  if (typeof proteinPercent !== 'number' || !Number.isFinite(proteinPercent)) return null;
  if (sex === 'Mujer') {
    if (proteinPercent >= 15) {
      return { tone: 'good', label: 'Bien' };
    }
    if (proteinPercent >= 13.5) {
      return { tone: 'regular', label: 'Regular' };
    }
    return { tone: 'bad', label: 'Mal' };
  }
  if (proteinPercent >= 16) {
    return { tone: 'good', label: 'Bien' };
  }
  if (proteinPercent >= 14.5) {
    return { tone: 'regular', label: 'Regular' };
  }
  return { tone: 'bad', label: 'Mal' };
}

export interface WeeklyInternalLoadSummary {
  totalLoadAu: number;
  sessionCount: number;
  status: ClinicalMetricStatus;
}

/**
 * Sums Foster Session-RPE internal load (UA) across the Monday–Sunday week containing referenceIso.
 */
export function calculateWeeklyInternalLoad(
  checkIns: DailyCheckIn[],
  evolutions: ClinicalEvolution[],
  workoutLogs: WorkoutLog[],
  referenceIso: string,
): WeeklyInternalLoadSummary {
  const [y, m, d] = referenceIso.split('-').map(Number);
  const refUtc = new Date(Date.UTC(y, m - 1, d));
  const mondayOffset = (refUtc.getUTCDay() + 6) % 7;
  const mondayIso = addDaysIso(referenceIso, -mondayOffset);

  let totalLoadAu = 0;
  let sessionCount = 0;
  for (let i = 0; i < 7; i += 1) {
    const iso = addDaysIso(mondayIso, i);
    const duration = getSessionDurationForDate(evolutions, iso);
    const rpe = getEffectiveRpeForDate(checkIns, workoutLogs, iso);
    const loadAu = calculateInternalLoadAu(rpe, duration);
    if (loadAu !== null) {
      totalLoadAu += loadAu;
      sessionCount += 1;
    }
  }

  if (sessionCount === 0 || totalLoadAu === 0) {
    return {
      totalLoadAu: 0,
      sessionCount: 0,
      status: { tone: 'neutral', label: 'Sin dato' },
    };
  }
  if (totalLoadAu >= 300 && totalLoadAu <= 1600) {
    return {
      totalLoadAu,
      sessionCount,
      status: { tone: 'good', label: 'Bien' },
    };
  }
  if ((totalLoadAu > 0 && totalLoadAu < 300) || (totalLoadAu > 1600 && totalLoadAu <= 2200)) {
    return {
      totalLoadAu,
      sessionCount,
      status: { tone: 'regular', label: 'Regular' },
    };
  }
  return {
    totalLoadAu,
    sessionCount,
    status: { tone: 'bad', label: 'Mal' },
  };
}

export interface ResolvedBodyMetrics {
  weightKg?: number;
  heightCm?: number;
  bodyFatPercent?: number;
  proteinPercent?: number;
}

export function resolveLatestBodyCompositionMetrics(
  patient: Patient,
  bodyCompositions: BodyCompositionRecord[],
  evaluations: ClinicalEvaluation[],
): ResolvedBodyMetrics {
  type DatedComp = EvaluationBodyComposition & { date: string };
  const candidates: DatedComp[] = [];

  for (const bc of bodyCompositions) {
    candidates.push({ ...bc, date: bc.date });
  }
  for (const ev of evaluations) {
    if (ev.bodyComposition) {
      candidates.push({ ...ev.bodyComposition, date: ev.date });
    }
  }
  candidates.sort((a, b) => b.date.localeCompare(a.date));

  const latestFat = candidates.find(
    (c) => typeof c.bodyFatPercent === 'number' && Number.isFinite(c.bodyFatPercent),
  )?.bodyFatPercent;

  let latestProtein = candidates.find(
    (c) => typeof c.proteinPercent === 'number' && Number.isFinite(c.proteinPercent),
  )?.proteinPercent;

  if (latestProtein === undefined) {
    const withProteinMass = candidates.find(
      (c) =>
        typeof c.proteinMassKg === 'number' &&
        Number.isFinite(c.proteinMassKg) &&
        typeof c.weightKg === 'number' &&
        Number.isFinite(c.weightKg) &&
        c.weightKg > 0,
    );
    if (withProteinMass && withProteinMass.proteinMassKg !== undefined && withProteinMass.weightKg) {
      latestProtein = Number(
        ((withProteinMass.proteinMassKg / withProteinMass.weightKg) * 100).toFixed(1),
      );
    }
  }

  const latestHeight = candidates.find(
    (c) => typeof c.heightCm === 'number' && Number.isFinite(c.heightCm),
  )?.heightCm;

  const weightKg =
    resolveEffectivePatientWeightKg(patient, bodyCompositions, evaluations) ??
    candidates.find((c) => typeof c.weightKg === 'number' && Number.isFinite(c.weightKg))?.weightKg;

  const heightCm =
    typeof patient.heightCm === 'number' && Number.isFinite(patient.heightCm)
      ? patient.heightCm
      : latestHeight;

  return {
    weightKg,
    heightCm,
    bodyFatPercent: latestFat,
    proteinPercent: latestProtein,
  };
}

