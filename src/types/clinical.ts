export type RehabPhase = 'Aguda' | 'Subaguda' | 'Readaptación' | 'Alta';
export type PatientStatus = 'Activo' | 'Seguimiento' | 'Alta';
export type ExerciseLocation = 'Casa' | 'Gimnasio' | 'Ambos';
export type WorkoutLocation = 'Casa' | 'Gimnasio';
export type EvaluationType = 'Inicial' | 'Reevaluación' | 'Alta';
export type DayShort = 'Lun' | 'Mar' | 'Mié' | 'Jue' | 'Vie' | 'Sáb' | 'Dom';
export type AppRole = 'kinesiologist' | 'patient';
export type DataMode = 'gateway' | 'demo' | 'cloud';

export type HealthInsurance = 'Fonasa' | 'Isapre' | 'Particular';
export type PatientSex = 'Hombre' | 'Mujer';

export type SelectableZoneId =
  | 'cervical'
  | 'hombro-der'
  | 'hombro-izq'
  | 'espalda-alta'
  | 'lumbar'
  | 'codo-der'
  | 'codo-izq'
  | 'muneca-der'
  | 'muneca-izq'
  | 'cadera-der'
  | 'cadera-izq'
  | 'rodilla-der'
  | 'rodilla-izq'
  | 'tobillo-der'
  | 'tobillo-izq';

export type AnatomicalZoneId =
  | SelectableZoneId
  | 'hombro-bilateral'
  | 'cadera-bilateral'
  | 'rodilla-bilateral'
  | 'tobillo-bilateral';

export interface Patient {
  id: string;
  kinesiologistId: string;
  kinesiologistName: string;
  patientUid?: string;
  patientEmail: string;
  fullName: string;
  documentId: string;
  birthDate: string; // YYYY-MM-DD
  age: number;
  sex?: PatientSex;
  healthInsurance: HealthInsurance;
  phone?: string;
  weightKg?: number;
  heightCm?: number;
  medicalDiagnosis?: string;
  diagnosis: string;
  affectedArea?: string;
  affectedAreas?: SelectableZoneId[];
  phase: RehabPhase;
  status: PatientStatus;
  goals: string;
  planTotalSessions?: number; // Default 10 (Chilean standard medical order cycle)
  weeklyTargetSessions?: number; // Default 3 (e.g. 2, 3, or 5 sessions/week)
  accessCode: string;
  createdAt: string;
  updatedAt: string;
}

