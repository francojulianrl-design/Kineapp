export type RehabPhase = 'Aguda' | 'Subaguda' | 'Readaptación' | 'Alta';
export type PatientStatus = 'Activo' | 'Seguimiento' | 'Alta';
export type ExerciseLocation = 'Casa' | 'Gimnasio' | 'Ambos';
export type WorkoutLocation = 'Casa' | 'Gimnasio';
export type EvaluationType = 'Inicial' | 'Reevaluación' | 'Alta';
export type DayShort = 'Lun' | 'Mar' | 'Mié' | 'Jue' | 'Vie' | 'Sáb' | 'Dom';
export type AppRole = 'kinesiologist' | 'patient';
export type DataMode = 'gateway' | 'cloud';

export type HealthInsurance = 'Fonasa' | 'Isapre' | 'Particular';
export type PatientSex = 'Hombre' | 'Mujer';

export type SelectableZoneId =
  | 'cabeza'
  | 'cervical'
  | 'espalda-alta'
  | 'lumbar'
  | 'hombro-der'
  | 'hombro-izq'
  | 'brazo-der'
  | 'brazo-izq'
  | 'codo-der'
  | 'codo-izq'
  | 'antebrazo-der'
  | 'antebrazo-izq'
  | 'muneca-der'
  | 'muneca-izq'
  | 'mano-der'
  | 'mano-izq'
  | 'cadera-der'
  | 'cadera-izq'
  | 'muslo-der'
  | 'muslo-izq'
  | 'rodilla-der'
  | 'rodilla-izq'
  | 'pantorrilla-der'
  | 'pantorrilla-izq'
  | 'tobillo-der'
  | 'tobillo-izq'
  | 'pie-der'
  | 'pie-izq';

export type AnatomicalZoneId =
  | SelectableZoneId
  | 'hombro-bilateral'
  | 'brazo-bilateral'
  | 'antebrazo-bilateral'
  | 'mano-bilateral'
  | 'cadera-bilateral'
  | 'muslo-bilateral'
  | 'rodilla-bilateral'
  | 'pantorrilla-bilateral'
  | 'tobillo-bilateral'
  | 'pie-bilateral';

export type AnatomicalAspect = 'Anterior' | 'Posterior' | 'Lateral' | 'Medial';

export type AffectedStructureType =
  | 'Músculo'
  | 'Articulación'
  | 'Hueso'
  | 'Tendón / Ligamento'
  | 'Mixto';

export interface TreatmentZoneDetail {
  zoneId: SelectableZoneId;
  aspect: AnatomicalAspect;
  structureType?: AffectedStructureType;
  structures?: string; // Free-text muscles, joints, bones, tendons/ligaments (<= 240 chars)
}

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
  affectedZoneDetails?: TreatmentZoneDetail[];
  phase: RehabPhase;
  status: PatientStatus;
  goals: string;
  planTotalSessions?: number; // Default 10 (Chilean standard medical order cycle)
  weeklyTargetSessions?: number; // Default 3 (e.g. 2, 3, or 5 sessions/week)
  accessCode: string;
  createdAt: string;
  updatedAt: string;
}

export type ExerciseScheduleMode = 'dates' | 'daily';
export type RoutineTimeOfDay = 'Mañana' | 'Tarde' | 'Noche' | 'Libre';

export interface ExerciseVideoAttachment {
  id: string;
  label?: string; // optional title/angle e.g. "Vista frontal", "Con banda" (<= 80 chars)
  videoUrl?: string; // optional external HTTPS video URL (YouTube, Drive, Vimeo, Dropbox, direct MP4)
  videoId?: string; // optional cloud-synced MP4 video ID (patients/{patientId}/jumpVideos/{videoId})
  videoName?: string; // original MP4 filename or label (<= 140 chars)
}

export interface SavedRoutineExerciseItem {
  title: string;
  category: string;
  sets: number;
  reps: string;
  restSeconds: number;
  load?: string;
  tips: string;
  caution?: string;
  videos?: ExerciseVideoAttachment[];
}

export interface SavedRoutineTemplate {
  id: string;
  kinesiologistId: string;
  sourcePatientId?: string; // original patient whose cloud MP4 videoIds are referenced (enables cross-patient cloning)
  title: string;
  location: ExerciseLocation;
  timeOfDay?: RoutineTimeOfDay;
  scheduleMode?: ExerciseScheduleMode;
  routineVideoUrl?: string;
  routineVideoId?: string;
  routineVideoName?: string;
  exercises: SavedRoutineExerciseItem[];
  createdAt: string;
  updatedAt: string;
}

