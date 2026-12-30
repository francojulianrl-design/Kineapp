import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  browserPopupRedirectResolver,
  getRedirectResult,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  detectBrowserEnvironment,
  type BrowserEnvironmentInfo,
} from '../utils/pwaInstallStore';
import {
  buildPatientDiagnosisSyncPatch,
  calculateWaterGoalMl,
  calculateWellnessTotal,
  canUserSwitchRole,
  extractUniqueZoneIdsFromDetails,
  formatTreatmentZoneDetailsSummary,
  generateAccessCode,
  isKinesiologistEmail,
  normalizeEmailAddress,
  normalizeRoutineTimeOfDay,
  resolveRoleForAuthenticatedEmail,
  sanitizeAffectedAreas,
  sanitizeExerciseVideos,
  sanitizeJumpProtocols,
  sanitizeSavedRoutineExercises,
  sanitizeTreatmentZoneDetails,
} from '../utils/clinicalMath';
import {
  clearAllJumpVideos,
  cloneCloudJumpVideo,
  deleteAllCloudJumpVideosForPatient,
  deleteCloudJumpVideo,
  deleteJumpVideo,
} from '../utils/jumpVideoStorage';
import {
  derivePatientAccessPassKey,
  normalizePatientAccessCode,
  normalizePatientDocumentId,
} from '../utils/patientAccess';
import type {
  AppRole,
  Appointment,
  BodyCompositionRecord,
  ClinicalDataset,
  ClinicalEvaluation,
  ClinicalEvolution,
  DailyCheckIn,
  DailyReminder,
  DataMode,
  ExerciseLocation,
  ExerciseScheduleMode,
  ExerciseVideoAttachment,
  JumpAssessmentRecord,
  Patient,
  PrescribedExercise,
  RoutineTimeOfDay,
  SavedRoutineExerciseItem,
  SavedRoutineTemplate,
  WellnessScores,
  WorkoutLog,
} from '../types/clinical';

const EMPTY_DATASET: ClinicalDataset = {
  patients: [],
  appointments: [],
  routineTemplates: [],
  exercises: {},
  evolutions: {},
  evaluations: {},
  bodyCompositions: {},
  jumpAssessments: {},
  workoutLogs: {},
  reminders: {},
  dailyCheckIns: {},
};

const PATIENT_SUBCOLLECTIONS = [
  'exercises',
  'evolutions',
  'evaluations',
  'bodyCompositions',
  'jumpAssessments',
  'workoutLogs',
  'reminders',
  'dailyCheckIns',
] as const;

function clearLegacyLocalStorageKeys() {
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith('franco_rlopez_kine_')) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
}

function extractFirebaseAuthCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string') {
    return (err as { code: string }).code;
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const match = msg.match(/\((auth\/[a-z0-9-]+)\)/i) ?? msg.match(/(auth\/[a-z0-9-]+)/i);
  return match ? match[1].toLowerCase() : '';
}

function formatGoogleAuthError(err: unknown, env: BrowserEnvironmentInfo): string {
  const code = extractFirebaseAuthCode(err);
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Se cerró la ventana de Google antes de completar el ingreso. Vuelve a intentarlo.';
    case 'auth/unauthorized-domain':
      return `El dominio "${host}" no está autorizado en Firebase Auth. Agrégalo en Firebase Console → Authentication → Settings → Dominios autorizados, o abre la app desde el enlace oficial.`;
    case 'auth/popup-blocked':
      return env.isInIframe
        ? 'El navegador bloqueó la ventana de Google dentro de la vista previa. Abre la app en una pestaña nueva e intenta nuevamente.'
        : `Tu navegador bloqueó la ventana emergente de Google. Haz clic en el ícono de ventana bloqueada en la barra de direcciones (arriba a la derecha), permite las ventanas emergentes para ${host || 'este sitio'} y vuelve a intentarlo.`;
    case 'auth/operation-not-supported-in-this-environment':
    case 'auth/web-storage-unsupported':
      return `Este navegador restringe las cookies o el almacenamiento necesarios para Google. Desactiva el bloqueo estricto de rastreadores/cookies de terceros para este sitio o ábrelo en Google Chrome / Safari.`;
    case 'auth/network-request-failed':
      return 'Error de conexión con Google. Revisa tu conexión a internet e intenta nuevamente.';
    case 'auth/internal-error':
      return `Ocurrió un error temporal con la ventana de Google. Intenta abrir la app directamente en ${env.isIOS ? 'Safari' : 'Google Chrome'}.`;
    default:
      return code
        ? `No se pudo iniciar sesión con Google (${code}). Prueba abriendo la app directamente en ${env.isIOS ? 'Safari' : 'Google Chrome'} o ingresa con RUT y Código.`
        : `No se pudo iniciar sesión con Google. Abre la app directamente en ${env.isIOS ? 'Safari' : 'Google Chrome'} o usa el acceso con RUT y Código.`;
  }
}