export interface PrescribedExercise {
  id: string;
  patientId: string;
  kinesiologistId: string;
  title: string;
  location: ExerciseLocation;
  category: string;
  sets: number;
  reps: string;
  restSeconds: number;
  load?: string;
  frequency: string;
  tips: string;
  caution?: string;
  scheduledDates?: string[]; // ISO dates YYYY-MM-DD (blocked on scheduled kine session days)
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SessionExerciseEntry {
  id: string;
  name: string;
  sets?: string;
  reps?: string;
  load?: string;
  notes?: string;
}

export interface ClinicalEvolution {
  id: string;
  patientId: string;
  kinesiologistId: string;
  date: string; // YYYY-MM-DD
  sessionNumber: number;
  modality?: AppointmentModality;
  painEva: number; // 0-10
  therapiesUsed?: string[];
  exercisesPerformed?: SessionExerciseEntry[];
  mobilityNotes: string;
  treatmentPerformed: string;
  nextPlan?: string;
  createdAt: string;
}

export type PainCharacter =
  | 'Punzante'
  | 'Quemante'
  | 'Urente'
  | 'Sordo'
  | 'Opresivo'
  | 'Eléctrico';

export interface EvaluationAnamnesis {
  medicalDiagnosis?: string;
  chiefComplaint?: string;
  presentIllness?: string;
  morbidHistory?: string;
  surgicalTraumaHistory?: string;
  medications?: string;
  habits?: string;
  psychosocialContext?: string;
}

export interface EvaluationPainAssessment {
  painWorstEva?: number; // 0-10
  locationRadiation?: string;
  character?: PainCharacter[];
  behavior24h?: string;
  aggravatingFactors?: string;
  relievingFactors?: string;
}

export interface EvaluationPhysicalExam {
  vitalPA?: string;
  vitalFC?: string;
  vitalFR?: string;
  vitalSpO2?: string;
  generalState?: string;
  posture?: string;
  volumeTrophism?: string;
  localTemperature?: string;
  softTissues?: string;
  edemaMeasurement?: string;
}

export type MuscleSide = 'Derecho' | 'Izquierdo' | 'Bilateral';

export interface RomJointEntry {
  id: string;
  jointLabel: string;
  activeDegrees: number;
  passiveDegrees?: number;
  contralateralDegrees?: number;
  endFeel?: string;
}

export interface MuscleStrengthEntry {
  id: string;
  muscle: string;
  side: MuscleSide;
  daniels: number;
  dynamometry?: string;
}

export interface EvaluationNeuroMsk {
  romPassiveDegrees?: number;
  romContralateralDegrees?: number;
  endFeel?: string;
  romEntries?: RomJointEntry[];
  strengthNotes?: string;
  strengthEntries?: MuscleStrengthEntry[];
  flexibility?: string;
  neuroSensitivity?: string;
  neuroReflexes?: string;
  neuroToneAshworth?: string;
  specialTests?: string;
  gaitAnalysis?: string;
  functionalNotes?: string;
}

export interface EvaluationBodyComposition {
  // Peso y estructura general
  weightKg?: number;
  heightCm?: number;
  fatFreeMassKg?: number;
  bodyScore?: number; // 0-100
  // Grasa
  bodyFatPercent?: number;
  totalFatMassKg?: number;
  visceralFatLevel?: number;
  // Músculo y proteínas
  muscleMassKg?: number;
  musclePercent?: number;
  skeletalMuscleMassKg?: number;
  proteinMassKg?: number;
  proteinPercent?: number;
  // Hidratación
  bodyWaterKg?: number;
  bodyWaterPercent?: number;
  // Hueso
  boneMineralMassKg?: number;
  boneMineralPercent?: number;
  notes?: string;
}

export interface ClinicalEvaluation {
  id: string;
  patientId: string;
  kinesiologistId: string;
  date: string; // YYYY-MM-DD
  type: EvaluationType;
  painRestEva: number; // 0-10
  painMovementEva: number; // 0-10
  romDegrees: number; // 0-360 (ROM Activo)
  romJointLabel: string;
  strengthDaniels: number; // 0-5
  functionalTestName: string;
  functionalScore: number; // 0-100
  clinicalSummary: string;
  anamnesis?: EvaluationAnamnesis;
  painAssessment?: EvaluationPainAssessment;
  physicalExam?: EvaluationPhysicalExam;
  neuroMsk?: EvaluationNeuroMsk;
  bodyComposition?: EvaluationBodyComposition;
  createdAt: string;
}

export interface BodyCompositionRecord {
  id: string;
  patientId: string;
  kinesiologistId: string;
  date: string; // YYYY-MM-DD
  // Peso y estructura general
  weightKg: number;
  heightCm?: number;
  fatFreeMassKg?: number;
  bodyScore?: number; // 0-100
  // Grasa
  bodyFatPercent?: number;
  totalFatMassKg?: number;
  visceralFatLevel?: number;
  // Músculo y proteínas
  muscleMassKg?: number;
  musclePercent?: number;
  skeletalMuscleMassKg?: number;
  proteinMassKg?: number;
  proteinPercent?: number;
  // Hidratación
  bodyWaterKg?: number;
  bodyWaterPercent?: number;
  // Hueso
  boneMineralMassKg?: number;
  boneMineralPercent?: number;
  notes?: string;
  createdAt: string;
}

export interface WorkoutLog {
  id: string;
  patientId: string;
  exerciseId: string;
  exerciseTitle: string;
  authorUid: string;
  date: string; // YYYY-MM-DD
  location: WorkoutLocation;
  painEva: number; // 0-10
  rpe: number; // 1-10
  completedSets: number;
  notes?: string;
  createdAt: string;
}

export interface DailyReminder {
  id: string;
  patientId: string;
  createdByUid: string;
  title: string;
  time: string; // HH:MM
  days: DayShort[];
  location: ExerciseLocation;
  message?: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExerciseTemplate {
  id: string;
  title: string;
  category: string;
  location: ExerciseLocation;
  sets: number;
  reps: string;
  restSeconds: number;
  load: string;
  frequency: string;
  tips: string;
  caution: string;
}

export type AppointmentSessionType = 'Evaluación' | 'Sesión Kinésica' | 'Reevaluación' | 'Control';
export type AppointmentModality = 'Consulta' | 'Domicilio' | 'Online';
export type AppointmentStatus = 'Confirmada' | 'Pendiente' | 'Realizada' | 'Cancelada';

export interface Appointment {
  id: string;
  kinesiologistId: string;
  patientId: string;
  patientName: string;
  patientEmail: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  durationMinutes: number;
  sessionType: AppointmentSessionType;
  modality: AppointmentModality;
  status: AppointmentStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClinicalDataset {
  patients: Patient[];
  appointments: Appointment[];
  exercises: Record<string, PrescribedExercise[]>;
  evolutions: Record<string, ClinicalEvolution[]>;
  evaluations: Record<string, ClinicalEvaluation[]>;
  bodyCompositions: Record<string, BodyCompositionRecord[]>;
  workoutLogs: Record<string, WorkoutLog[]>;
  reminders: Record<string, DailyReminder[]>;
}
