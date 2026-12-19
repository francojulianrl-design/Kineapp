import type {
  AnatomicalZoneId,
  Appointment,
  BodyCompositionRecord,
  ClinicalEvaluation,
  ClinicalEvolution,
  DayShort,
  DailyReminder,
  EvaluationAnamnesis,
  EvaluationBodyComposition,
  HealthInsurance,
  PainCharacter,
  Patient,
  PatientSex,
  PrescribedExercise,
  SelectableZoneId,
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

export function validateExerciseInput(input: {
  title: string;
  category: string;
  sets: number;
  reps: string;
  restSeconds: number;
  frequency: string;
  tips: string;
  caution?: string;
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
  if (tips.length < BLUEPRINT_LIMITS.tipsMin || tips.length > BLUEPRINT_LIMITS.tipsMax) {
    return 'Incluye tips claros de ejecución para el paciente (4 a 600 caracteres).';
  }
  if ((input.caution ?? '').trim().length > BLUEPRINT_LIMITS.cautionMax) {
    return 'La señal de alerta no puede superar 300 caracteres.';
  }
  return null;
}

export function validateEvolutionInput(input: {
  date: string;
  sessionNumber: number;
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
    input.treatmentPerformed.trim().length >= 2;
  if (!hasIntervention) {
    return 'Registra al menos una terapia utilizada, un ejercicio realizado o un detalle de la sesión.';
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
  if (input.romJointLabel.trim().length < 2 || input.romJointLabel.trim().length > 80) {
    return 'Indica la articulación / movimiento evaluado (ej. Flexión rodilla).';
  }
  if (input.romEntries) {
    if (input.romEntries.length > 15) {
      return 'Puedes registrar hasta 15 mediciones de ROM por evaluación.';
    }
    for (const entry of input.romEntries) {
      if (entry.jointLabel.trim().length < 2 || entry.jointLabel.trim().length > 80) {
        return 'Cada articulación agregada en ROM debe tener un nombre válido (2 a 80 caracteres).';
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
  if (input.functionalTestName.trim().length < 2 || input.functionalTestName.trim().length > 100) {
    return 'Indica el nombre del test funcional aplicado.';
  }
  if (!Number.isFinite(input.functionalScore) || input.functionalScore < 0 || input.functionalScore > 100) {
    return 'El puntaje funcional debe estar entre 0 y 100%.';
  }
  if (input.clinicalSummary.trim().length < 2 || input.clinicalSummary.trim().length > 800) {
    return 'Agrega una conclusión clínica para la evaluación.';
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

export function buildExercisesByDateMap(
  exercises: PrescribedExercise[],
  blockedDates?: Set<string>,
): Map<string, PrescribedExercise[]> {
  const map = new Map<string, PrescribedExercise[]>();
  for (const ex of exercises) {
    if (!ex.active) continue;
    const cleanDates = sanitizeScheduledDates(ex.scheduledDates, blockedDates);
    for (const iso of cleanDates) {
      const list = map.get(iso) ?? [];
      list.push(ex);
      map.set(iso, list);
    }
  }
  return map;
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
 * Computes clinical session metrics aligned with Chilean kinesiology 10-session order cycles:
 * - planTotalSessions: total sessions in the patient's medical order (default 10)
 * - completedSessions: appointments marked 'Realizada' plus evolutions on dates without a 'Realizada' appointment
 * - pendingSessions: remaining sessions within the plan (max(0, planTotalSessions - completedSessions))
 * - weeklyCompletedSessions: completed sessions in the current Monday–Sunday week (Realizada appointments + extra evolution dates)
 * - weeklyTargetSessions: target weekly sessions for this patient (e.g. 3 or 5, default 3)
 */
export function calculatePatientSessionMetrics(
  appointments: Appointment[],
  evolutions: ClinicalEvolution[],
  patientId: string,
  referenceIso: string,
  planTotalSessions: number = DEFAULT_PLAN_SESSIONS,
  weeklyTargetSessions: number = DEFAULT_WEEKLY_SESSIONS_TARGET,
): PatientSessionMetrics {
  const safePlanTotal = Math.max(1, Math.min(50, Math.round(planTotalSessions || DEFAULT_PLAN_SESSIONS)));
  const safeWeeklyTarget = Math.max(1, Math.min(7, Math.round(weeklyTargetSessions || DEFAULT_WEEKLY_SESSIONS_TARGET)));

  const patientAppts = appointments.filter((a) => a.patientId === patientId);
  const completedAppts = patientAppts.filter((a) => a.status === 'Realizada');
  const completedApptDates = new Set(completedAppts.map((a) => a.date));

  const extraEvolutions = evolutions.filter((e) => !completedApptDates.has(e.date));
  const completedSessions = completedAppts.length + extraEvolutions.length;
  const pendingSessions = Math.max(0, safePlanTotal - completedSessions);

  const [y, m, d] = referenceIso.split('-').map(Number);
  const refUtc = new Date(Date.UTC(y, m - 1, d));
  const mondayOffset = (refUtc.getUTCDay() + 6) % 7; // 0 = Mon .. 6 = Sun
  const weekStartIso = addDaysIso(referenceIso, -mondayOffset);
  const weekEndIso = addDaysIso(weekStartIso, 6);

  const weeklyCompletedAppts = completedAppts.filter(
    (a) => a.date >= weekStartIso && a.date <= weekEndIso,
  );
  const weeklyCompletedApptDates = new Set(weeklyCompletedAppts.map((a) => a.date));
  const extraWeeklyEvolutions = evolutions.filter(
    (e) => e.date >= weekStartIso && e.date <= weekEndIso && !weeklyCompletedApptDates.has(e.date),
  );
  const weeklyCompletedSessions = weeklyCompletedAppts.length + extraWeeklyEvolutions.length;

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
  { id: 'cervical', label: 'Columna cervical' },
  { id: 'hombro-der', label: 'Hombro derecho' },
  { id: 'hombro-izq', label: 'Hombro izquierdo' },
  { id: 'espalda-alta', label: 'Espalda alta / Dorsal' },
  { id: 'lumbar', label: 'Columna lumbar' },
  { id: 'codo-der', label: 'Codo derecho' },
  { id: 'codo-izq', label: 'Codo izquierdo' },
  { id: 'muneca-der', label: 'Muñeca derecha' },
  { id: 'muneca-izq', label: 'Muñeca izquierda' },
  { id: 'cadera-der', label: 'Cadera derecha' },
  { id: 'cadera-izq', label: 'Cadera izquierda' },
  { id: 'rodilla-der', label: 'Rodilla derecha' },
  { id: 'rodilla-izq', label: 'Rodilla izquierda' },
  { id: 'tobillo-der', label: 'Tobillo derecho' },
  { id: 'tobillo-izq', label: 'Tobillo izquierdo' },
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
    case 'cadera-bilateral':
      return ['cadera-der', 'cadera-izq'];
    case 'rodilla-bilateral':
      return ['rodilla-der', 'rodilla-izq'];
    case 'tobillo-bilateral':
      return ['tobillo-der', 'tobillo-izq'];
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

  const isBilateral = /\bbilateral\b|\bamb[oa]s\b|\brodillas\b|\bhombros\b|\btobillos\b|\bcaderas\b/.test(combined);
  const isLeft = /\bizquierd[oa]?\b|\bizq\b/.test(combined);
  const isRight = /\bderech[oa]?\b|\bder\b/.test(combined);

  const pickSide = (defaultSide: 'der' | 'izq' = 'der'): 'der' | 'izq' | 'bilateral' => {
    if (isBilateral) return 'bilateral';
    if (isLeft && !isRight) return 'izq';
    if (isRight && !isLeft) return 'der';
    return defaultSide;
  };

  if (/cervical|cuello|torticolis|latigazo/.test(combined)) {
    return { zoneId: 'cervical', label: 'Columna cervical' };
  }

  if (/lumbar|lumbalgia|lumbociatica|ciatica|espalda baja|disco l[1-5]|sacro/.test(combined)) {
    return { zoneId: 'lumbar', label: 'Columna lumbar' };
  }

  if (/dorsal|toracic|escapul|espalda alta|cifosis/.test(combined)) {
    return { zoneId: 'espalda-alta', label: 'Espalda alta / Dorsal' };
  }

  if (/rodilla|lca|ligamento cruzado|menisc|rotul|patel|cuadriceps|condromalacia/.test(combined)) {
    const side = pickSide('der');
    if (side === 'bilateral') return { zoneId: 'rodilla-bilateral', label: 'Ambas rodillas' };
    return side === 'izq'
      ? { zoneId: 'rodilla-izq', label: 'Rodilla izquierda' }
      : { zoneId: 'rodilla-der', label: 'Rodilla derecha' };
  }

  if (/hombro|manguito|supraespinoso|subacromial|clavicula|glenohumeral|deltoides/.test(combined)) {
    const side = pickSide('der');
    if (side === 'bilateral') return { zoneId: 'hombro-bilateral', label: 'Ambos hombros' };
    return side === 'izq'
      ? { zoneId: 'hombro-izq', label: 'Hombro izquierdo' }
      : { zoneId: 'hombro-der', label: 'Hombro derecho' };
  }

  if (/tobillo|pie|esguince|lpaa|aquil|plantar|fascitis|perone|talocrural/.test(combined)) {
    const side = pickSide('der');
    if (side === 'bilateral') return { zoneId: 'tobillo-bilateral', label: 'Ambos tobillos' };
    return side === 'izq'
      ? { zoneId: 'tobillo-izq', label: 'Tobillo izquierdo' }
      : { zoneId: 'tobillo-der', label: 'Tobillo derecho' };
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

  if (/muneca|mano|tunel carpiano|carpo|dedo|pulgar/.test(combined)) {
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
}

/**
 * Resolves the active illuminated zones for a patient's silhouette.
 * Respects explicit multi-zone selection (including an intentionally cleared `[]`),
 * and falls back to diagnosis/affectedArea detection with bilateral expansion for legacy records.
 */
export function resolvePatientTreatmentZones(
  patient: {
    affectedAreas?: SelectableZoneId[];
    affectedArea?: string;
    diagnosis: string;
  },
  romJointLabel?: string,
): ResolvedTreatmentZones {
  if (Array.isArray(patient.affectedAreas)) {
    const zoneIds = sanitizeAffectedAreas(patient.affectedAreas);
    return {
      zoneIds,
      labels: zoneIds.map(getSelectableZoneLabel),
    };
  }
  const detected = detectTreatmentZone(patient.diagnosis, patient.affectedArea, romJointLabel);
  const zoneIds = expandAnatomicalZoneToSelectable(detected.zoneId);
  return {
    zoneIds,
    labels: zoneIds.map(getSelectableZoneLabel),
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

  const blockedByDate = getBlockedSessionDatesForPatient(appointments, patientId);
  const blockedDatesSet = new Set(blockedByDate.keys());
  const activeExercises = exercises.filter((ex) => ex.active);

  const plan: PatientWeeklyDayPlan[] = [];

  for (let i = 0; i < 7; i += 1) {
    const iso = addDaysIso(mondayIso, i);
    const kineAppt = blockedByDate.get(iso)?.[0] ?? null;
    const hasKineSession = kineAppt !== null;

    let scheduledHomeCount = 0;
    let scheduledGymCount = 0;
    const scheduledExerciseTitles: string[] = [];

    if (!hasKineSession) {
      for (const ex of activeExercises) {
        const cleanDates = sanitizeScheduledDates(ex.scheduledDates, blockedDatesSet);
        if (cleanDates.includes(iso)) {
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