export interface PrescribedExercise {
  id: string;
  patientId: string;
  kinesiologistId: string;
  routineId?: string;
  routineTitle?: string;
  routineOrder?: number;
  timeOfDay?: RoutineTimeOfDay;
  scheduleMode?: ExerciseScheduleMode;
  dailyStartDate?: string; // YYYY-MM-DD when scheduleMode === 'daily'
  routineVideoUrl?: string; // optional external HTTPS video URL for the whole routine
  routineVideoId?: string; // optional cloud-synced MP4 video ID for the whole routine
  routineVideoName?: string;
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
  videoUrl?: string; // primary/legacy external HTTPS video URL (YouTube, Drive, Vimeo, Dropbox, direct MP4)
  videoId?: string; // primary/legacy cloud-synced MP4 video ID (patients/{patientId}/jumpVideos/{videoId})
  videoName?: string;
  videos?: ExerciseVideoAttachment[]; // ordered list of up to 10 videos (external links and/or cloud MP4s) per exercise
  scheduledDates?: string[]; // ISO dates YYYY-MM-DD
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
  workDurationMinutes?: number; // 5-240 min (used with RPE for Foster sRPE internal load in UA)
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

export type JumpProtocolStance = 'bipodal' | 'unipodal';
export type JumpProtocolModality = 'single' | 'repeated3' | 'drop1' | 'drop3';
export type JumpProtocolArms = 'hips' | 'free';

export type JumpProtocolId =
  | 'sj_hip'
  | 'cmj_hip'
  | 'cmj_free'
  | 'rj3_hip'
  | 'rj3_free'
  | 'dj_hip'
  | 'dj_free'
  | 'dj3_hip'
  | 'dj3_free'
  | 'sl_cmj_hip'
  | 'sl_cmj_free'
  | 'sl_rj3_hip'
  | 'sl_rj3_free'
  | 'sl_dj_hip'
  | 'sl_dj_free'
  | 'sl_dj3_hip'
  | 'sl_dj3_free';

export interface JumpSeriesData {
  jump1Cm?: number;
  jump1FlightMs?: number;
  jump2Cm?: number;
  jump2FlightMs?: number;
  jump3Cm?: number;
  jump3FlightMs?: number;
  contactTimeMs?: number; // avg or single contact time in ms (80-1000)
}

export interface JumpProtocolData {
  bipodal?: JumpSeriesData;
  left?: JumpSeriesData;
  right?: JumpSeriesData;
  dropHeightCm?: number; // height of drop box in cm (5-100) for Drop Jump protocols
  videoId?: string; // IndexedDB local MP4 video key
  videoUrl?: string; // optional external HTTPS MP4 URL
  videoName?: string; // original MP4 filename or label
}

export interface JumpAssessmentRecord {
  id: string;
  patientId: string;
  kinesiologistId: string;
  date: string; // YYYY-MM-DD
  // Complete 16-protocol battery (Bipodal + Unipodal, 1/3 jumps, ground/drop height, hips/free arms + MP4 video)
  protocols?: Partial<Record<JumpProtocolId, JumpProtocolData>>;
  // Legacy & summary mirror fields for quick trends and backwards compatibility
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

export interface WellnessScores {
  sleep: number; // 1-5
  fatigue: number; // 1-5
  soreness: number; // 1-5
  stress: number; // 1-5
  mood: number; // 1-5
}

export interface DailyCheckIn {
  id: string; // chk-YYYY-MM-DD
  patientId: string;
  authorUid: string;
  date: string; // YYYY-MM-DD
  wellness?: WellnessScores;
  wellnessTotal?: number; // 5-25
  rpe?: number; // 1-10 (Borg CR-10)
  waterMl: number; // 0-10000
  waterGoalMl: number; // 1000-6000
  createdAt: string;
  updatedAt: string;
}

export interface ClinicalDataset {
  patients: Patient[];
  appointments: Appointment[];
  routineTemplates: SavedRoutineTemplate[];
  exercises: Record<string, PrescribedExercise[]>;
  evolutions: Record<string, ClinicalEvolution[]>;
  evaluations: Record<string, ClinicalEvaluation[]>;
  bodyCompositions: Record<string, BodyCompositionRecord[]>;
  jumpAssessments: Record<string, JumpAssessmentRecord[]>;
  workoutLogs: Record<string, WorkoutLog[]>;
  reminders: Record<string, DailyReminder[]>;
  dailyCheckIns: Record<string, DailyCheckIn[]>;
}