function stripUndefinedEntries<T extends object>(
  obj: T | undefined,
): Record<string, unknown> | undefined {
  if (!obj) return undefined;
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (typeof v === 'string') {
      const trimmed = v.trim();
      if (trimmed.length > 0) cleaned[k] = trimmed;
    } else if (Array.isArray(v)) {
      const cleanArr = v
        .map((item) => {
          if (item && typeof item === 'object' && !Array.isArray(item)) {
            return stripUndefinedEntries(item as Record<string, unknown>);
          }
          return item;
        })
        .filter((item) => item !== undefined);
      if (cleanArr.length > 0) cleaned[k] = cleanArr;
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      cleaned[k] = v;
    }
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

function createId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

function timestampToIso(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (typeof value === 'string') return value;
  if (typeof (value as Timestamp)?.toDate === 'function') {
    return (value as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

function mapPatientDoc(id: string, raw: Record<string, unknown>): Patient {
  return {
    id,
    kinesiologistId: String(raw.kinesiologistId),
    kinesiologistName: String(raw.kinesiologistName),
    patientUid: typeof raw.patientUid === 'string' ? raw.patientUid : undefined,
    patientEmail: typeof raw.patientEmail === 'string' ? raw.patientEmail : '',
    fullName: String(raw.fullName),
    documentId: String(raw.documentId),
    birthDate: typeof raw.birthDate === 'string' ? raw.birthDate : '',
    age: Number(raw.age),
    sex: raw.sex === 'Hombre' || raw.sex === 'Mujer' ? raw.sex : undefined,
    weightKg:
      typeof raw.weightKg === 'number' && Number.isFinite(raw.weightKg)
        ? raw.weightKg
        : undefined,
    heightCm:
      typeof raw.heightCm === 'number' && Number.isFinite(raw.heightCm)
        ? raw.heightCm
        : undefined,
    healthInsurance: (raw.healthInsurance as Patient['healthInsurance']) ?? 'Particular',
    phone: typeof raw.phone === 'string' ? raw.phone : undefined,
    medicalDiagnosis:
      typeof raw.medicalDiagnosis === 'string' && raw.medicalDiagnosis.trim().length > 0
        ? raw.medicalDiagnosis
        : undefined,
    diagnosis: String(raw.diagnosis),
    affectedArea:
      typeof raw.affectedArea === 'string' && raw.affectedArea.trim().length > 0
        ? raw.affectedArea
        : undefined,
    affectedAreas: Array.isArray(raw.affectedAreas)
      ? sanitizeAffectedAreas(raw.affectedAreas)
      : undefined,
    affectedZoneDetails: Array.isArray(raw.affectedZoneDetails)
      ? sanitizeTreatmentZoneDetails(raw.affectedZoneDetails)
      : undefined,
    phase: raw.phase as Patient['phase'],
    status: raw.status as Patient['status'],
    goals: typeof raw.goals === 'string' ? raw.goals : '',
    planTotalSessions: typeof raw.planTotalSessions === 'number' ? raw.planTotalSessions : 10,
    weeklyTargetSessions:
      typeof raw.weeklyTargetSessions === 'number' ? raw.weeklyTargetSessions : 3,
    accessCode: String(raw.accessCode),
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

interface ClinicalStoreContextValue {
  mode: DataMode;
  role: AppRole;
  canSwitchRole: boolean;
  isKinesiologistAccount: boolean;
  isCodeLinkedSession: boolean;
  authReady: boolean;
  user: User | null;
  authError: string | null;
  clearAuthError: () => void;
  isLoadingCloud: boolean;
  patients: Patient[];
  appointments: Appointment[];
  routineTemplates: SavedRoutineTemplate[];
  selectedPatientId: string | null;
  setSelectedPatientId: (id: string | null) => void;
  setRole: (role: AppRole) => void;
  signInWithGoogle: () => Promise<void>;
  signInWithAccessCode: (documentId: string, accessCode: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  ensurePatientAccessPass: (patientId: string) => Promise<void>;
  regeneratePatientAccessCode: (patientId: string) => Promise<string>;
  wipeCloudDatabase: () => Promise<{ deletedPatients: number; deletedAppointments: number }>;
  getExercises: (patientId: string) => PrescribedExercise[];
  getEvolutions: (patientId: string) => ClinicalEvolution[];
  getEvaluations: (patientId: string) => ClinicalEvaluation[];
  getBodyCompositions: (patientId: string) => BodyCompositionRecord[];
  getJumpAssessments: (patientId: string) => JumpAssessmentRecord[];
  getWorkoutLogs: (patientId: string) => WorkoutLog[];
  getReminders: (patientId: string) => DailyReminder[];
  getDailyCheckIns: (patientId: string) => DailyCheckIn[];
  allExercisesByPatient: Record<string, PrescribedExercise[]>;
  allEvolutionsByPatient: Record<string, ClinicalEvolution[]>;
  allEvaluationsByPatient: Record<string, ClinicalEvaluation[]>;
  allBodyCompositionsByPatient: Record<string, BodyCompositionRecord[]>;
  allJumpAssessmentsByPatient: Record<string, JumpAssessmentRecord[]>;
  allWorkoutLogsByPatient: Record<string, WorkoutLog[]>;
  allRemindersByPatient: Record<string, DailyReminder[]>;
  allDailyCheckInsByPatient: Record<string, DailyCheckIn[]>;
  addPatient: (
    data: Omit<Patient, 'id' | 'kinesiologistId' | 'kinesiologistName' | 'createdAt' | 'updatedAt'>,
  ) => Promise<Patient>;
  updatePatient: (
    patientId: string,
    patch: Partial<Omit<Patient, 'id' | 'kinesiologistId' | 'createdAt' | 'updatedAt'>>,
  ) => Promise<void>;
  deletePatient: (patientId: string) => Promise<void>;
  addExercise: (
    patientId: string,
    data: Omit<PrescribedExercise, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<void>;
  updateExercise: (
    patientId: string,
    exerciseId: string,
    patch: Partial<Omit<PrescribedExercise, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt' | 'updatedAt'>>,
  ) => Promise<void>;
  deleteExercise: (patientId: string, exerciseId: string) => Promise<void>;
  addEvolution: (
    patientId: string,
    data: Omit<ClinicalEvolution, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>,
  ) => Promise<void>;
  updateEvolution: (
    patientId: string,
    evolutionId: string,
    patch: Partial<Omit<ClinicalEvolution, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>>,
  ) => Promise<void>;
  deleteEvolution: (patientId: string, evolutionId: string) => Promise<void>;
  addEvaluation: (
    patientId: string,
    data: Omit<ClinicalEvaluation, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>,
  ) => Promise<void>;
  updateEvaluation: (
    patientId: string,
    evaluationId: string,
    data: Omit<ClinicalEvaluation, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>,
  ) => Promise<void>;
  addBodyComposition: (
    patientId: string,
    data: Omit<BodyCompositionRecord, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>,
  ) => Promise<void>;
  deleteBodyComposition: (patientId: string, recordId: string) => Promise<void>;
  addJumpAssessment: (
    patientId: string,
    data: Omit<JumpAssessmentRecord, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>,
  ) => Promise<void>;
  deleteJumpAssessment: (patientId: string, recordId: string) => Promise<void>;
  logWorkout: (
    patientId: string,
    data: Omit<WorkoutLog, 'id' | 'patientId' | 'authorUid' | 'createdAt'>,
  ) => Promise<void>;
  addReminder: (
    patientId: string,
    data: Omit<DailyReminder, 'id' | 'patientId' | 'createdByUid' | 'createdAt' | 'updatedAt'>,
  ) => Promise<void>;
  toggleReminder: (patientId: string, reminderId: string, enabled: boolean) => Promise<void>;
  deleteReminder: (patientId: string, reminderId: string) => Promise<void>;
  addAppointment: (
    data: Omit<Appointment, 'id' | 'kinesiologistId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<Appointment>;
  updateAppointment: (
    appointmentId: string,
    patch: Partial<Omit<Appointment, 'id' | 'kinesiologistId' | 'patientId' | 'createdAt' | 'updatedAt'>>,
  ) => Promise<void>;
  deleteAppointment: (appointmentId: string) => Promise<void>;
  saveRoutineTemplate: (
    data: Omit<SavedRoutineTemplate, 'id' | 'kinesiologistId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<SavedRoutineTemplate>;
  deleteRoutineTemplate: (templateId: string) => Promise<void>;
  sendRoutineToPatient: (
    targetPatientId: string,
    input: {
      sourcePatientId?: string;
      routineTitle: string;
      location: ExerciseLocation;
      timeOfDay?: RoutineTimeOfDay;
      scheduleMode: ExerciseScheduleMode;
      scheduledDates?: string[];
      dailyStartDate?: string;
      routineVideoUrl?: string;
      routineVideoId?: string;
      routineVideoName?: string;
      exercises: SavedRoutineExerciseItem[];
    },
  ) => Promise<number>;
  upsertDailyCheckIn: (
    patientId: string,
    date: string,
    patch: {
      wellness?: WellnessScores;
      rpe?: number;
      waterMl?: number;
      waterGoalMl?: number;
    },
  ) => Promise<void>;
}

const ClinicalStoreContext = createContext<ClinicalStoreContextValue | null>(null);

export function ClinicalStoreProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<DataMode>('gateway');
  const [role, setRole] = useState<AppRole>('patient');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [linkedPatientId, setLinkedPatientId] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoadingCloud, setIsLoadingCloud] = useState(false);
  const [cloudData, setCloudData] = useState<ClinicalDataset>(EMPTY_DATASET);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);

  // Clean out any legacy local demo cache from previous builds
  useEffect(() => {
    clearLegacyLocalStorageKeys();
  }, []);

  // Handle pending Google OAuth redirect result (if same-origin redirect was used)
  useEffect(() => {
    let active = true;
    const env = detectBrowserEnvironment();
    let hadPendingRedirect = false;
    try {
      const ts = window.sessionStorage.getItem('mykine_google_redirect_ts');
      if (ts && Date.now() - Number(ts) < 5 * 60 * 1000) {
        hadPendingRedirect = true;
      }
      window.sessionStorage.removeItem('mykine_google_redirect_ts');
    } catch {
      // Ignore storage access errors
    }

    getRedirectResult(auth, browserPopupRedirectResolver)
      .then((res) => {
        if (!active) return;
        if (res?.user) {
          setUser(res.user);
          setLinkedPatientId(null);
          setRole(resolveRoleForAuthenticatedEmail(res.user.email));
          setMode('cloud');
          setAuthReady(true);
        } else if (hadPendingRedirect && !auth.currentUser) {
          setAuthError(
            'Tu navegador bloqueó la sesión al volver desde Google (cookies de terceros bloqueadas). Permite las ventanas emergentes para este sitio y vuelve a tocar "Ingresar con Google".',
          );
        }
      })
      .catch((err) => {
        if (!active) return;
        setAuthError(formatGoogleAuthError(err, env));
      });
    return () => {
      active = false;
    };
  }, []);

  // Persistent Auth Readiness Gate: restores both Google sessions and RUT+Código sessions seamlessly
  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!active) return;
      setUser(firebaseUser);

      if (!firebaseUser) {
        setLinkedPatientId(null);
        setSelectedPatientId(null);
        setCloudData(EMPTY_DATASET);
        setMode('gateway');
        setAuthReady(true);
        return;
      }

      if (firebaseUser.isAnonymous || !firebaseUser.email) {
        try {
          const linkSnap = await getDoc(doc(db, 'patientLinks', firebaseUser.uid));
          if (!active) return;
          if (linkSnap.exists()) {
            const linkData = linkSnap.data();
            const pid = typeof linkData.patientId === 'string' ? linkData.patientId : null;
            if (pid) {
              setLinkedPatientId(pid);
              setSelectedPatientId(pid);
              setRole('patient');
              setMode('cloud');
              setAuthReady(true);
              return;
            }
          }
          // Anonymous user without an active patient link (e.g., mid signInWithAccessCode flow)
          setLinkedPatientId(null);
          setAuthReady(true);
        } catch {
          if (!active) return;
          setLinkedPatientId(null);
          setMode('gateway');
          setAuthReady(true);
        }
        return;
      }

      setLinkedPatientId(null);
      setRole(resolveRoleForAuthenticatedEmail(firebaseUser.email));
      setMode('cloud');
      setAuthReady(true);
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const uid = user?.uid ?? null;
  const normalizedUserEmail = normalizeEmailAddress(user?.email);
  const isKinesiologistAccount = useMemo(
    () => Boolean(user && !user.isAnonymous && isKinesiologistEmail(user.email)),
    [user],
  );
  const isCodeLinkedSession = Boolean(user?.isAnonymous && linkedPatientId);
  const canSwitchRole = useMemo(
    () => Boolean(isKinesiologistAccount && canUserSwitchRole(mode, user?.email)),
    [isKinesiologistAccount, mode, user?.email],
  );

  const handleSetRole = useCallback(
    (nextRole: AppRole) => {
      if (!isKinesiologistAccount && nextRole === 'kinesiologist') {
        setRole('patient');
        return;
      }
      setRole(nextRole);
    },
    [isKinesiologistAccount],
  );

  const clearAuthError = useCallback(() => setAuthError(null), []);

  // Firestore live listener for patients
  useEffect(() => {
    if (mode !== 'cloud' || !authReady || !uid) return;

    // Code-linked patient (anonymous auth): single-doc get on their own dossier
    if (linkedPatientId) {
      setIsLoadingCloud(true);
      const patientDocRef = doc(db, 'patients', linkedPatientId);
      const unsub = onSnapshot(
        patientDocRef,
        (docSnap) => {
          if (!docSnap.exists()) {
            setCloudData((prev) => ({ ...prev, patients: [] }));
            setSelectedPatientId(null);
            setIsLoadingCloud(false);
            return;
          }
          const mapped = mapPatientDoc(docSnap.id, docSnap.data() as Record<string, unknown>);
          setCloudData((prev) => ({ ...prev, patients: [mapped] }));
          setSelectedPatientId(mapped.id);
          setIsLoadingCloud(false);
        },
        (err) => {
          setIsLoadingCloud(false);
          const message = err instanceof Error ? err.message : '';
          if (message.includes('permission-denied')) {
            setAuthError(
              'Tu código de acceso fue actualizado o revocado. Solicita el nuevo código a tu kinesiólogo.',
            );
            void firebaseSignOut(auth);
            return;
          }
          handleFirestoreError(err, OperationType.GET, `patients/${linkedPatientId}`);
        },
      );
      return unsub;
    }

    if (!isKinesiologistAccount && !normalizedUserEmail) return;

    setIsLoadingCloud(true);
    const patientsRef = collection(db, 'patients');
    const q = isKinesiologistAccount
      ? query(patientsRef, where('kinesiologistId', '==', uid), limit(100))
      : query(patientsRef, where('patientEmail', '==', normalizedUserEmail), limit(10));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: Patient[] = snapshot.docs.map((d) =>
          mapPatientDoc(d.id, d.data() as Record<string, unknown>),
        );
        setCloudData((prev) => ({ ...prev, patients: list }));
        setSelectedPatientId((current) => {
          if (current && list.some((p) => p.id === current)) return current;
          return list[0]?.id ?? null;
        });
        setIsLoadingCloud(false);
      },
      (err) => {
        setIsLoadingCloud(false);
        handleFirestoreError(err, OperationType.LIST, 'patients');
      },
    );

    return unsubscribe;
  }, [mode, authReady, uid, linkedPatientId, normalizedUserEmail, isKinesiologistAccount]);

  // Firestore live listener for scheduled appointments
  useEffect(() => {
    if (mode !== 'cloud' || !authReady || !uid) return;
    if (!isKinesiologistAccount && !linkedPatientId && !normalizedUserEmail) return;

    const appointmentsRef = collection(db, 'appointments');
    const q = isKinesiologistAccount
      ? query(appointmentsRef, where('kinesiologistId', '==', uid), limit(150))
      : linkedPatientId
        ? query(appointmentsRef, where('patientId', '==', linkedPatientId), limit(30))
        : query(appointmentsRef, where('patientEmail', '==', normalizedUserEmail), limit(30));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: Appointment[] = snapshot.docs.map((d) => {
          const raw = d.data();
          return {
            id: d.id,
            kinesiologistId: String(raw.kinesiologistId),
            patientId: String(raw.patientId),
            patientName: String(raw.patientName),
            patientEmail: String(raw.patientEmail ?? ''),
            date: String(raw.date),
            time: String(raw.time),
            durationMinutes: Number(raw.durationMinutes),
            sessionType: raw.sessionType as Appointment['sessionType'],
            modality: raw.modality as Appointment['modality'],
            status: raw.status as Appointment['status'],
            notes: raw.notes ? String(raw.notes) : undefined,
            createdAt: timestampToIso(raw.createdAt),
            updatedAt: timestampToIso(raw.updatedAt),
          };
        });
        setCloudData((prev) => ({ ...prev, appointments: list }));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'appointments');
      },
    );

    return unsubscribe;
  }, [mode, authReady, uid, linkedPatientId, normalizedUserEmail, isKinesiologistAccount]);

  // Firestore live listener for kinesiologist's saved reusable routine templates
  useEffect(() => {
    if (mode !== 'cloud' || !authReady || !uid || !isKinesiologistAccount) {
      setCloudData((prev) =>
        prev.routineTemplates.length > 0 ? { ...prev, routineTemplates: [] } : prev,
      );
      return;
    }

    const q = query(
      collection(db, 'routineTemplates'),
      where('kinesiologistId', '==', uid),
      limit(100),
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: SavedRoutineTemplate[] = snapshot.docs
          .map((d) => {
            const raw = d.data();
            return {
              id: d.id,
              kinesiologistId: String(raw.kinesiologistId),
              sourcePatientId: raw.sourcePatientId ? String(raw.sourcePatientId) : undefined,
              title: String(raw.title ?? ''),
              location: (raw.location as ExerciseLocation) ?? 'Casa',
              timeOfDay: normalizeRoutineTimeOfDay(raw.timeOfDay),
              scheduleMode:
                raw.scheduleMode === 'daily' || raw.scheduleMode === 'dates'
                  ? (raw.scheduleMode as ExerciseScheduleMode)
                  : undefined,
              routineVideoUrl: raw.routineVideoUrl ? String(raw.routineVideoUrl) : undefined,
              routineVideoId: raw.routineVideoId ? String(raw.routineVideoId) : undefined,
              routineVideoName: raw.routineVideoName ? String(raw.routineVideoName) : undefined,
              exercises: sanitizeSavedRoutineExercises(raw.exercises),
              createdAt: timestampToIso(raw.createdAt),
              updatedAt: timestampToIso(raw.updatedAt),
            };
          })
          .filter((tpl) => tpl.title.trim().length > 0 && tpl.exercises.length > 0)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

        setCloudData((prev) => ({ ...prev, routineTemplates: list }));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'routineTemplates');
      },
    );

    return unsubscribe;
  }, [mode, authReady, uid, isKinesiologistAccount]);

  // Firestore subcollection live listeners for the active selected patient
  useEffect(() => {
    if (mode !== 'cloud' || !authReady || !uid || !selectedPatientId) return;

    const pid = selectedPatientId;
    const unsubs: Array<() => void> = [];

    const bindSubcollection = <T,>(
      subName: (typeof PATIENT_SUBCOLLECTIONS)[number],
      mapper: (id: string, raw: Record<string, unknown>) => T,
    ) => {
      const path = `patients/${pid}/${subName}`;
      const q = query(collection(db, path), where('patientId', '==', pid), limit(60));
      const unsub = onSnapshot(
        q,
        (snap) => {
          const items = snap.docs.map((docSnap) =>
            mapper(docSnap.id, docSnap.data() as Record<string, unknown>),
          );
          setCloudData((prev) => ({
            ...prev,
            [subName]: {
              ...prev[subName],
              [pid]: items,
            },
          }));
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, path);
        },
      );
      unsubs.push(unsub);
    };

    bindSubcollection<PrescribedExercise>('exercises', (id, r) => ({
      id,
      patientId: String(r.patientId),
      kinesiologistId: String(r.kinesiologistId),
      routineId: r.routineId ? String(r.routineId) : undefined,
      routineTitle: r.routineTitle ? String(r.routineTitle) : undefined,
      routineOrder:
        typeof r.routineOrder === 'number' && Number.isFinite(r.routineOrder)
          ? Number(r.routineOrder)
          : undefined,
      timeOfDay: normalizeRoutineTimeOfDay(r.timeOfDay),
      scheduleMode:
        r.scheduleMode === 'daily' || r.scheduleMode === 'dates'
          ? r.scheduleMode
          : undefined,
      dailyStartDate: r.dailyStartDate ? String(r.dailyStartDate) : undefined,
      routineVideoUrl: r.routineVideoUrl ? String(r.routineVideoUrl) : undefined,
      routineVideoId: r.routineVideoId ? String(r.routineVideoId) : undefined,
      routineVideoName: r.routineVideoName ? String(r.routineVideoName) : undefined,
      title: String(r.title),
      location: r.location as PrescribedExercise['location'],
      category: String(r.category),
      sets: Number(r.sets),
      reps: String(r.reps),
      restSeconds: Number(r.restSeconds),
      load: r.load ? String(r.load) : undefined,
      frequency: String(r.frequency),
      tips: r.tips ? String(r.tips) : '',
      caution: r.caution ? String(r.caution) : undefined,
      videoUrl: r.videoUrl ? String(r.videoUrl) : undefined,
      videoId: r.videoId ? String(r.videoId) : undefined,
      videoName: r.videoName ? String(r.videoName) : undefined,
      videos: (() => {
        const clean = sanitizeExerciseVideos(r.videos);
        return clean.length > 0 ? clean : undefined;
      })(),
      scheduledDates: Array.isArray(r.scheduledDates)
        ? r.scheduledDates.map((d) => String(d)).filter(Boolean)
        : undefined,
      active: Boolean(r.active),
      createdAt: timestampToIso(r.createdAt),
      updatedAt: timestampToIso(r.updatedAt),
    }));

    bindSubcollection<ClinicalEvolution>('evolutions', (id, r) => ({
      id,
      patientId: String(r.patientId),
      kinesiologistId: String(r.kinesiologistId),
      date: String(r.date),
      sessionNumber: Number(r.sessionNumber),
      modality: r.modality ? (r.modality as ClinicalEvolution['modality']) : undefined,
      workDurationMinutes:
        typeof r.workDurationMinutes === 'number' && Number.isFinite(r.workDurationMinutes)
          ? Number(r.workDurationMinutes)
          : undefined,
      painEva: Number(r.painEva),
      mobilityNotes: r.mobilityNotes ? String(r.mobilityNotes) : '',
      treatmentPerformed: r.treatmentPerformed ? String(r.treatmentPerformed) : '',
      therapiesUsed: Array.isArray(r.therapiesUsed)
        ? r.therapiesUsed.map((t) => String(t)).filter(Boolean)
        : undefined,
      exercisesPerformed: Array.isArray(r.exercisesPerformed)
        ? (r.exercisesPerformed as ClinicalEvolution['exercisesPerformed'])
        : undefined,
      nextPlan: r.nextPlan ? String(r.nextPlan) : undefined,
      createdAt: timestampToIso(r.createdAt),
    }));

    bindSubcollection<ClinicalEvaluation>('evaluations', (id, r) => ({
      id,
      patientId: String(r.patientId),
      kinesiologistId: String(r.kinesiologistId),
      date: String(r.date),
      type: r.type as ClinicalEvaluation['type'],
      painRestEva: Number(r.painRestEva),
      painMovementEva: Number(r.painMovementEva),
      romDegrees: Number(r.romDegrees),
      romJointLabel: String(r.romJointLabel),
      strengthDaniels: Number(r.strengthDaniels),
      functionalTestName: String(r.functionalTestName),
      functionalScore: Number(r.functionalScore),
      clinicalSummary: String(r.clinicalSummary),
      anamnesis: (r.anamnesis as ClinicalEvaluation['anamnesis']) ?? undefined,
      painAssessment: (r.painAssessment as ClinicalEvaluation['painAssessment']) ?? undefined,
      physicalExam: (r.physicalExam as ClinicalEvaluation['physicalExam']) ?? undefined,
      neuroMsk: (r.neuroMsk as ClinicalEvaluation['neuroMsk']) ?? undefined,
      bodyComposition: (r.bodyComposition as ClinicalEvaluation['bodyComposition']) ?? undefined,
      createdAt: timestampToIso(r.createdAt),
    }));

    const optNum = (v: unknown): number | undefined =>
      typeof v === 'number' && Number.isFinite(v) ? v : undefined;

    bindSubcollection<BodyCompositionRecord>('bodyCompositions', (id, r) => ({
      id,
      patientId: String(r.patientId),
      kinesiologistId: String(r.kinesiologistId),
      date: String(r.date),
      weightKg: Number(r.weightKg),
      heightCm: optNum(r.heightCm),
      fatFreeMassKg: optNum(r.fatFreeMassKg),
      bodyScore: optNum(r.bodyScore),
      bodyFatPercent: optNum(r.bodyFatPercent),
      totalFatMassKg: optNum(r.totalFatMassKg),
      visceralFatLevel: optNum(r.visceralFatLevel),
      muscleMassKg: optNum(r.muscleMassKg),
      musclePercent: optNum(r.musclePercent),
      skeletalMuscleMassKg: optNum(r.skeletalMuscleMassKg),
      proteinMassKg: optNum(r.proteinMassKg),
      proteinPercent: optNum(r.proteinPercent),
      bodyWaterKg: optNum(r.bodyWaterKg),
      bodyWaterPercent: optNum(r.bodyWaterPercent),
      boneMineralMassKg: optNum(r.boneMineralMassKg),
      boneMineralPercent: optNum(r.boneMineralPercent),
      notes: r.notes ? String(r.notes) : undefined,
      createdAt: timestampToIso(r.createdAt),
    }));

    bindSubcollection<JumpAssessmentRecord>('jumpAssessments', (id, r) => ({
      id,
      patientId: String(r.patientId),
      kinesiologistId: String(r.kinesiologistId),
      date: String(r.date),
      protocols: sanitizeJumpProtocols(
        r.protocols as JumpAssessmentRecord['protocols'] | undefined,
      ),
      cmjStandardCm: optNum(r.cmjStandardCm),
      cmjStandardFlightMs: optNum(r.cmjStandardFlightMs),
      abalakovCm: optNum(r.abalakovCm),
      abalakovFlightMs: optNum(r.abalakovFlightMs),
      slCmjLeftCm: optNum(r.slCmjLeftCm),
      slCmjLeftFlightMs: optNum(r.slCmjLeftFlightMs),
      slCmjRightCm: optNum(r.slCmjRightCm),
      slCmjRightFlightMs: optNum(r.slCmjRightFlightMs),
      rjJump1Cm: optNum(r.rjJump1Cm),
      rjJump1FlightMs: optNum(r.rjJump1FlightMs),
      rjJump2Cm: optNum(r.rjJump2Cm),
      rjJump2FlightMs: optNum(r.rjJump2FlightMs),
      rjJump3Cm: optNum(r.rjJump3Cm),
      rjJump3FlightMs: optNum(r.rjJump3FlightMs),
      rjAvgContactTimeMs: optNum(r.rjAvgContactTimeMs),
      notes: r.notes ? String(r.notes) : undefined,
      createdAt: timestampToIso(r.createdAt),
    }));

    bindSubcollection<WorkoutLog>('workoutLogs', (id, r) => ({
      id,
      patientId: String(r.patientId),
      exerciseId: String(r.exerciseId),
      exerciseTitle: String(r.exerciseTitle),
      authorUid: String(r.authorUid),
      date: String(r.date),
      location: r.location as WorkoutLog['location'],
      painEva: Number(r.painEva),
      rpe: Number(r.rpe),
      completedSets: Number(r.completedSets),
      notes: r.notes ? String(r.notes) : undefined,
      createdAt: timestampToIso(r.createdAt),
    }));

    bindSubcollection<DailyReminder>('reminders', (id, r) => ({
      id,
      patientId: String(r.patientId),
      createdByUid: String(r.createdByUid),
      title: String(r.title),
      time: String(r.time),
      days: (Array.isArray(r.days) ? r.days : ['Lun']) as DailyReminder['days'],
      location: r.location as DailyReminder['location'],
      message: r.message ? String(r.message) : undefined,
      enabled: Boolean(r.enabled),
      createdAt: timestampToIso(r.createdAt),
      updatedAt: timestampToIso(r.updatedAt),
    }));

    bindSubcollection<DailyCheckIn>('dailyCheckIns', (id, r) => {
      const rawWellness = r.wellness as Partial<WellnessScores> | undefined;
      const wellness: WellnessScores | undefined =
        rawWellness &&
        typeof rawWellness.sleep === 'number' &&
        typeof rawWellness.fatigue === 'number' &&
        typeof rawWellness.soreness === 'number' &&
        typeof rawWellness.stress === 'number' &&
        typeof rawWellness.mood === 'number'
          ? {
              sleep: Number(rawWellness.sleep),
              fatigue: Number(rawWellness.fatigue),
              soreness: Number(rawWellness.soreness),
              stress: Number(rawWellness.stress),
              mood: Number(rawWellness.mood),
            }
          : undefined;
      return {
        id,
        patientId: String(r.patientId),
        authorUid: String(r.authorUid),
        date: String(r.date),
        wellness,
        wellnessTotal:
          typeof r.wellnessTotal === 'number'
            ? Number(r.wellnessTotal)
            : wellness
              ? calculateWellnessTotal(wellness)
              : undefined,
        rpe: typeof r.rpe === 'number' ? Number(r.rpe) : undefined,
        waterMl: Number(r.waterMl ?? 0),
        waterGoalMl: Number(r.waterGoalMl ?? 2500),
        createdAt: timestampToIso(r.createdAt),
        updatedAt: timestampToIso(r.updatedAt),
      };
    });

    return () => {
      for (const fn of unsubs) fn();
    };
  }, [mode, authReady, uid, selectedPatientId]);

  // --- Auth Flows ---

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    const env = detectBrowserEnvironment();

    if (env.isInAppBrowser) {
      setAuthError(
        `Google bloquea el inicio de sesión dentro de ${env.inAppBrowserName ?? 'este navegador integrado'}. Abre el enlace directamente en ${env.isIOS ? 'Safari' : 'Google Chrome'} para ingresar con tu correo.`,
      );
      return;
    }

    try {
      const res = await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
      if (res.user) {
        setUser(res.user);
        setLinkedPatientId(null);
        setRole(resolveRoleForAuthenticatedEmail(res.user.email));
        setMode('cloud');
        setAuthReady(true);
      }
    } catch (err) {
      const code = extractFirebaseAuthCode(err);
      const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
      const isSameOriginAuthHost =
        Boolean(currentHost) && currentHost === firebaseConfig.authDomain;

      // Cross-origin signInWithRedirect (e.g. *.vercel.app -> *.firebaseapp.com) fails silently
      // in modern Chrome/Edge/Safari/Firefox due to third-party storage partitioning, causing an
      // infinite loop back to the login screen. Only fall back to redirect when same-origin.
      const shouldFallbackToRedirect =
        isSameOriginAuthHost &&
        !env.isInIframe &&
        (code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment');

      if (shouldFallbackToRedirect) {
        try {
          try {
            window.sessionStorage.setItem('mykine_google_redirect_ts', String(Date.now()));
          } catch {
            // Ignore sessionStorage restrictions
          }
          await signInWithRedirect(auth, googleProvider, browserPopupRedirectResolver);
          return;
        } catch (redirectErr) {
          setAuthError(formatGoogleAuthError(redirectErr, env));
          return;
        }
      }

      setAuthError(formatGoogleAuthError(err, env));
    }
  }, []);

  const signInWithAccessCode = useCallback(async (documentId: string, accessCode: string) => {
    setAuthError(null);
    const normDoc = normalizePatientDocumentId(documentId);
    const normCode = normalizePatientAccessCode(accessCode);

    if (normDoc.length < 3 || normCode.length < 4) {
      setAuthError('Ingresa tu RUT completo y el código de acceso entregado por tu kinesiólogo.');
      return;
    }

    let passKey: string;
    try {
      passKey = await derivePatientAccessPassKey(documentId, accessCode);
    } catch {
      setAuthError('Verifica el formato de tu RUT y código de acceso.');
      return;
    }

    let anonUser: User;
    try {
      const cred = await signInAnonymously(auth);
      anonUser = cred.user;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (
        msg.includes('operation-not-allowed') ||
        msg.includes('admin-restricted-operation')
      ) {
        setAuthError(
          'El acceso sin correo requiere activar el proveedor "Anónimo" en Firebase Console (Authentication → Sign-in method → Anónimo → Activar).',
        );
      } else {
        setAuthError('No se pudo iniciar la sesión en este dispositivo. Revisa tu conexión e intenta nuevamente.');
      }
      return;
    }

    try {
      const passSnap = await getDoc(doc(db, 'patientAccessPasses', passKey));
      if (!passSnap.exists() || passSnap.data()?.active !== true) {
        await firebaseSignOut(auth);
        setAuthError(
          'RUT o código de acceso incorrecto. Verifica tus datos o pide a tu kinesiólogo que comparta tu acceso.',
        );
        return;
      }

      const passData = passSnap.data();
      const patientId = String(passData.patientId ?? '');
      const kinesiologistId = String(passData.kinesiologistId ?? '');

      if (!patientId || !kinesiologistId) {
        await firebaseSignOut(auth);
        setAuthError('El código de acceso no está vinculado a una ficha activa.');
        return;
      }

      // Ensure clean creation of /patientLinks/{uid} (updates are disallowed by security rules)
      const linkRef = doc(db, 'patientLinks', anonUser.uid);
      try {
        await deleteDoc(linkRef);
      } catch {
        // Ignore if no previous link exists
      }

      await setDoc(linkRef, {
        uid: anonUser.uid,
        patientId,
        kinesiologistId,
        passKey,
        createdAt: serverTimestamp(),
      });

      // Remove sensitive URL query params (?rut=...&codigo=...) from address bar after login
      if (typeof window !== 'undefined' && window.location.search) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }

      setLinkedPatientId(patientId);
      setSelectedPatientId(patientId);
      setRole('patient');
      setMode('cloud');
    } catch (err) {
      try {
        await firebaseSignOut(auth);
      } catch {
        // Ignore cleanup failure
      }
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('permission-denied')) {
        setAuthError('No se pudo validar tu código de acceso. Pide a tu kinesiólogo un nuevo enlace.');
      } else {
        setAuthError('Ocurrió un problema al conectar con tu ficha. Intenta nuevamente.');
      }
    }
  }, []);

  const signOutUser = useCallback(async () => {
    try {
      if (auth.currentUser?.isAnonymous) {
        try {
          await deleteDoc(doc(db, 'patientLinks', auth.currentUser.uid));
        } catch {
          // Best-effort cleanup of anonymous device link
        }
      }
      await firebaseSignOut(auth);
    } finally {
      setLinkedPatientId(null);
      setSelectedPatientId(null);
      setMode('gateway');
      setCloudData(EMPTY_DATASET);
    }
  }, []);

  // --- Patient Access Pass Management ---

  const upsertPatientAccessPassDoc = useCallback(
    async (patientId: string, documentId: string, accessCode: string, kinesiologistId: string) => {
      const passKey = await derivePatientAccessPassKey(documentId, accessCode);
      await setDoc(doc(db, 'patientAccessPasses', passKey), {
        patientId,
        kinesiologistId,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    },
    [],
  );

  const ensurePatientAccessPass = useCallback(
    async (patientId: string) => {
      if (!user || !isKinesiologistAccount) return;
      const patient = cloudData.patients.find((p) => p.id === patientId);
      if (!patient) return;
      try {
        const passKey = await derivePatientAccessPassKey(patient.documentId, patient.accessCode);
        const existingSnap = await getDoc(doc(db, 'patientAccessPasses', passKey));
        if (!existingSnap.exists()) {
          await upsertPatientAccessPassDoc(
            patient.id,
            patient.documentId,
            patient.accessCode,
            patient.kinesiologistId || user.uid,
          );
        } else if (existingSnap.data()?.active !== true) {
          await updateDoc(doc(db, 'patientAccessPasses', passKey), {
            active: true,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'patientAccessPasses');
      }
    },
    [user, isKinesiologistAccount, cloudData.patients, upsertPatientAccessPassDoc],
  );

  const regeneratePatientAccessCode = useCallback(
    async (patientId: string): Promise<string> => {
      if (!user || !isKinesiologistAccount) {
        throw new Error('Solo el kinesiólogo puede regenerar el código de acceso.');
      }
      const patient = cloudData.patients.find((p) => p.id === patientId);
      if (!patient) {
        throw new Error('Paciente no encontrado.');
      }

      const nextCode = generateAccessCode(patient.fullName);
      try {
        // Delete old access pass (best effort)
        try {
          const oldKey = await derivePatientAccessPassKey(patient.documentId, patient.accessCode);
          await deleteDoc(doc(db, 'patientAccessPasses', oldKey));
        } catch {
          // Ignore if legacy patient had no pass document yet
        }

        await updateDoc(doc(db, 'patients', patientId), {
          accessCode: nextCode,
          updatedAt: serverTimestamp(),
        });

        await upsertPatientAccessPassDoc(
          patientId,
          patient.documentId,
          nextCode,
          patient.kinesiologistId || user.uid,
        );

        return nextCode;
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `patients/${patientId}`);
        throw error;
      }
    },
    [user, isKinesiologistAccount, cloudData.patients, upsertPatientAccessPassDoc],
  );

  // --- Full Cloud Database Reset to 0 (Kinesiologist Admin Action) ---

  const deletePatientSubcollections = useCallback(async (patientId: string) => {
    for (const sub of PATIENT_SUBCOLLECTIONS) {
      const subPath = `patients/${patientId}/${sub}`;
      while (true) {
        const snap = await getDocs(
          query(collection(db, subPath), where('patientId', '==', patientId), limit(150)),
        );
        if (snap.empty) break;
        const batch = writeBatch(db);
        for (const d of snap.docs) {
          batch.delete(d.ref);
        }
        await batch.commit();
        if (snap.docs.length < 150) break;
      }
    }
    await deleteAllCloudJumpVideosForPatient(patientId);
  }, []);

  const wipeCloudDatabase = useCallback(async (): Promise<{
    deletedPatients: number;
    deletedAppointments: number;
  }> => {
    if (!user || !isKinesiologistAccount) {
      throw new Error('Solo el kinesiólogo puede limpiar la base de datos.');
    }

    let deletedPatients = 0;
    let deletedAppointments = 0;

    try {
      // 1. Delete all patients (deleting all 8 subcollections first so parent rules stay valid)
      while (true) {
        const patSnap = await getDocs(query(collection(db, 'patients'), limit(100)));
        if (patSnap.empty) break;
        for (const patDoc of patSnap.docs) {
          await deletePatientSubcollections(patDoc.id);
          await deleteDoc(patDoc.ref);
          deletedPatients += 1;
        }
        if (patSnap.docs.length < 100) break;
      }

      // 2. Delete all appointments
      while (true) {
        const apptSnap = await getDocs(query(collection(db, 'appointments'), limit(200)));
        if (apptSnap.empty) break;
        const batch = writeBatch(db);
        for (const d of apptSnap.docs) {
          batch.delete(d.ref);
          deletedAppointments += 1;
        }
        await batch.commit();
        if (apptSnap.docs.length < 200) break;
      }

      // 3. Delete all patient access passes
      while (true) {
        const passSnap = await getDocs(query(collection(db, 'patientAccessPasses'), limit(200)));
        if (passSnap.empty) break;
        const batch = writeBatch(db);
        for (const d of passSnap.docs) {
          batch.delete(d.ref);
        }
        await batch.commit();
        if (passSnap.docs.length < 200) break;
      }

      // 4. Delete all patient device links
      while (true) {
        const linkSnap = await getDocs(query(collection(db, 'patientLinks'), limit(200)));
        if (linkSnap.empty) break;
        const batch = writeBatch(db);
        for (const d of linkSnap.docs) {
          batch.delete(d.ref);
        }
        await batch.commit();
        if (linkSnap.docs.length < 200) break;
      }

      // 5. Clear local IndexedDB jump videos & legacy localStorage keys
      await clearAllJumpVideos();
      clearLegacyLocalStorageKeys();

      setCloudData(EMPTY_DATASET);
      setSelectedPatientId(null);

      return { deletedPatients, deletedAppointments };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'patients');
      throw error;
    }
  }, [user, isKinesiologistAccount, deletePatientSubcollections]);

  // --- CRUD Mutations (Cloud Only) ---

  const addPatient = useCallback(
    async (
      data: Omit<Patient, 'id' | 'kinesiologistId' | 'kinesiologistName' | 'createdAt' | 'updatedAt'>,
    ): Promise<Patient> => {
      if (!user || !isKinesiologistAccount) {
        throw new Error('Solo el kinesiólogo puede registrar pacientes.');
      }
      const id = createId('pat');
      const nowIso = new Date().toISOString();
      const kineId = user.uid;
      const kineName = user.displayName || 'Klgo. Franco R López';

      const newPatient: Patient = {
        ...data,
        id,
        kinesiologistId: kineId,
        kinesiologistName: kineName,
        accessCode: normalizePatientAccessCode(data.accessCode),
        patientEmail: normalizeEmailAddress(data.patientEmail),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const path = `patients/${id}`;
      try {
        const patientPayload: Record<string, unknown> = {
          kinesiologistId: kineId,
          kinesiologistName: kineName,
          patientEmail: newPatient.patientEmail.slice(0, 160),
          fullName: newPatient.fullName.trim().slice(0, 120),
          documentId: newPatient.documentId.trim().slice(0, 40),
          birthDate: newPatient.birthDate.trim(),
          age: Number(newPatient.age),
          healthInsurance: newPatient.healthInsurance,
          phone: (newPatient.phone ?? '').trim().slice(0, 40),
          diagnosis: newPatient.diagnosis.trim().slice(0, 800),
          phase: newPatient.phase,
          status: newPatient.status,
          goals: newPatient.goals.trim().slice(0, 500),
          planTotalSessions: Number(newPatient.planTotalSessions ?? 10),
          weeklyTargetSessions: Number(newPatient.weeklyTargetSessions ?? 3),
          accessCode: newPatient.accessCode,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (newPatient.medicalDiagnosis && newPatient.medicalDiagnosis.trim().length > 0) {
          patientPayload.medicalDiagnosis = newPatient.medicalDiagnosis.trim().slice(0, 300);
        }
        if (newPatient.sex === 'Hombre' || newPatient.sex === 'Mujer') {
          patientPayload.sex = newPatient.sex;
        }
        if (newPatient.affectedArea && newPatient.affectedArea.trim().length > 0) {
          patientPayload.affectedArea = newPatient.affectedArea.trim().slice(0, 80);
        }
        if (Array.isArray(newPatient.affectedAreas)) {
          patientPayload.affectedAreas = sanitizeAffectedAreas(newPatient.affectedAreas);
        }
        if (Array.isArray(newPatient.affectedZoneDetails)) {
          const cleanDetails = sanitizeTreatmentZoneDetails(newPatient.affectedZoneDetails);
          patientPayload.affectedZoneDetails = cleanDetails;
          patientPayload.affectedAreas = extractUniqueZoneIdsFromDetails(cleanDetails);
          if (!patientPayload.affectedArea && cleanDetails.length > 0) {
            patientPayload.affectedArea = formatTreatmentZoneDetailsSummary(cleanDetails);
          }
        }
        if (typeof newPatient.weightKg === 'number' && Number.isFinite(newPatient.weightKg)) {
          patientPayload.weightKg = newPatient.weightKg;
        }
        if (typeof newPatient.heightCm === 'number' && Number.isFinite(newPatient.heightCm)) {
          patientPayload.heightCm = newPatient.heightCm;
        }

        // Write patient doc FIRST so security rules on patientAccessPasses can verify exists(patients/{id})
        await setDoc(doc(db, 'patients', id), patientPayload);
        await upsertPatientAccessPassDoc(id, newPatient.documentId, newPatient.accessCode, kineId);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }

      setSelectedPatientId(id);
      return newPatient;
    },
    [user, isKinesiologistAccount, upsertPatientAccessPassDoc],
  );

  const updatePatient = useCallback(
    async (
      patientId: string,
      patch: Partial<Omit<Patient, 'id' | 'kinesiologistId' | 'createdAt' | 'updatedAt'>>,
    ) => {
      if (!user || user.isAnonymous) {
        throw new Error('Tu sesión de kinesiólogo no está activa. Vuelve a iniciar sesión.');
      }
      const sanitizedPatch = Object.fromEntries(
        Object.entries(patch).filter(([, v]) => v !== undefined),
      ) as Partial<Omit<Patient, 'id' | 'kinesiologistId' | 'createdAt' | 'updatedAt'>>;
      if (typeof sanitizedPatch.patientEmail === 'string') {
        sanitizedPatch.patientEmail = normalizeEmailAddress(sanitizedPatch.patientEmail);
      }
      if (typeof sanitizedPatch.accessCode === 'string') {
        sanitizedPatch.accessCode = normalizePatientAccessCode(sanitizedPatch.accessCode);
      }
      const updatePayload: Record<string, unknown> = {
        ...sanitizedPatch,
        updatedAt: serverTimestamp(),
      };
      if (Array.isArray(sanitizedPatch.affectedZoneDetails)) {
        const cleanDetails = sanitizeTreatmentZoneDetails(sanitizedPatch.affectedZoneDetails);
        updatePayload.affectedZoneDetails = cleanDetails;
        updatePayload.affectedAreas = extractUniqueZoneIdsFromDetails(cleanDetails);
        updatePayload.affectedArea = formatTreatmentZoneDetailsSummary(cleanDetails);
      } else if (Array.isArray(sanitizedPatch.affectedAreas)) {
        updatePayload.affectedAreas = sanitizeAffectedAreas(sanitizedPatch.affectedAreas);
        updatePayload.affectedZoneDetails = deleteField();
      }

      const prevPatient = cloudData.patients.find((p) => p.id === patientId);
      const path = `patients/${patientId}`;
      try {
        await updateDoc(doc(db, 'patients', patientId), updatePayload);

        // Keep RUT+Código access pass synchronized if either credential changed
        if (
          prevPatient &&
          (sanitizedPatch.documentId !== undefined || sanitizedPatch.accessCode !== undefined)
        ) {
          const nextDoc = sanitizedPatch.documentId ?? prevPatient.documentId;
          const nextCode = sanitizedPatch.accessCode ?? prevPatient.accessCode;
          try {
            const oldKey = await derivePatientAccessPassKey(
              prevPatient.documentId,
              prevPatient.accessCode,
            );
            const newKey = await derivePatientAccessPassKey(nextDoc, nextCode);
            if (oldKey !== newKey) {
              await deleteDoc(doc(db, 'patientAccessPasses', oldKey)).catch(() => {});
              await upsertPatientAccessPassDoc(
                patientId,
                nextDoc,
                nextCode,
                prevPatient.kinesiologistId || user.uid,
              );
            }
          } catch {
            // Ignore if invalid intermediate key
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [user, cloudData.patients, upsertPatientAccessPassDoc],
  );

  const deletePatient = useCallback(
    async (patientId: string) => {
      if (!user) return;
      const target = cloudData.patients.find((p) => p.id === patientId);
      const path = `patients/${patientId}`;
      try {
        await deletePatientSubcollections(patientId);
        if (target) {
          try {
            const passKey = await derivePatientAccessPassKey(target.documentId, target.accessCode);
            await deleteDoc(doc(db, 'patientAccessPasses', passKey));
          } catch {
            // Best-effort pass deletion
          }
        }
        await deleteDoc(doc(db, 'patients', patientId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
      setSelectedPatientId((curr) => (curr === patientId ? null : curr));
    },
    [user, cloudData.patients, deletePatientSubcollections],
  );

  const addExercise = useCallback(
    async (
      patientId: string,
      data: Omit<PrescribedExercise, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt' | 'updatedAt'>,
    ) => {
      if (!user || user.isAnonymous) {
        throw new Error('Tu sesión de kinesiólogo no está activa. Vuelve a iniciar sesión e intenta guardar nuevamente.');
      }
      const id = createId('ex');
      const kineId = user.uid;
      const cleanScheduledDates = Array.isArray(data.scheduledDates)
        ? Array.from(new Set(data.scheduledDates.map((d) => d.trim()).filter(Boolean))).sort().slice(0, 90)
        : undefined;

      const cleanHttps = (raw?: string): string | undefined => {
        const trimmed = (raw ?? '').trim().slice(0, 500);
        if (!trimmed) return undefined;
        return /^https:\/\/.+$/.test(trimmed) ? trimmed : undefined;
      };
      const cleanId = (raw?: string): string | undefined => {
        const trimmed = (raw ?? '').trim().slice(0, 128);
        if (!trimmed) return undefined;
        return /^[a-zA-Z0-9_-]+$/.test(trimmed) ? trimmed : undefined;
      };

      const path = `patients/${patientId}/exercises/${id}`;
      try {
        const payload: Record<string, unknown> = {
          patientId,
          kinesiologistId: kineId,
          title: data.title.trim().slice(0, 120),
          location: data.location,
          category: (data.category.trim() || 'Rehabilitación').slice(0, 60),
          sets: Number(data.sets),
          reps: data.reps.trim().slice(0, 40),
          restSeconds: Number(data.restSeconds),
          load: (data.load ?? '').trim().slice(0, 80),
          frequency: (data.frequency.trim() || 'Según pauta').slice(0, 60),
          tips: (data.tips ?? '').trim().slice(0, 600),
          caution: (data.caution ?? '').trim().slice(0, 300),
          active: data.active,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        const routineId = cleanId(data.routineId);
        if (routineId) payload.routineId = routineId;
        const routineTitle = (data.routineTitle ?? '').trim().slice(0, 120);
        if (routineTitle) payload.routineTitle = routineTitle;
        if (
          typeof data.routineOrder === 'number' &&
          Number.isFinite(data.routineOrder) &&
          data.routineOrder >= 0 &&
          data.routineOrder <= 200
        ) {
          payload.routineOrder = Math.round(data.routineOrder);
        }
        const cleanTimeOfDay = normalizeRoutineTimeOfDay(data.timeOfDay);
        if (cleanTimeOfDay) {
          payload.timeOfDay = cleanTimeOfDay;
        }
        if (data.scheduleMode === 'daily' || data.scheduleMode === 'dates') {
          payload.scheduleMode = data.scheduleMode;
        }
        if (data.dailyStartDate && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(data.dailyStartDate)) {
          payload.dailyStartDate = data.dailyStartDate;
        }
        const routineVideoUrl = cleanHttps(data.routineVideoUrl);
        if (routineVideoUrl) payload.routineVideoUrl = routineVideoUrl;
        const routineVideoId = cleanId(data.routineVideoId);
        if (routineVideoId) payload.routineVideoId = routineVideoId;
        const routineVideoName = (data.routineVideoName ?? '').trim().slice(0, 140);
        if (routineVideoName) payload.routineVideoName = routineVideoName;

        const cleanVideos = sanitizeExerciseVideos(data.videos);
        if (cleanVideos.length > 0) {
          payload.videos = cleanVideos;
        }

        const primaryVideo = cleanVideos[0];
        const videoUrl = cleanHttps(data.videoUrl) ?? primaryVideo?.videoUrl;
        if (videoUrl) payload.videoUrl = videoUrl;
        const videoId = cleanId(data.videoId) ?? primaryVideo?.videoId;
        if (videoId) payload.videoId = videoId;
        const videoName =
          (data.videoName ?? '').trim().slice(0, 140) || primaryVideo?.videoName;
        if (videoName) payload.videoName = videoName;

        if (cleanScheduledDates && cleanScheduledDates.length > 0) {
          payload.scheduledDates = cleanScheduledDates;
        }
        await setDoc(doc(db, `patients/${patientId}/exercises`, id), payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [user],
  );

  const updateExercise = useCallback(
    async (
      patientId: string,
      exerciseId: string,
      patch: Partial<Omit<PrescribedExercise, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt' | 'updatedAt'>>,
    ) => {
      const deletableOptionalKeys = new Set([
        'routineId',
        'routineTitle',
        'timeOfDay',
        'dailyStartDate',
        'routineVideoUrl',
        'routineVideoId',
        'routineVideoName',
        'videoUrl',
        'videoId',
        'videoName',
      ]);
      const cleanPatch: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined) continue;
        if (k === 'videos') {
          const cleanVideos = sanitizeExerciseVideos(v);
          cleanPatch.videos = cleanVideos.length > 0 ? cleanVideos : deleteField();
          continue;
        }
        if (deletableOptionalKeys.has(k) && typeof v === 'string' && v.trim() === '') {
          cleanPatch[k] = deleteField();
          continue;
        }
        cleanPatch[k] = typeof v === 'string' ? v.trim() : v;
      }
      const path = `patients/${patientId}/exercises/${exerciseId}`;
      try {
        await updateDoc(doc(db, `patients/${patientId}/exercises`, exerciseId), {
          ...cleanPatch,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [],
  );

  const deleteExercise = useCallback(
    async (patientId: string, exerciseId: string) => {
      const existingExercises = cloudData.exercises[patientId] ?? [];
      const target = existingExercises.find((e) => e.id === exerciseId);
      const others = existingExercises.filter((e) => e.id !== exerciseId);
      const path = `patients/${patientId}/exercises/${exerciseId}`;
      try {
        await deleteDoc(doc(db, `patients/${patientId}/exercises`, exerciseId));
        // Clean up any cloud/local MP4 videos that are no longer referenced by any remaining exercise or saved template
        const maybeCleanupVideo = async (vid?: string) => {
          if (!vid) return;
          const stillUsedInExercises = others.some(
            (o) =>
              o.videoId === vid ||
              o.routineVideoId === vid ||
              (o.videos ?? []).some((v) => v.videoId === vid),
          );
          const stillUsedInTemplates = cloudData.routineTemplates.some(
            (tpl) =>
              tpl.sourcePatientId === patientId &&
              (tpl.routineVideoId === vid ||
                tpl.exercises.some((item) => (item.videos ?? []).some((v) => v.videoId === vid))),
          );
          if (!stillUsedInExercises && !stillUsedInTemplates) {
            await deleteJumpVideo(vid);
            await deleteCloudJumpVideo(patientId, vid);
          }
        };
        if (target) {
          const uniqueVideoIds = new Set<string>();
          if (target.videoId) uniqueVideoIds.add(target.videoId);
          if (target.routineVideoId) uniqueVideoIds.add(target.routineVideoId);
          for (const v of target.videos ?? []) {
            if (v.videoId) uniqueVideoIds.add(v.videoId);
          }
          for (const vid of uniqueVideoIds) {
            await maybeCleanupVideo(vid);
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [cloudData.exercises, cloudData.routineTemplates],
  );

  const addEvolution = useCallback(
    async (
      patientId: string,
      data: Omit<ClinicalEvolution, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>,
    ) => {
      if (!user || user.isAnonymous) {
        throw new Error('Tu sesión de kinesiólogo no está activa. Vuelve a iniciar sesión e intenta guardar nuevamente.');
      }
      const id = createId('evo');
      const kineId = user.uid;

      const cleanTherapies = (data.therapiesUsed ?? [])
        .map((t) => t.trim().slice(0, 80))
        .filter(Boolean)
        .slice(0, 20);
      const cleanExercises = (data.exercisesPerformed ?? [])
        .filter((ex) => ex.name.trim().length > 0)
        .slice(0, 30)
        .map((ex, idx) => ({
          id: ex.id?.trim() ? ex.id.trim().slice(0, 80) : `${id}-ex-${idx + 1}`,
          name: ex.name.trim().slice(0, 120),
          ...(ex.sets?.trim() ? { sets: ex.sets.trim().slice(0, 40) } : {}),
          ...(ex.reps?.trim() ? { reps: ex.reps.trim().slice(0, 40) } : {}),
          ...(ex.load?.trim() ? { load: ex.load.trim().slice(0, 80) } : {}),
          ...(ex.notes?.trim() ? { notes: ex.notes.trim().slice(0, 200) } : {}),
        }));

      const cleanDuration =
        typeof data.workDurationMinutes === 'number' && Number.isFinite(data.workDurationMinutes)
          ? Math.round(data.workDurationMinutes)
          : undefined;

      const path = `patients/${patientId}/evolutions/${id}`;
      try {
        const payload: Record<string, unknown> = {
          patientId,
          kinesiologistId: kineId,
          date: data.date,
          sessionNumber: Number(data.sessionNumber),
          painEva: Number(data.painEva),
          mobilityNotes: data.mobilityNotes.trim().slice(0, 600),
          treatmentPerformed: data.treatmentPerformed.trim().slice(0, 600),
          nextPlan: (data.nextPlan ?? '').trim().slice(0, 400),
          createdAt: serverTimestamp(),
        };
        if (data.modality) payload.modality = data.modality;
        if (cleanDuration !== undefined) payload.workDurationMinutes = cleanDuration;
        if (cleanTherapies.length > 0) payload.therapiesUsed = cleanTherapies;
        if (cleanExercises.length > 0) payload.exercisesPerformed = cleanExercises;
        await setDoc(doc(db, `patients/${patientId}/evolutions`, id), payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [user],
  );

  const updateEvolution = useCallback(
    async (
      patientId: string,
      evolutionId: string,
      patch: Partial<Omit<ClinicalEvolution, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>>,
    ) => {
      const cleanPatch: Record<string, unknown> = {};
      if (patch.date !== undefined) cleanPatch.date = patch.date;
      if (patch.sessionNumber !== undefined) cleanPatch.sessionNumber = Number(patch.sessionNumber);
      if (patch.modality !== undefined) cleanPatch.modality = patch.modality;
      if (
        typeof patch.workDurationMinutes === 'number' &&
        Number.isFinite(patch.workDurationMinutes)
      ) {
        cleanPatch.workDurationMinutes = Math.round(patch.workDurationMinutes);
      }
      if (patch.painEva !== undefined) cleanPatch.painEva = Number(patch.painEva);
      if (patch.mobilityNotes !== undefined) cleanPatch.mobilityNotes = patch.mobilityNotes.trim();
      if (patch.treatmentPerformed !== undefined) {
        cleanPatch.treatmentPerformed = patch.treatmentPerformed.trim();
      }
      if (patch.nextPlan !== undefined) cleanPatch.nextPlan = patch.nextPlan.trim();
      if (patch.therapiesUsed !== undefined) {
        cleanPatch.therapiesUsed = patch.therapiesUsed.map((t) => t.trim()).filter(Boolean);
      }
      if (patch.exercisesPerformed !== undefined) {
        cleanPatch.exercisesPerformed = patch.exercisesPerformed
          .filter((ex) => ex.name.trim().length > 0)
          .map((ex, idx) => ({
            id: ex.id?.trim() ? ex.id.trim() : `${evolutionId}-ex-${idx + 1}`,
            name: ex.name.trim(),
            ...(ex.sets?.trim() ? { sets: ex.sets.trim() } : {}),
            ...(ex.reps?.trim() ? { reps: ex.reps.trim() } : {}),
            ...(ex.load?.trim() ? { load: ex.load.trim() } : {}),
            ...(ex.notes?.trim() ? { notes: ex.notes.trim() } : {}),
          }));
      }

      const path = `patients/${patientId}/evolutions/${evolutionId}`;
      try {
        await updateDoc(doc(db, `patients/${patientId}/evolutions`, evolutionId), cleanPatch);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [],
  );

  const deleteEvolution = useCallback(async (patientId: string, evolutionId: string) => {
    const path = `patients/${patientId}/evolutions/${evolutionId}`;
    try {
      await deleteDoc(doc(db, `patients/${patientId}/evolutions`, evolutionId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }, []);

  const buildSanitizedEvaluationSections = useCallback(
    (data: Omit<ClinicalEvaluation, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>) => {
      const clipOpt = (v: string | undefined, max: number): string | undefined => {
        if (!v) return undefined;
        const trimmed = v.trim();
        return trimmed.length > 0 ? trimmed.slice(0, max) : undefined;
      };

      const boundedAnamnesis = data.anamnesis
        ? {
            medicalDiagnosis: clipOpt(data.anamnesis.medicalDiagnosis, 500),
            chiefComplaint: clipOpt(data.anamnesis.chiefComplaint, 1000),
            presentIllness: clipOpt(data.anamnesis.presentIllness, 2500),
            morbidHistory: clipOpt(data.anamnesis.morbidHistory, 1200),
            surgicalTraumaHistory: clipOpt(data.anamnesis.surgicalTraumaHistory, 1200),
            medications: clipOpt(data.anamnesis.medications, 1000),
            habits: clipOpt(data.anamnesis.habits, 1000),
            psychosocialContext: clipOpt(data.anamnesis.psychosocialContext, 1200),
          }
        : undefined;

      const boundedPain = data.painAssessment
        ? {
            painWorstEva: data.painAssessment.painWorstEva,
            locationRadiation: clipOpt(data.painAssessment.locationRadiation, 600),
            character: data.painAssessment.character,
            behavior24h: clipOpt(data.painAssessment.behavior24h, 800),
            aggravatingFactors: clipOpt(data.painAssessment.aggravatingFactors, 600),
            relievingFactors: clipOpt(data.painAssessment.relievingFactors, 600),
          }
        : undefined;

      const boundedPhysical = data.physicalExam
        ? {
            vitalPA: clipOpt(data.physicalExam.vitalPA, 80),
            vitalFC: clipOpt(data.physicalExam.vitalFC, 80),
            vitalFR: clipOpt(data.physicalExam.vitalFR, 80),
            vitalSpO2: clipOpt(data.physicalExam.vitalSpO2, 80),
            generalState: clipOpt(data.physicalExam.generalState, 800),
            posture: clipOpt(data.physicalExam.posture, 1200),
            volumeTrophism: clipOpt(data.physicalExam.volumeTrophism, 800),
            localTemperature: clipOpt(data.physicalExam.localTemperature, 240),
            softTissues: clipOpt(data.physicalExam.softTissues, 1200),
            edemaMeasurement: clipOpt(data.physicalExam.edemaMeasurement, 800),
          }
        : undefined;

      const boundedNeuro = data.neuroMsk
        ? {
            ...data.neuroMsk,
            endFeel: clipOpt(data.neuroMsk.endFeel, 240),
            strengthNotes: clipOpt(data.neuroMsk.strengthNotes, 1000),
            flexibility: clipOpt(data.neuroMsk.flexibility, 1000),
            neuroSensitivity: clipOpt(data.neuroMsk.neuroSensitivity, 800),
            neuroReflexes: clipOpt(data.neuroMsk.neuroReflexes, 800),
            neuroToneAshworth: clipOpt(data.neuroMsk.neuroToneAshworth, 400),
            specialTests: clipOpt(data.neuroMsk.specialTests, 1500),
            gaitAnalysis: clipOpt(data.neuroMsk.gaitAnalysis, 1200),
            functionalNotes: clipOpt(data.neuroMsk.functionalNotes, 1200),
          }
        : undefined;

      const boundedBodyComp = data.bodyComposition
        ? {
            ...data.bodyComposition,
            notes: clipOpt(data.bodyComposition.notes, 800),
          }
        : undefined;

      return {
        anamnesis: stripUndefinedEntries(boundedAnamnesis),
        painAssessment: stripUndefinedEntries(boundedPain),
        physicalExam: stripUndefinedEntries(boundedPhysical),
        neuroMsk: stripUndefinedEntries(boundedNeuro),
        bodyComposition: stripUndefinedEntries(boundedBodyComp),
      };
    },
    [],
  );

  const addEvaluation = useCallback(
    async (
      patientId: string,
      data: Omit<ClinicalEvaluation, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>,
    ) => {
      if (!user || user.isAnonymous) {
        throw new Error('Tu sesión de kinesiólogo no está activa. Vuelve a iniciar sesión e intenta guardar nuevamente.');
      }
      const id = createId('eval');
      const kineId = user.uid;
      const path = `patients/${patientId}/evaluations/${id}`;

      try {
        const { anamnesis, painAssessment, physicalExam, neuroMsk, bodyComposition } =
          buildSanitizedEvaluationSections(data);
        const payload: Record<string, unknown> = {
          patientId,
          kinesiologistId: kineId,
          date: data.date,
          type: data.type,
          painRestEva: Number(data.painRestEva),
          painMovementEva: Number(data.painMovementEva),
          romDegrees: Number(data.romDegrees),
          romJointLabel: data.romJointLabel.trim().slice(0, 100),
          strengthDaniels: Number(data.strengthDaniels),
          functionalTestName: data.functionalTestName.trim().slice(0, 140),
          functionalScore: Number(data.functionalScore),
          clinicalSummary: data.clinicalSummary.trim().slice(0, 1500),
          createdAt: serverTimestamp(),
        };
        if (anamnesis) payload.anamnesis = anamnesis;
        if (painAssessment) payload.painAssessment = painAssessment;
        if (physicalExam) payload.physicalExam = physicalExam;
        if (neuroMsk) payload.neuroMsk = neuroMsk;
        if (bodyComposition) payload.bodyComposition = bodyComposition;
        await setDoc(doc(db, `patients/${patientId}/evaluations`, id), payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
        throw error;
      }

      const bcWeight = data.bodyComposition?.weightKg;
      const bcHeight = data.bodyComposition?.heightCm;
      const diagnosisSync = buildPatientDiagnosisSyncPatch({
        anamnesis: data.anamnesis,
        clinicalSummary: data.clinicalSummary,
      });
      const hasWeight = typeof bcWeight === 'number' && Number.isFinite(bcWeight);
      const hasHeight = typeof bcHeight === 'number' && Number.isFinite(bcHeight);
      const hasDiagnosisSync =
        diagnosisSync.medicalDiagnosis !== undefined || diagnosisSync.diagnosis !== undefined;

      if (hasWeight || hasHeight || hasDiagnosisSync) {
        try {
          const patientSyncPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
          if (hasWeight) patientSyncPatch.weightKg = bcWeight;
          if (hasHeight) patientSyncPatch.heightCm = bcHeight;
          if (diagnosisSync.medicalDiagnosis !== undefined) {
            patientSyncPatch.medicalDiagnosis = diagnosisSync.medicalDiagnosis;
          }
          if (diagnosisSync.diagnosis !== undefined) {
            patientSyncPatch.diagnosis = diagnosisSync.diagnosis;
          }
          await updateDoc(doc(db, 'patients', patientId), patientSyncPatch);
        } catch (syncError) {
          console.error('Patient dossier sync after evaluation failed:', syncError);
        }
      }
    },
    [user, buildSanitizedEvaluationSections],
  );

  const updateEvaluation = useCallback(
    async (
      patientId: string,
      evaluationId: string,
      data: Omit<ClinicalEvaluation, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>,
    ) => {
      if (!user || user.isAnonymous) {
        throw new Error('Tu sesión de kinesiólogo no está activa. Vuelve a iniciar sesión e intenta guardar nuevamente.');
      }
      const path = `patients/${patientId}/evaluations/${evaluationId}`;
      const existingEvals = cloudData.evaluations[patientId] ?? [];
      const existingEval = existingEvals.find((e) => e.id === evaluationId);

      try {
        const { anamnesis, painAssessment, physicalExam, neuroMsk, bodyComposition } =
          buildSanitizedEvaluationSections(data);
        const updatePayload: Record<string, unknown> = {
          date: data.date,
          type: data.type,
          painRestEva: Number(data.painRestEva),
          painMovementEva: Number(data.painMovementEva),
          romDegrees: Number(data.romDegrees),
          romJointLabel: data.romJointLabel.trim().slice(0, 100),
          strengthDaniels: Number(data.strengthDaniels),
          functionalTestName: data.functionalTestName.trim().slice(0, 140),
          functionalScore: Number(data.functionalScore),
          clinicalSummary: data.clinicalSummary.trim().slice(0, 1500),
          anamnesis: anamnesis ?? deleteField(),
          painAssessment: painAssessment ?? deleteField(),
          physicalExam: physicalExam ?? deleteField(),
          neuroMsk: neuroMsk ?? deleteField(),
          bodyComposition: bodyComposition ?? deleteField(),
        };
        await updateDoc(doc(db, `patients/${patientId}/evaluations`, evaluationId), updatePayload);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
        throw error;
      }

      // Sync patient dossier when editing the latest evaluation, or when filling missing weight/height
      const otherEvals = existingEvals.filter((e) => e.id !== evaluationId);
      const latestOther = [...otherEvals].sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
      )[0];
      const isLatestEvaluation =
        !latestOther ||
        data.date > latestOther.date ||
        (data.date === latestOther.date &&
          (existingEval?.createdAt ?? '') >= latestOther.createdAt);

      const currentPatient = cloudData.patients.find((p) => p.id === patientId);
      const bcWeight = data.bodyComposition?.weightKg;
      const bcHeight = data.bodyComposition?.heightCm;
      const hasWeight = typeof bcWeight === 'number' && Number.isFinite(bcWeight);
      const hasHeight = typeof bcHeight === 'number' && Number.isFinite(bcHeight);

      const patientSyncPatch: Record<string, unknown> = {};
      if (hasWeight && (isLatestEvaluation || currentPatient?.weightKg === undefined)) {
        patientSyncPatch.weightKg = bcWeight;
      }
      if (hasHeight && (isLatestEvaluation || currentPatient?.heightCm === undefined)) {
        patientSyncPatch.heightCm = bcHeight;
      }
      if (isLatestEvaluation) {
        const diagnosisSync = buildPatientDiagnosisSyncPatch({
          anamnesis: data.anamnesis,
          clinicalSummary: data.clinicalSummary,
        });
        if (diagnosisSync.medicalDiagnosis !== undefined) {
          patientSyncPatch.medicalDiagnosis = diagnosisSync.medicalDiagnosis;
        }
        if (diagnosisSync.diagnosis !== undefined) {
          patientSyncPatch.diagnosis = diagnosisSync.diagnosis;
        }
      }

      if (Object.keys(patientSyncPatch).length > 0) {
        try {
          await updateDoc(doc(db, 'patients', patientId), {
            ...patientSyncPatch,
            updatedAt: serverTimestamp(),
          });
        } catch (syncError) {
          console.error('Patient dossier sync after evaluation update failed:', syncError);
        }
      }
    },
    [user, cloudData.evaluations, cloudData.patients, buildSanitizedEvaluationSections],
  );

  const addBodyComposition = useCallback(
    async (
      patientId: string,
      data: Omit<BodyCompositionRecord, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>,
    ) => {
      if (!user || user.isAnonymous) {
        throw new Error('Tu sesión de kinesiólogo no está activa. Vuelve a iniciar sesión e intenta guardar nuevamente.');
      }
      const id = createId('bc');
      const kineId = user.uid;
      const path = `patients/${patientId}/bodyCompositions/${id}`;

      try {
        const payload: Record<string, unknown> = {
          patientId,
          kinesiologistId: kineId,
          date: data.date,
          weightKg: Number(data.weightKg),
          createdAt: serverTimestamp(),
        };
        const optionalNumericKeys: Array<keyof typeof data> = [
          'heightCm',
          'fatFreeMassKg',
          'bodyScore',
          'bodyFatPercent',
          'totalFatMassKg',
          'visceralFatLevel',
          'muscleMassKg',
          'musclePercent',
          'skeletalMuscleMassKg',
          'proteinMassKg',
          'proteinPercent',
          'bodyWaterKg',
          'bodyWaterPercent',
          'boneMineralMassKg',
          'boneMineralPercent',
        ];
        for (const key of optionalNumericKeys) {
          const val = data[key];
          if (typeof val === 'number' && Number.isFinite(val)) {
            payload[key] = val;
          }
        }
        if (data.notes?.trim()) {
          payload.notes = data.notes.trim().slice(0, 400);
        }
        await setDoc(doc(db, `patients/${patientId}/bodyCompositions`, id), payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
        throw error;
      }

      try {
        const patientSyncPatch: Record<string, unknown> = {
          weightKg: Number(data.weightKg),
          updatedAt: serverTimestamp(),
        };
        if (typeof data.heightCm === 'number' && Number.isFinite(data.heightCm)) {
          patientSyncPatch.heightCm = data.heightCm;
        }
        await updateDoc(doc(db, 'patients', patientId), patientSyncPatch);
      } catch (syncError) {
        console.error('Patient weight/height sync after body composition failed:', syncError);
      }
    },
    [user],
  );

  const deleteBodyComposition = useCallback(async (patientId: string, recordId: string) => {
    const path = `patients/${patientId}/bodyCompositions/${recordId}`;
    try {
      await deleteDoc(doc(db, `patients/${patientId}/bodyCompositions`, recordId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }, []);

  const addJumpAssessment = useCallback(
    async (
      patientId: string,
      data: Omit<JumpAssessmentRecord, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>,
    ) => {
      if (!user || user.isAnonymous) {
        throw new Error('Tu sesión de kinesiólogo no está activa. Vuelve a iniciar sesión e intenta guardar nuevamente.');
      }
      const id = createId('jmp');
      const kineId = user.uid;
      const cleanProtocols = sanitizeJumpProtocols(data.protocols);

      const mirrored: Omit<JumpAssessmentRecord, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'> = {
        ...data,
        protocols: cleanProtocols,
        cmjStandardCm: data.cmjStandardCm ?? cleanProtocols?.cmj_hip?.bipodal?.jump1Cm,
        cmjStandardFlightMs:
          data.cmjStandardFlightMs ?? cleanProtocols?.cmj_hip?.bipodal?.jump1FlightMs,
        abalakovCm: data.abalakovCm ?? cleanProtocols?.cmj_free?.bipodal?.jump1Cm,
        abalakovFlightMs:
          data.abalakovFlightMs ?? cleanProtocols?.cmj_free?.bipodal?.jump1FlightMs,
        slCmjLeftCm: data.slCmjLeftCm ?? cleanProtocols?.sl_cmj_hip?.left?.jump1Cm,
        slCmjLeftFlightMs:
          data.slCmjLeftFlightMs ?? cleanProtocols?.sl_cmj_hip?.left?.jump1FlightMs,
        slCmjRightCm: data.slCmjRightCm ?? cleanProtocols?.sl_cmj_hip?.right?.jump1Cm,
        slCmjRightFlightMs:
          data.slCmjRightFlightMs ?? cleanProtocols?.sl_cmj_hip?.right?.jump1FlightMs,
        rjJump1Cm: data.rjJump1Cm ?? cleanProtocols?.rj3_hip?.bipodal?.jump1Cm,
        rjJump1FlightMs: data.rjJump1FlightMs ?? cleanProtocols?.rj3_hip?.bipodal?.jump1FlightMs,
        rjJump2Cm: data.rjJump2Cm ?? cleanProtocols?.rj3_hip?.bipodal?.jump2Cm,
        rjJump2FlightMs: data.rjJump2FlightMs ?? cleanProtocols?.rj3_hip?.bipodal?.jump2FlightMs,
        rjJump3Cm: data.rjJump3Cm ?? cleanProtocols?.rj3_hip?.bipodal?.jump3Cm,
        rjJump3FlightMs: data.rjJump3FlightMs ?? cleanProtocols?.rj3_hip?.bipodal?.jump3FlightMs,
        rjAvgContactTimeMs:
          data.rjAvgContactTimeMs ?? cleanProtocols?.rj3_hip?.bipodal?.contactTimeMs,
        notes: data.notes?.trim() ? data.notes.trim().slice(0, 400) : undefined,
      };

      const path = `patients/${patientId}/jumpAssessments/${id}`;
      try {
        const payload: Record<string, unknown> = {
          patientId,
          kinesiologistId: kineId,
          date: mirrored.date,
          createdAt: serverTimestamp(),
        };
        if (cleanProtocols) {
          payload.protocols = cleanProtocols;
        }
        const optionalNumericKeys: Array<keyof typeof mirrored> = [
          'cmjStandardCm',
          'cmjStandardFlightMs',
          'abalakovCm',
          'abalakovFlightMs',
          'slCmjLeftCm',
          'slCmjLeftFlightMs',
          'slCmjRightCm',
          'slCmjRightFlightMs',
          'rjJump1Cm',
          'rjJump1FlightMs',
          'rjJump2Cm',
          'rjJump2FlightMs',
          'rjJump3Cm',
          'rjJump3FlightMs',
          'rjAvgContactTimeMs',
        ];
        for (const key of optionalNumericKeys) {
          const val = mirrored[key];
          if (typeof val === 'number' && Number.isFinite(val)) {
            payload[key] = val;
          }
        }
        if (mirrored.notes) {
          payload.notes = mirrored.notes;
        }
        await setDoc(doc(db, `patients/${patientId}/jumpAssessments`, id), payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [user],
  );

  const deleteJumpAssessment = useCallback(
    async (patientId: string, recordId: string) => {
      const targetRecord = (cloudData.jumpAssessments[patientId] ?? []).find(
        (r) => r.id === recordId,
      );
      if (targetRecord?.protocols) {
        const videoIds = Object.values(targetRecord.protocols)
          .map((p) => p?.videoId)
          .filter((vid): vid is string => Boolean(vid));
        for (const vid of videoIds) {
          void deleteJumpVideo(vid);
          void deleteCloudJumpVideo(patientId, vid);
        }
      }

      const path = `patients/${patientId}/jumpAssessments/${recordId}`;
      try {
        await deleteDoc(doc(db, `patients/${patientId}/jumpAssessments`, recordId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [cloudData.jumpAssessments],
  );

  const logWorkout = useCallback(
    async (
      patientId: string,
      data: Omit<WorkoutLog, 'id' | 'patientId' | 'authorUid' | 'createdAt'>,
    ) => {
      if (!user) {
        throw new Error('Tu sesión no está activa. Recarga o vuelve a ingresar para guardar tu entrenamiento.');
      }
      const id = createId('log');
      const authorUid = user.uid;
      const path = `patients/${patientId}/workoutLogs/${id}`;

      try {
        await setDoc(doc(db, `patients/${patientId}/workoutLogs`, id), {
          patientId,
          exerciseId: data.exerciseId,
          exerciseTitle: data.exerciseTitle.trim().slice(0, 120),
          authorUid,
          date: data.date,
          location: data.location,
          painEva: Number(data.painEva),
          rpe: Number(data.rpe),
          completedSets: Number(data.completedSets),
          notes: (data.notes ?? '').trim().slice(0, 300),
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [user],
  );

  const addReminder = useCallback(
    async (
      patientId: string,
      data: Omit<DailyReminder, 'id' | 'patientId' | 'createdByUid' | 'createdAt' | 'updatedAt'>,
    ) => {
      if (!user) {
        throw new Error('Tu sesión no está activa. Vuelve a iniciar sesión para guardar recordatorios.');
      }
      const id = createId('rem');
      const creatorUid = user.uid;
      const path = `patients/${patientId}/reminders/${id}`;

      try {
        await setDoc(doc(db, `patients/${patientId}/reminders`, id), {
          patientId,
          createdByUid: creatorUid,
          title: data.title.trim().slice(0, 100),
          time: data.time,
          days: data.days,
          location: data.location,
          message: (data.message ?? '').trim().slice(0, 240),
          enabled: data.enabled,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [user],
  );

  const toggleReminder = useCallback(
    async (patientId: string, reminderId: string, enabled: boolean) => {
      const path = `patients/${patientId}/reminders/${reminderId}`;
      try {
        await updateDoc(doc(db, `patients/${patientId}/reminders`, reminderId), {
          enabled,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [],
  );

  const deleteReminder = useCallback(async (patientId: string, reminderId: string) => {
    const path = `patients/${patientId}/reminders/${reminderId}`;
    try {
      await deleteDoc(doc(db, `patients/${patientId}/reminders`, reminderId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }, []);

  const addAppointment = useCallback(
    async (
      data: Omit<Appointment, 'id' | 'kinesiologistId' | 'createdAt' | 'updatedAt'>,
    ): Promise<Appointment> => {
      if (!user || user.isAnonymous) {
        throw new Error('Solo el kinesiólogo puede agendar citas.');
      }
      const id = createId('appt');
      const nowIso = new Date().toISOString();
      const kineId = user.uid;

      const newAppt: Appointment = {
        ...data,
        id,
        kinesiologistId: kineId,
        patientName: data.patientName.trim().slice(0, 120),
        patientEmail: normalizeEmailAddress(data.patientEmail).slice(0, 160),
        notes: (data.notes ?? '').trim().slice(0, 300),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const path = `appointments/${id}`;
      try {
        await setDoc(doc(db, 'appointments', id), {
          kinesiologistId: kineId,
          patientId: newAppt.patientId,
          patientName: newAppt.patientName,
          patientEmail: newAppt.patientEmail,
          date: newAppt.date,
          time: newAppt.time,
          durationMinutes: Number(newAppt.durationMinutes),
          sessionType: newAppt.sessionType,
          modality: newAppt.modality,
          status: newAppt.status,
          notes: newAppt.notes ?? '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }

      return newAppt;
    },
    [user],
  );

  const updateAppointment = useCallback(
    async (
      appointmentId: string,
      patch: Partial<Omit<Appointment, 'id' | 'kinesiologistId' | 'patientId' | 'createdAt' | 'updatedAt'>>,
    ) => {
      const path = `appointments/${appointmentId}`;
      try {
        await updateDoc(doc(db, 'appointments', appointmentId), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [],
  );

  const deleteAppointment = useCallback(async (appointmentId: string) => {
    const path = `appointments/${appointmentId}`;
    try {
      await deleteDoc(doc(db, 'appointments', appointmentId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }, []);

  const saveRoutineTemplate = useCallback(
    async (
      data: Omit<SavedRoutineTemplate, 'id' | 'kinesiologistId' | 'createdAt' | 'updatedAt'>,
    ): Promise<SavedRoutineTemplate> => {
      if (!user || user.isAnonymous || !isKinesiologistAccount) {
        throw new Error('Solo el kinesiólogo puede guardar rutinas en la biblioteca.');
      }
      const cleanTitle = data.title.trim().slice(0, 120);
      if (cleanTitle.length < 2) {
        throw new Error('Ingresa un nombre válido para la rutina (mínimo 2 caracteres).');
      }
      const cleanExercises = sanitizeSavedRoutineExercises(data.exercises);
      if (cleanExercises.length === 0) {
        throw new Error('La rutina debe contener al menos 1 ejercicio válido.');
      }

      const id = createId('rtpl');
      const nowIso = new Date().toISOString();
      const kineId = user.uid;

      const cleanHttps = (raw?: string): string | undefined => {
        const trimmed = (raw ?? '').trim().slice(0, 500);
        return trimmed && /^https:\/\/.+$/.test(trimmed) ? trimmed : undefined;
      };
      const cleanId = (raw?: string): string | undefined => {
        const trimmed = (raw ?? '').trim().slice(0, 128);
        return trimmed && /^[a-zA-Z0-9_-]+$/.test(trimmed) ? trimmed : undefined;
      };

      const sourcePatientId = cleanId(data.sourcePatientId);
      const timeOfDay = normalizeRoutineTimeOfDay(data.timeOfDay);
      const routineVideoUrl = cleanHttps(data.routineVideoUrl);
      const routineVideoId = cleanId(data.routineVideoId);
      const routineVideoName = (data.routineVideoName ?? '').trim().slice(0, 140) || undefined;

      const payload: Record<string, unknown> = {
        kinesiologistId: kineId,
        title: cleanTitle,
        location: data.location,
        exercises: cleanExercises,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (sourcePatientId) payload.sourcePatientId = sourcePatientId;
      if (timeOfDay) payload.timeOfDay = timeOfDay;
      if (data.scheduleMode === 'daily' || data.scheduleMode === 'dates') {
        payload.scheduleMode = data.scheduleMode;
      }
      if (routineVideoUrl) payload.routineVideoUrl = routineVideoUrl;
      if (routineVideoId) payload.routineVideoId = routineVideoId;
      if (routineVideoName) payload.routineVideoName = routineVideoName;

      const path = `routineTemplates/${id}`;
      try {
        await setDoc(doc(db, 'routineTemplates', id), payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
        throw error;
      }

      return {
        id,
        kinesiologistId: kineId,
        sourcePatientId,
        title: cleanTitle,
        location: data.location,
        timeOfDay,
        scheduleMode: data.scheduleMode,
        routineVideoUrl,
        routineVideoId,
        routineVideoName,
        exercises: cleanExercises,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    },
    [user, isKinesiologistAccount],
  );

  const deleteRoutineTemplate = useCallback(async (templateId: string) => {
    const path = `routineTemplates/${templateId}`;
    try {
      await deleteDoc(doc(db, 'routineTemplates', templateId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }, []);

  const sendRoutineToPatient = useCallback(
    async (
      targetPatientId: string,
      input: {
        sourcePatientId?: string;
        routineTitle: string;
        location: ExerciseLocation;
        timeOfDay?: RoutineTimeOfDay;
        scheduleMode: ExerciseScheduleMode;
        scheduledDates?: string[];
        dailyStartDate?: string;
        routineVideoUrl?: string;
        routineVideoId?: string;
        routineVideoName?: string;
        exercises: SavedRoutineExerciseItem[];
      },
    ): Promise<number> => {
      if (!user || user.isAnonymous || !isKinesiologistAccount) {
        throw new Error('Solo el kinesiólogo puede enviar rutinas a pacientes.');
      }

      const cleanExercises = sanitizeSavedRoutineExercises(input.exercises);
      if (cleanExercises.length === 0) {
        throw new Error('La rutina no tiene ejercicios válidos para enviar.');
      }

      const cleanDates =
        input.scheduleMode === 'dates'
          ? Array.from(new Set((input.scheduledDates ?? []).map((d) => d.trim()).filter(Boolean))).sort()
          : [];
      if (input.scheduleMode === 'dates' && cleanDates.length === 0) {
        throw new Error('Selecciona al menos un día para enviar esta rutina.');
      }

      // Clone cloud MP4 videos when assigning across different patients (deduplicated per sourceVideoId)
      const clonedVideoMap = new Map<string, { videoId: string; videoName: string }>();
      const resolveVideoId = async (
        vid?: string,
        fallbackName?: string,
      ): Promise<{ videoId: string; videoName: string } | null> => {
        if (!vid) return null;
        if (clonedVideoMap.has(vid)) {
          return clonedVideoMap.get(vid) ?? null;
        }
        const resolved = await cloneCloudJumpVideo(
          input.sourcePatientId,
          targetPatientId,
          vid,
          fallbackName,
        );
        if (resolved) {
          clonedVideoMap.set(vid, resolved);
        }
        return resolved;
      };

      const resolvedRoutineMp4 = await resolveVideoId(
        input.routineVideoId,
        input.routineVideoName,
      );

      const newRoutineId = createId('rut');
      const frequencyLabel =
        input.scheduleMode === 'daily'
          ? 'Todos los días (rutina diaria)'
          : cleanDates.length === 1
            ? '1 día programado'
            : `${cleanDates.length} días programados`;

      let createdCount = 0;
      for (let idx = 0; idx < cleanExercises.length; idx += 1) {
        const ex = cleanExercises[idx];
        const clonedVideos: ExerciseVideoAttachment[] = [];

        for (const v of ex.videos ?? []) {
          if (v.videoId) {
            const cloned = await resolveVideoId(v.videoId, v.videoName);
            if (cloned) {
              clonedVideos.push({
                id: v.id,
                ...(v.label ? { label: v.label } : {}),
                videoId: cloned.videoId,
                videoName: cloned.videoName,
              });
            }
          } else if (v.videoUrl) {
            clonedVideos.push(v);
          }
        }

        const primaryVideo = clonedVideos[0];
        await addExercise(targetPatientId, {
          routineId: newRoutineId,
          routineTitle: input.routineTitle.trim().slice(0, 120),
          routineOrder: idx,
          timeOfDay: normalizeRoutineTimeOfDay(input.timeOfDay),
          scheduleMode: input.scheduleMode,
          dailyStartDate:
            input.scheduleMode === 'daily' ? input.dailyStartDate : undefined,
          routineVideoUrl: input.routineVideoUrl,
          routineVideoId: resolvedRoutineMp4?.videoId,
          routineVideoName: resolvedRoutineMp4?.videoName ?? input.routineVideoName,
          title: ex.title,
          location: input.location,
          category: ex.category,
          sets: ex.sets,
          reps: ex.reps,
          restSeconds: ex.restSeconds,
          load: ex.load,
          frequency: frequencyLabel,
          tips: ex.tips,
          caution: ex.caution,
          videos: clonedVideos.length > 0 ? clonedVideos : undefined,
          videoUrl: primaryVideo?.videoUrl,
          videoId: primaryVideo?.videoId,
          videoName: primaryVideo?.videoName,
          scheduledDates: input.scheduleMode === 'dates' ? cleanDates : undefined,
          active: true,
        });
        createdCount += 1;
      }

      return createdCount;
    },
    [user, isKinesiologistAccount, addExercise],
  );

  const upsertDailyCheckIn = useCallback(
    async (
      patientId: string,
      date: string,
      patch: {
        wellness?: WellnessScores;
        rpe?: number;
        waterMl?: number;
        waterGoalMl?: number;
      },
    ) => {
      if (!user) {
        throw new Error('Tu sesión no está activa. Vuelve a ingresar para guardar tu chequeo diario.');
      }
      const checkInId = `chk-${date}`;
      const authorUid = user.uid;
      const patientRecord = cloudData.patients.find((p) => p.id === patientId);
      const defaultGoal = calculateWaterGoalMl(patientRecord?.weightKg);
      const existingList = cloudData.dailyCheckIns[patientId] ?? [];
      const existing = existingList.find((c) => c.date === date || c.id === checkInId);

      const hasExistingWellness = Boolean(existing?.wellness);
      const hasExistingRpe = typeof existing?.rpe === 'number';

      const nextWellness = hasExistingWellness ? existing?.wellness : patch.wellness;
      const nextWellnessTotal = hasExistingWellness
        ? existing?.wellnessTotal
        : nextWellness
          ? calculateWellnessTotal(nextWellness)
          : undefined;
      const nextRpe = hasExistingRpe
        ? existing?.rpe
        : patch.rpe !== undefined
          ? Math.round(patch.rpe)
          : undefined;
      const nextWaterMl =
        patch.waterMl !== undefined
          ? Math.max(0, Math.min(10000, Math.round(patch.waterMl)))
          : (existing?.waterMl ?? 0);
      const nextWaterGoalMl =
        patch.waterGoalMl !== undefined
          ? Math.max(1000, Math.min(6000, Math.round(patch.waterGoalMl)))
          : (existing?.waterGoalMl ?? defaultGoal);

      const path = `patients/${patientId}/dailyCheckIns/${checkInId}`;
      try {
        if (existing) {
          const updatePayload: Record<string, unknown> = {
            authorUid,
            waterMl: nextWaterMl,
            waterGoalMl: nextWaterGoalMl,
            updatedAt: serverTimestamp(),
          };
          if (!hasExistingWellness && nextWellness && nextWellnessTotal !== undefined) {
            updatePayload.wellness = nextWellness;
            updatePayload.wellnessTotal = nextWellnessTotal;
          }
          if (!hasExistingRpe && nextRpe !== undefined) {
            updatePayload.rpe = nextRpe;
          }
          await updateDoc(doc(db, `patients/${patientId}/dailyCheckIns`, checkInId), updatePayload);
        } else {
          const createPayload: Record<string, unknown> = {
            patientId,
            authorUid,
            date,
            waterMl: nextWaterMl,
            waterGoalMl: nextWaterGoalMl,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (nextWellness && nextWellnessTotal !== undefined) {
            createPayload.wellness = nextWellness;
            createPayload.wellnessTotal = nextWellnessTotal;
          }
          if (nextRpe !== undefined) {
            createPayload.rpe = nextRpe;
          }
          await setDoc(doc(db, `patients/${patientId}/dailyCheckIns`, checkInId), createPayload);
        }
      } catch (error) {
        handleFirestoreError(error, existing ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [user, cloudData.patients, cloudData.dailyCheckIns],
  );

  const getExercises = useCallback(
    (patientId: string) => cloudData.exercises[patientId] ?? [],
    [cloudData.exercises],
  );
  const getEvolutions = useCallback(
    (patientId: string) => cloudData.evolutions[patientId] ?? [],
    [cloudData.evolutions],
  );
  const getEvaluations = useCallback(
    (patientId: string) => cloudData.evaluations[patientId] ?? [],
    [cloudData.evaluations],
  );
  const getBodyCompositions = useCallback(
    (patientId: string) => cloudData.bodyCompositions[patientId] ?? [],
    [cloudData.bodyCompositions],
  );
  const getJumpAssessments = useCallback(
    (patientId: string) => cloudData.jumpAssessments[patientId] ?? [],
    [cloudData.jumpAssessments],
  );
  const getWorkoutLogs = useCallback(
    (patientId: string) => cloudData.workoutLogs[patientId] ?? [],
    [cloudData.workoutLogs],
  );
  const getReminders = useCallback(
    (patientId: string) => cloudData.reminders[patientId] ?? [],
    [cloudData.reminders],
  );
  const getDailyCheckIns = useCallback(
    (patientId: string) => cloudData.dailyCheckIns[patientId] ?? [],
    [cloudData.dailyCheckIns],
  );

  const value: ClinicalStoreContextValue = {
    mode,
    role,
    canSwitchRole,
    isKinesiologistAccount,
    isCodeLinkedSession,
    authReady,
    user,
    authError,
    clearAuthError,
    isLoadingCloud,
    patients: cloudData.patients,
    appointments: cloudData.appointments,
    routineTemplates: cloudData.routineTemplates,
    selectedPatientId,
    setSelectedPatientId,
    setRole: handleSetRole,
    signInWithGoogle,
    signInWithAccessCode,
    signOutUser,
    ensurePatientAccessPass,
    regeneratePatientAccessCode,
    wipeCloudDatabase,
    getExercises,
    getEvolutions,
    getEvaluations,
    getBodyCompositions,
    getJumpAssessments,
    getWorkoutLogs,
    getReminders,
    getDailyCheckIns,
    allExercisesByPatient: cloudData.exercises,
    allEvolutionsByPatient: cloudData.evolutions,
    allEvaluationsByPatient: cloudData.evaluations,
    allBodyCompositionsByPatient: cloudData.bodyCompositions,
    allJumpAssessmentsByPatient: cloudData.jumpAssessments,
    allWorkoutLogsByPatient: cloudData.workoutLogs,
    allRemindersByPatient: cloudData.reminders,
    allDailyCheckInsByPatient: cloudData.dailyCheckIns,
    addPatient,
    updatePatient,
    deletePatient,
    addExercise,
    updateExercise,
    deleteExercise,
    addEvolution,
    updateEvolution,
    deleteEvolution,
    addEvaluation,
    updateEvaluation,
    addBodyComposition,
    deleteBodyComposition,
    addJumpAssessment,
    deleteJumpAssessment,
    logWorkout,
    addReminder,
    toggleReminder,
    deleteReminder,
    addAppointment,
    updateAppointment,
    deleteAppointment,
    saveRoutineTemplate,
    deleteRoutineTemplate,
    sendRoutineToPatient,
    upsertDailyCheckIn,
  };

  return <ClinicalStoreContext.Provider value={value}>{children}</ClinicalStoreContext.Provider>;
}

export function useClinicalStore() {
  const ctx = useContext(ClinicalStoreContext);
  if (!ctx) throw new Error('useClinicalStore must be used within ClinicalStoreProvider');
  return ctx;
}
