import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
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
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { createSeedDataset } from '../data/seedData';
import { buildPatientDiagnosisSyncPatch, sanitizeAffectedAreas } from '../utils/clinicalMath';
import type {
  AppRole,
  Appointment,
  BodyCompositionRecord,
  ClinicalDataset,
  ClinicalEvaluation,
  ClinicalEvolution,
  DailyReminder,
  DataMode,
  Patient,
  PrescribedExercise,
  WorkoutLog,
} from '../types/clinical';

const DEMO_STORAGE_KEY = 'franco_rlopez_kine_v16';

function stripUndefinedEntries<T extends object>(obj: T | undefined): Record<string, unknown> | undefined {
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

function loadDemoDataset(): ClinicalDataset {
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ClinicalDataset;
      if (
        parsed &&
        Array.isArray(parsed.patients) &&
        parsed.patients.length > 0 &&
        parsed.patients.every((p) => typeof p.birthDate === 'string' && typeof p.healthInsurance === 'string')
      ) {
        return {
          ...parsed,
          appointments: Array.isArray(parsed.appointments)
            ? parsed.appointments
            : createSeedDataset().appointments,
          bodyCompositions:
            parsed.bodyCompositions && typeof parsed.bodyCompositions === 'object'
              ? parsed.bodyCompositions
              : createSeedDataset().bodyCompositions,
        };
      }
    }
  } catch {
    // Fallback to fresh seed data
  }
  return createSeedDataset();
}

interface ClinicalStoreContextValue {
  mode: DataMode;
  role: AppRole;
  authReady: boolean;
  user: User | null;
  authError: string | null;
  isLoadingCloud: boolean;
  patients: Patient[];
  appointments: Appointment[];
  selectedPatientId: string | null;
  setSelectedPatientId: (id: string | null) => void;
  setRole: (role: AppRole) => void;
  enterDemoMode: (initialRole?: AppRole, patientId?: string) => void;
  exitToGateway: () => void;
  signInWithGoogle: (preferredRole?: AppRole) => Promise<void>;
  signOutUser: () => Promise<void>;
  resetDemoData: () => void;
  seedCloudDemoData: () => Promise<void>;
  getExercises: (patientId: string) => PrescribedExercise[];
  getEvolutions: (patientId: string) => ClinicalEvolution[];
  getEvaluations: (patientId: string) => ClinicalEvaluation[];
  getBodyCompositions: (patientId: string) => BodyCompositionRecord[];
  getWorkoutLogs: (patientId: string) => WorkoutLog[];
  getReminders: (patientId: string) => DailyReminder[];
  allExercisesByPatient: Record<string, PrescribedExercise[]>;
  allEvolutionsByPatient: Record<string, ClinicalEvolution[]>;
  allEvaluationsByPatient: Record<string, ClinicalEvaluation[]>;
  allBodyCompositionsByPatient: Record<string, BodyCompositionRecord[]>;
  allWorkoutLogsByPatient: Record<string, WorkoutLog[]>;
  allRemindersByPatient: Record<string, DailyReminder[]>;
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
  deleteEvolution: (patientId: string, evolutionId: string) => Promise<void>;
  addEvaluation: (
    patientId: string,
    data: Omit<ClinicalEvaluation, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>,
  ) => Promise<void>;
  addBodyComposition: (
    patientId: string,
    data: Omit<BodyCompositionRecord, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>,
  ) => Promise<void>;
  deleteBodyComposition: (patientId: string, recordId: string) => Promise<void>;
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
}

const ClinicalStoreContext = createContext<ClinicalStoreContextValue | null>(null);

export function ClinicalStoreProvider({ children }: { children: React.ReactNode }) {
  const initialAutostart = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1';
  }, []);

  const initialRoleParam = useMemo<AppRole>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('role') === 'patient' ? 'patient' : 'kinesiologist';
  }, []);

  const [mode, setMode] = useState<DataMode>(initialAutostart ? 'demo' : 'gateway');
  const [role, setRole] = useState<AppRole>(initialRoleParam);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoadingCloud, setIsLoadingCloud] = useState(false);

  const [demoData, setDemoData] = useState<ClinicalDataset>(() => loadDemoDataset());
  const [cloudData, setCloudData] = useState<ClinicalDataset>({
    patients: [],
    appointments: [],
    exercises: {},
    evolutions: {},
    evaluations: {},
    bodyCompositions: {},
    workoutLogs: {},
    reminders: {},
  });

  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(() => {
    const loaded = loadDemoDataset();
    return loaded.patients[0]?.id ?? null;
  });

  // Persist demo data to localStorage
  useEffect(() => {
    if (mode !== 'demo') return;
    try {
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(demoData));
    } catch {
      // Ignore storage quota errors in restricted frames
    }
  }, [demoData, mode]);

  // Auth Readiness Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        setMode('cloud');
      }
    });
    return unsub;
  }, []);

  // Firestore live listener for patients (only when authenticated & in cloud mode)
  const uid = user?.uid ?? null;
  const userEmail = user?.email ?? null;

  useEffect(() => {
    if (mode !== 'cloud' || !authReady || !uid) return;
    setIsLoadingCloud(true);

    const patientsRef = collection(db, 'patients');
    const q =
      role === 'kinesiologist'
        ? query(patientsRef, where('kinesiologistId', '==', uid), limit(50))
        : query(patientsRef, where('patientEmail', '==', userEmail ?? ''), limit(10));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: Patient[] = snapshot.docs.map((d) => {
          const raw = d.data();
          return {
            id: d.id,
            kinesiologistId: raw.kinesiologistId,
            kinesiologistName: raw.kinesiologistName,
            patientUid: raw.patientUid,
            patientEmail: raw.patientEmail ?? '',
            fullName: raw.fullName,
            documentId: raw.documentId,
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
            phone: raw.phone,
            medicalDiagnosis:
              typeof raw.medicalDiagnosis === 'string' && raw.medicalDiagnosis.trim().length > 0
                ? raw.medicalDiagnosis
                : undefined,
            diagnosis: raw.diagnosis,
            affectedArea:
              typeof raw.affectedArea === 'string' && raw.affectedArea.trim().length > 0
                ? raw.affectedArea
                : undefined,
            affectedAreas: Array.isArray(raw.affectedAreas)
              ? sanitizeAffectedAreas(raw.affectedAreas)
              : undefined,
            phase: raw.phase,
            status: raw.status,
            goals: raw.goals ?? '',
            planTotalSessions: typeof raw.planTotalSessions === 'number' ? raw.planTotalSessions : 10,
            weeklyTargetSessions: typeof raw.weeklyTargetSessions === 'number' ? raw.weeklyTargetSessions : 3,
            accessCode: raw.accessCode,
            createdAt: timestampToIso(raw.createdAt),
            updatedAt: timestampToIso(raw.updatedAt),
          };
        });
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
  }, [mode, authReady, uid, userEmail, role]);

  // Firestore live listener for scheduled appointments
  useEffect(() => {
    if (mode !== 'cloud' || !authReady || !uid) return;

    const appointmentsRef = collection(db, 'appointments');
    const q =
      role === 'kinesiologist'
        ? query(appointmentsRef, where('kinesiologistId', '==', uid), limit(100))
        : query(appointmentsRef, where('patientEmail', '==', userEmail ?? ''), limit(30));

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
  }, [mode, authReady, uid, userEmail, role]);

  // Firestore subcollection live listeners for the active selected patient
  useEffect(() => {
    if (mode !== 'cloud' || !authReady || !uid || !selectedPatientId) return;

    const pid = selectedPatientId;
    const unsubs: Array<() => void> = [];

    const bindSubcollection = <T,>(
      subName: 'exercises' | 'evolutions' | 'evaluations' | 'bodyCompositions' | 'workoutLogs' | 'reminders',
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
      title: String(r.title),
      location: r.location as PrescribedExercise['location'],
      category: String(r.category),
      sets: Number(r.sets),
      reps: String(r.reps),
      restSeconds: Number(r.restSeconds),
      load: r.load ? String(r.load) : undefined,
      frequency: String(r.frequency),
      tips: String(r.tips),
      caution: r.caution ? String(r.caution) : undefined,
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

    return () => {
      for (const fn of unsubs) fn();
    };
  }, [mode, authReady, uid, selectedPatientId]);

  const activeData = mode === 'cloud' ? cloudData : demoData;

  const enterDemoMode = useCallback(
    (initialRole: AppRole = 'kinesiologist', patientId?: string) => {
      setRole(initialRole);
      setMode('demo');
      if (patientId) {
        setSelectedPatientId(patientId);
      } else if (!selectedPatientId || !demoData.patients.some((p) => p.id === selectedPatientId)) {
        setSelectedPatientId(demoData.patients[0]?.id ?? null);
      }
    },
    [demoData.patients, selectedPatientId],
  );

  const exitToGateway = useCallback(() => {
    setMode('gateway');
  }, []);

  const signInWithGoogle = useCallback(async (preferredRole: AppRole = 'kinesiologist') => {
    setAuthError(null);
    try {
      setRole(preferredRole);
      const res = await signInWithPopup(auth, googleProvider);
      if (res.user) {
        setMode('cloud');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo completar el inicio de sesión.';
      if (msg.includes('popup-closed-by-user')) {
        setAuthError('Se cerró la ventana de Google antes de completar el ingreso.');
      } else {
        setAuthError('No fue posible iniciar sesión con Google en este navegador. Puedes explorar el Modo Demo Conectado.');
      }
    }
  }, []);

  const signOutUser = useCallback(async () => {
    try {
      await firebaseSignOut(auth);
    } finally {
      setMode('gateway');
      setCloudData({
        patients: [],
        appointments: [],
        exercises: {},
        evolutions: {},
        evaluations: {},
        bodyCompositions: {},
        workoutLogs: {},
        reminders: {},
      });
    }
  }, []);

  const resetDemoData = useCallback(() => {
    const fresh = createSeedDataset();
    setDemoData(fresh);
    setSelectedPatientId(fresh.patients[0]?.id ?? null);
  }, []);

  const seedCloudDemoData = useCallback(async () => {
    if (mode !== 'cloud' || !user) return;
    const sample = createSeedDataset(user.uid, user.displayName || 'Klgo. Franco R López');
    const firstPatient = sample.patients[0];
    const batch = writeBatch(db);
    const pid = createId('pat');

    const seedPatientDoc: Record<string, unknown> = {
      kinesiologistId: user.uid,
      kinesiologistName: user.displayName || 'Klgo. Franco R López',
      patientEmail: firstPatient.patientEmail,
      fullName: firstPatient.fullName,
      documentId: firstPatient.documentId,
      birthDate: firstPatient.birthDate,
      age: firstPatient.age,
      healthInsurance: firstPatient.healthInsurance,
      phone: firstPatient.phone ?? '',
      diagnosis: firstPatient.diagnosis,
      phase: firstPatient.phase,
      status: firstPatient.status,
      goals: firstPatient.goals,
      planTotalSessions: firstPatient.planTotalSessions ?? 10,
      weeklyTargetSessions: firstPatient.weeklyTargetSessions ?? 3,
      accessCode: firstPatient.accessCode,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (firstPatient.medicalDiagnosis && firstPatient.medicalDiagnosis.trim().length > 0) {
      seedPatientDoc.medicalDiagnosis = firstPatient.medicalDiagnosis.trim().slice(0, 300);
    }
    if (firstPatient.sex) {
      seedPatientDoc.sex = firstPatient.sex;
    }
    if (firstPatient.affectedArea) {
      seedPatientDoc.affectedArea = firstPatient.affectedArea;
    }
    if (Array.isArray(firstPatient.affectedAreas)) {
      seedPatientDoc.affectedAreas = sanitizeAffectedAreas(firstPatient.affectedAreas);
    }
    if (typeof firstPatient.weightKg === 'number' && Number.isFinite(firstPatient.weightKg)) {
      seedPatientDoc.weightKg = firstPatient.weightKg;
    }
    if (typeof firstPatient.heightCm === 'number' && Number.isFinite(firstPatient.heightCm)) {
      seedPatientDoc.heightCm = firstPatient.heightCm;
    }
    batch.set(doc(db, 'patients', pid), seedPatientDoc);

    // Keep explicit seed compact (<= 10 docs total)
    const exs = sample.exercises[firstPatient.id].slice(0, 3);
    for (const ex of exs) {
      const exPayload: Record<string, unknown> = {
        patientId: pid,
        kinesiologistId: user.uid,
        title: ex.title,
        location: ex.location,
        category: ex.category,
        sets: ex.sets,
        reps: ex.reps,
        restSeconds: ex.restSeconds,
        load: ex.load ?? '',
        frequency: ex.frequency,
        tips: ex.tips,
        caution: ex.caution ?? '',
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (ex.scheduledDates && ex.scheduledDates.length > 0) {
        exPayload.scheduledDates = ex.scheduledDates;
      }
      batch.set(doc(db, `patients/${pid}/exercises`, createId('ex')), exPayload);
    }

    const evs = sample.evaluations[firstPatient.id].slice(0, 2);
    for (const ev of evs) {
      const anamnesis = stripUndefinedEntries(ev.anamnesis);
      const painAssessment = stripUndefinedEntries(ev.painAssessment);
      const physicalExam = stripUndefinedEntries(ev.physicalExam);
      const neuroMsk = stripUndefinedEntries(ev.neuroMsk);
      const bodyComposition = stripUndefinedEntries(ev.bodyComposition);
      const payload: Record<string, unknown> = {
        patientId: pid,
        kinesiologistId: user.uid,
        date: ev.date,
        type: ev.type,
        painRestEva: ev.painRestEva,
        painMovementEva: ev.painMovementEva,
        romDegrees: ev.romDegrees,
        romJointLabel: ev.romJointLabel,
        strengthDaniels: ev.strengthDaniels,
        functionalTestName: ev.functionalTestName,
        functionalScore: ev.functionalScore,
        clinicalSummary: ev.clinicalSummary,
        createdAt: serverTimestamp(),
      };
      if (anamnesis) payload.anamnesis = anamnesis;
      if (painAssessment) payload.painAssessment = painAssessment;
      if (physicalExam) payload.physicalExam = physicalExam;
      if (neuroMsk) payload.neuroMsk = neuroMsk;
      if (bodyComposition) payload.bodyComposition = bodyComposition;
      batch.set(doc(db, `patients/${pid}/evaluations`, createId('eval')), payload);
    }

    const evo = sample.evolutions[firstPatient.id][0];
    if (evo) {
      const evoPayload: Record<string, unknown> = {
        patientId: pid,
        kinesiologistId: user.uid,
        date: evo.date,
        sessionNumber: evo.sessionNumber,
        painEva: evo.painEva,
        mobilityNotes: evo.mobilityNotes,
        treatmentPerformed: evo.treatmentPerformed,
        nextPlan: evo.nextPlan ?? '',
        createdAt: serverTimestamp(),
      };
      if (evo.modality) evoPayload.modality = evo.modality;
      if (evo.therapiesUsed && evo.therapiesUsed.length > 0) {
        evoPayload.therapiesUsed = evo.therapiesUsed;
      }
      if (evo.exercisesPerformed && evo.exercisesPerformed.length > 0) {
        const cleanExercises = evo.exercisesPerformed
          .map((item) => stripUndefinedEntries(item))
          .filter((item): item is Record<string, unknown> => Boolean(item));
        if (cleanExercises.length > 0) evoPayload.exercisesPerformed = cleanExercises;
      }
      batch.set(doc(db, `patients/${pid}/evolutions`, createId('evo')), evoPayload);
    }

    const rem = sample.reminders[firstPatient.id][0];
    if (rem) {
      batch.set(doc(db, `patients/${pid}/reminders`, createId('rem')), {
        patientId: pid,
        createdByUid: user.uid,
        title: rem.title,
        time: rem.time,
        days: rem.days,
        location: rem.location,
        message: rem.message ?? '',
        enabled: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      const firstAppt = sample.appointments.find((a) => a.patientId === firstPatient.id);
      if (firstAppt) {
        const apptId = createId('appt');
        await setDoc(doc(db, 'appointments', apptId), {
          kinesiologistId: user.uid,
          patientId: pid,
          patientName: firstPatient.fullName,
          patientEmail: firstPatient.patientEmail,
          date: firstAppt.date,
          time: firstAppt.time,
          durationMinutes: firstAppt.durationMinutes,
          sessionType: firstAppt.sessionType,
          modality: firstAppt.modality,
          status: firstAppt.status,
          notes: firstAppt.notes ?? '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setSelectedPatientId(pid);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `patients/${pid}`);
    }
  }, [mode, user]);

  // --- CRUD Mutations ---

  const addPatient = useCallback(
    async (
      data: Omit<Patient, 'id' | 'kinesiologistId' | 'kinesiologistName' | 'createdAt' | 'updatedAt'>,
    ): Promise<Patient> => {
      const id = createId('pat');
      const nowIso = new Date().toISOString();
      const kineId = mode === 'cloud' && user ? user.uid : 'demo-kine-1';
      const kineName = mode === 'cloud' && user ? user.displayName || 'Klgo. Franco R López' : 'Klgo. Franco R López';

      const newPatient: Patient = {
        ...data,
        id,
        kinesiologistId: kineId,
        kinesiologistName: kineName,
        accessCode: data.accessCode.trim().toUpperCase(),
        patientEmail: data.patientEmail.trim().toLowerCase(),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (mode === 'cloud') {
        const path = `patients/${id}`;
        try {
          const patientPayload: Record<string, unknown> = {
            kinesiologistId: kineId,
            kinesiologistName: kineName,
            patientEmail: newPatient.patientEmail,
            fullName: newPatient.fullName.trim(),
            documentId: newPatient.documentId.trim(),
            birthDate: newPatient.birthDate.trim(),
            age: Number(newPatient.age),
            healthInsurance: newPatient.healthInsurance,
            phone: (newPatient.phone ?? '').trim(),
            diagnosis: newPatient.diagnosis.trim().slice(0, 800),
            phase: newPatient.phase,
            status: newPatient.status,
            goals: newPatient.goals.trim(),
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
          if (typeof newPatient.weightKg === 'number' && Number.isFinite(newPatient.weightKg)) {
            patientPayload.weightKg = newPatient.weightKg;
          }
          if (typeof newPatient.heightCm === 'number' && Number.isFinite(newPatient.heightCm)) {
            patientPayload.heightCm = newPatient.heightCm;
          }
          await setDoc(doc(db, 'patients', id), patientPayload);
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      } else {
        setDemoData((prev) => ({
          ...prev,
          patients: [newPatient, ...prev.patients],
          exercises: { ...prev.exercises, [id]: [] },
          evolutions: { ...prev.evolutions, [id]: [] },
          evaluations: { ...prev.evaluations, [id]: [] },
          bodyCompositions: { ...prev.bodyCompositions, [id]: [] },
          workoutLogs: { ...prev.workoutLogs, [id]: [] },
          reminders: { ...prev.reminders, [id]: [] },
        }));
      }
      setSelectedPatientId(id);
      return newPatient;
    },
    [mode, user],
  );

  const updatePatient = useCallback(
    async (
      patientId: string,
      patch: Partial<Omit<Patient, 'id' | 'kinesiologistId' | 'createdAt' | 'updatedAt'>>,
    ) => {
      const sanitizedPatch = Object.fromEntries(
        Object.entries(patch).filter(([, v]) => v !== undefined),
      ) as Partial<Omit<Patient, 'id' | 'kinesiologistId' | 'createdAt' | 'updatedAt'>>;

      if (mode === 'cloud') {
        const path = `patients/${patientId}`;
        try {
          await updateDoc(doc(db, 'patients', patientId), {
            ...sanitizedPatch,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      } else {
        const nowIso = new Date().toISOString();
        setDemoData((prev) => ({
          ...prev,
          patients: prev.patients.map((p) =>
            p.id === patientId ? { ...p, ...sanitizedPatch, updatedAt: nowIso } : p,
          ),
        }));
      }
    },
    [mode],
  );

  const deletePatient = useCallback(
    async (patientId: string) => {
      if (mode === 'cloud') {
        const path = `patients/${patientId}`;
        try {
          await deleteDoc(doc(db, 'patients', patientId));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, path);
        }
      } else {
        setDemoData((prev) => {
          const nextPatients = prev.patients.filter((p) => p.id !== patientId);
          const nextAppointments = prev.appointments.filter((a) => a.patientId !== patientId);
          return { ...prev, patients: nextPatients, appointments: nextAppointments };
        });
      }
      setSelectedPatientId((curr) => (curr === patientId ? null : curr));
    },
    [mode],
  );

  const addExercise = useCallback(
    async (
      patientId: string,
      data: Omit<PrescribedExercise, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt' | 'updatedAt'>,
    ) => {
      const id = createId('ex');
      const nowIso = new Date().toISOString();
      const kineId = mode === 'cloud' && user ? user.uid : 'demo-kine-1';

      const cleanScheduledDates = Array.isArray(data.scheduledDates)
        ? Array.from(new Set(data.scheduledDates.map((d) => d.trim()).filter(Boolean))).sort()
        : undefined;

      const newExercise: PrescribedExercise = {
        ...data,
        id,
        patientId,
        kinesiologistId: kineId,
        scheduledDates: cleanScheduledDates && cleanScheduledDates.length > 0 ? cleanScheduledDates : undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (mode === 'cloud') {
        const path = `patients/${patientId}/exercises/${id}`;
        try {
          const payload: Record<string, unknown> = {
            patientId,
            kinesiologistId: kineId,
            title: data.title.trim(),
            location: data.location,
            category: data.category.trim(),
            sets: Number(data.sets),
            reps: data.reps.trim(),
            restSeconds: Number(data.restSeconds),
            load: (data.load ?? '').trim(),
            frequency: data.frequency.trim(),
            tips: data.tips.trim(),
            caution: (data.caution ?? '').trim(),
            active: data.active,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (cleanScheduledDates && cleanScheduledDates.length > 0) {
            payload.scheduledDates = cleanScheduledDates;
          }
          await setDoc(doc(db, `patients/${patientId}/exercises`, id), payload);
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      } else {
        setDemoData((prev) => ({
          ...prev,
          exercises: {
            ...prev.exercises,
            [patientId]: [newExercise, ...(prev.exercises[patientId] ?? [])],
          },
        }));
      }
    },
    [mode, user],
  );

  const updateExercise = useCallback(
    async (
      patientId: string,
      exerciseId: string,
      patch: Partial<Omit<PrescribedExercise, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt' | 'updatedAt'>>,
    ) => {
      const cleanPatch: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(patch)) {
        if (v !== undefined) cleanPatch[k] = v;
      }
      if (mode === 'cloud') {
        const path = `patients/${patientId}/exercises/${exerciseId}`;
        try {
          await updateDoc(doc(db, `patients/${patientId}/exercises`, exerciseId), {
            ...cleanPatch,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      } else {
        const nowIso = new Date().toISOString();
        setDemoData((prev) => ({
          ...prev,
          exercises: {
            ...prev.exercises,
            [patientId]: (prev.exercises[patientId] ?? []).map((ex) =>
              ex.id === exerciseId ? { ...ex, ...patch, updatedAt: nowIso } : ex,
            ),
          },
        }));
      }
    },
    [mode],
  );

  const deleteExercise = useCallback(
    async (patientId: string, exerciseId: string) => {
      if (mode === 'cloud') {
        const path = `patients/${patientId}/exercises/${exerciseId}`;
        try {
          await deleteDoc(doc(db, `patients/${patientId}/exercises`, exerciseId));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, path);
        }
      } else {
        setDemoData((prev) => ({
          ...prev,
          exercises: {
            ...prev.exercises,
            [patientId]: (prev.exercises[patientId] ?? []).filter((ex) => ex.id !== exerciseId),
          },
        }));
      }
    },
    [mode],
  );

  const addEvolution = useCallback(
    async (
      patientId: string,
      data: Omit<ClinicalEvolution, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>,
    ) => {
      const id = createId('evo');
      const nowIso = new Date().toISOString();
      const kineId = mode === 'cloud' && user ? user.uid : 'demo-kine-1';

      const cleanTherapies = (data.therapiesUsed ?? []).map((t) => t.trim()).filter(Boolean);
      const cleanExercises = (data.exercisesPerformed ?? [])
        .filter((ex) => ex.name.trim().length > 0)
        .map((ex, idx) => ({
          id: ex.id?.trim() ? ex.id.trim() : `${id}-ex-${idx + 1}`,
          name: ex.name.trim(),
          ...(ex.sets?.trim() ? { sets: ex.sets.trim() } : {}),
          ...(ex.reps?.trim() ? { reps: ex.reps.trim() } : {}),
          ...(ex.load?.trim() ? { load: ex.load.trim() } : {}),
          ...(ex.notes?.trim() ? { notes: ex.notes.trim() } : {}),
        }));

      const newEvo: ClinicalEvolution = {
        ...data,
        id,
        patientId,
        kinesiologistId: kineId,
        mobilityNotes: data.mobilityNotes.trim(),
        treatmentPerformed: data.treatmentPerformed.trim(),
        nextPlan: data.nextPlan?.trim() ? data.nextPlan.trim() : undefined,
        therapiesUsed: cleanTherapies.length > 0 ? cleanTherapies : undefined,
        exercisesPerformed: cleanExercises.length > 0 ? cleanExercises : undefined,
        createdAt: nowIso,
      };

      if (mode === 'cloud') {
        const path = `patients/${patientId}/evolutions/${id}`;
        try {
          const payload: Record<string, unknown> = {
            patientId,
            kinesiologistId: kineId,
            date: data.date,
            sessionNumber: Number(data.sessionNumber),
            painEva: Number(data.painEva),
            mobilityNotes: data.mobilityNotes.trim(),
            treatmentPerformed: data.treatmentPerformed.trim(),
            nextPlan: (data.nextPlan ?? '').trim(),
            createdAt: serverTimestamp(),
          };
          if (data.modality) payload.modality = data.modality;
          if (cleanTherapies.length > 0) payload.therapiesUsed = cleanTherapies;
          if (cleanExercises.length > 0) payload.exercisesPerformed = cleanExercises;
          await setDoc(doc(db, `patients/${patientId}/evolutions`, id), payload);
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      } else {
        setDemoData((prev) => ({
          ...prev,
          evolutions: {
            ...prev.evolutions,
            [patientId]: [...(prev.evolutions[patientId] ?? []), newEvo],
          },
        }));
      }
    },
    [mode, user],
  );

  const deleteEvolution = useCallback(
    async (patientId: string, evolutionId: string) => {
      if (mode === 'cloud') {
        const path = `patients/${patientId}/evolutions/${evolutionId}`;
        try {
          await deleteDoc(doc(db, `patients/${patientId}/evolutions`, evolutionId));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, path);
        }
      } else {
        setDemoData((prev) => ({
          ...prev,
          evolutions: {
            ...prev.evolutions,
            [patientId]: (prev.evolutions[patientId] ?? []).filter((ev) => ev.id !== evolutionId),
          },
        }));
      }
    },
    [mode],
  );

  const addEvaluation = useCallback(
    async (
      patientId: string,
      data: Omit<ClinicalEvaluation, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>,
    ) => {
      const id = createId('eval');
      const nowIso = new Date().toISOString();
      const kineId = mode === 'cloud' && user ? user.uid : 'demo-kine-1';

      const newEval: ClinicalEvaluation = {
        ...data,
        id,
        patientId,
        kinesiologistId: kineId,
        createdAt: nowIso,
      };

      if (mode === 'cloud') {
        const path = `patients/${patientId}/evaluations/${id}`;
        try {
          const anamnesis = stripUndefinedEntries(data.anamnesis);
          const painAssessment = stripUndefinedEntries(data.painAssessment);
          const physicalExam = stripUndefinedEntries(data.physicalExam);
          const neuroMsk = stripUndefinedEntries(data.neuroMsk);
          const bodyComposition = stripUndefinedEntries(data.bodyComposition);
          const payload: Record<string, unknown> = {
            patientId,
            kinesiologistId: kineId,
            date: data.date,
            type: data.type,
            painRestEva: Number(data.painRestEva),
            painMovementEva: Number(data.painMovementEva),
            romDegrees: Number(data.romDegrees),
            romJointLabel: data.romJointLabel.trim(),
            strengthDaniels: Number(data.strengthDaniels),
            functionalTestName: data.functionalTestName.trim(),
            functionalScore: Number(data.functionalScore),
            clinicalSummary: data.clinicalSummary.trim(),
            createdAt: serverTimestamp(),
          };
          if (anamnesis) payload.anamnesis = anamnesis;
          if (painAssessment) payload.painAssessment = painAssessment;
          if (physicalExam) payload.physicalExam = physicalExam;
          if (neuroMsk) payload.neuroMsk = neuroMsk;
          if (bodyComposition) payload.bodyComposition = bodyComposition;
          await setDoc(doc(db, `patients/${patientId}/evaluations`, id), payload);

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
            const patientSyncPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
            if (hasWeight) {
              patientSyncPatch.weightKg = bcWeight;
            }
            if (hasHeight) {
              patientSyncPatch.heightCm = bcHeight;
            }
            if (diagnosisSync.medicalDiagnosis !== undefined) {
              patientSyncPatch.medicalDiagnosis = diagnosisSync.medicalDiagnosis;
            }
            if (diagnosisSync.diagnosis !== undefined) {
              patientSyncPatch.diagnosis = diagnosisSync.diagnosis;
            }
            await updateDoc(doc(db, 'patients', patientId), patientSyncPatch);
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      } else {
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

        setDemoData((prev) => ({
          ...prev,
          patients:
            hasWeight || hasHeight || hasDiagnosisSync
              ? prev.patients.map((p) =>
                  p.id === patientId
                    ? {
                        ...p,
                        ...(hasWeight ? { weightKg: bcWeight } : {}),
                        ...(hasHeight ? { heightCm: bcHeight } : {}),
                        ...diagnosisSync,
                        updatedAt: nowIso,
                      }
                    : p,
                )
              : prev.patients,
          evaluations: {
            ...prev.evaluations,
            [patientId]: [...(prev.evaluations[patientId] ?? []), newEval],
          },
        }));
      }
    },
    [mode, user],
  );

  const addBodyComposition = useCallback(
    async (
      patientId: string,
      data: Omit<BodyCompositionRecord, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>,
    ) => {
      const id = createId('bc');
      const nowIso = new Date().toISOString();
      const kineId = mode === 'cloud' && user ? user.uid : 'demo-kine-1';

      const cleanRecord: BodyCompositionRecord = {
        ...data,
        id,
        patientId,
        kinesiologistId: kineId,
        notes: data.notes?.trim() ? data.notes.trim() : undefined,
        createdAt: nowIso,
      };

      if (mode === 'cloud') {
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
          if (cleanRecord.notes) {
            payload.notes = cleanRecord.notes;
          }
          await setDoc(doc(db, `patients/${patientId}/bodyCompositions`, id), payload);

          // Sync latest weight (and height if provided) to the Patient clinical header
          const patientSyncPatch: Record<string, unknown> = {
            weightKg: Number(data.weightKg),
            updatedAt: serverTimestamp(),
          };
          if (typeof data.heightCm === 'number' && Number.isFinite(data.heightCm)) {
            patientSyncPatch.heightCm = data.heightCm;
          }
          await updateDoc(doc(db, 'patients', patientId), patientSyncPatch);
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      } else {
        setDemoData((prev) => ({
          ...prev,
          patients: prev.patients.map((p) =>
            p.id === patientId
              ? {
                  ...p,
                  weightKg: Number(data.weightKg),
                  ...(typeof data.heightCm === 'number' && Number.isFinite(data.heightCm)
                    ? { heightCm: data.heightCm }
                    : {}),
                  updatedAt: nowIso,
                }
              : p,
          ),
          bodyCompositions: {
            ...prev.bodyCompositions,
            [patientId]: [...(prev.bodyCompositions[patientId] ?? []), cleanRecord],
          },
        }));
      }
    },
    [mode, user],
  );

  const deleteBodyComposition = useCallback(
    async (patientId: string, recordId: string) => {
      if (mode === 'cloud') {
        const path = `patients/${patientId}/bodyCompositions/${recordId}`;
        try {
          await deleteDoc(doc(db, `patients/${patientId}/bodyCompositions`, recordId));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, path);
        }
      } else {
        setDemoData((prev) => ({
          ...prev,
          bodyCompositions: {
            ...prev.bodyCompositions,
            [patientId]: (prev.bodyCompositions[patientId] ?? []).filter((r) => r.id !== recordId),
          },
        }));
      }
    },
    [mode],
  );

  const logWorkout = useCallback(
    async (
      patientId: string,
      data: Omit<WorkoutLog, 'id' | 'patientId' | 'authorUid' | 'createdAt'>,
    ) => {
      const id = createId('log');
      const nowIso = new Date().toISOString();
      const authorUid = mode === 'cloud' && user ? user.uid : `demo-patient-${patientId}`;

      const newLog: WorkoutLog = {
        ...data,
        id,
        patientId,
        authorUid,
        createdAt: nowIso,
      };

      if (mode === 'cloud') {
        const path = `patients/${patientId}/workoutLogs/${id}`;
        try {
          await setDoc(doc(db, `patients/${patientId}/workoutLogs`, id), {
            patientId,
            exerciseId: data.exerciseId,
            exerciseTitle: data.exerciseTitle.trim(),
            authorUid,
            date: data.date,
            location: data.location,
            painEva: Number(data.painEva),
            rpe: Number(data.rpe),
            completedSets: Number(data.completedSets),
            notes: (data.notes ?? '').trim(),
            createdAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      } else {
        setDemoData((prev) => ({
          ...prev,
          workoutLogs: {
            ...prev.workoutLogs,
            [patientId]: [...(prev.workoutLogs[patientId] ?? []), newLog],
          },
        }));
      }
    },
    [mode, user],
  );

  const addReminder = useCallback(
    async (
      patientId: string,
      data: Omit<DailyReminder, 'id' | 'patientId' | 'createdByUid' | 'createdAt' | 'updatedAt'>,
    ) => {
      const id = createId('rem');
      const nowIso = new Date().toISOString();
      const creatorUid = mode === 'cloud' && user ? user.uid : 'demo-kine-1';

      const newRem: DailyReminder = {
        ...data,
        id,
        patientId,
        createdByUid: creatorUid,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (mode === 'cloud') {
        const path = `patients/${patientId}/reminders/${id}`;
        try {
          await setDoc(doc(db, `patients/${patientId}/reminders`, id), {
            patientId,
            createdByUid: creatorUid,
            title: data.title.trim(),
            time: data.time,
            days: data.days,
            location: data.location,
            message: (data.message ?? '').trim(),
            enabled: data.enabled,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      } else {
        setDemoData((prev) => ({
          ...prev,
          reminders: {
            ...prev.reminders,
            [patientId]: [...(prev.reminders[patientId] ?? []), newRem],
          },
        }));
      }
    },
    [mode, user],
  );

  const toggleReminder = useCallback(
    async (patientId: string, reminderId: string, enabled: boolean) => {
      if (mode === 'cloud') {
        const path = `patients/${patientId}/reminders/${reminderId}`;
        try {
          await updateDoc(doc(db, `patients/${patientId}/reminders`, reminderId), {
            enabled,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      } else {
        const nowIso = new Date().toISOString();
        setDemoData((prev) => ({
          ...prev,
          reminders: {
            ...prev.reminders,
            [patientId]: (prev.reminders[patientId] ?? []).map((r) =>
              r.id === reminderId ? { ...r, enabled, updatedAt: nowIso } : r,
            ),
          },
        }));
      }
    },
    [mode],
  );

  const deleteReminder = useCallback(
    async (patientId: string, reminderId: string) => {
      if (mode === 'cloud') {
        const path = `patients/${patientId}/reminders/${reminderId}`;
        try {
          await deleteDoc(doc(db, `patients/${patientId}/reminders`, reminderId));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, path);
        }
      } else {
        setDemoData((prev) => ({
          ...prev,
          reminders: {
            ...prev.reminders,
            [patientId]: (prev.reminders[patientId] ?? []).filter((r) => r.id !== reminderId),
          },
        }));
      }
    },
    [mode],
  );

  const addAppointment = useCallback(
    async (
      data: Omit<Appointment, 'id' | 'kinesiologistId' | 'createdAt' | 'updatedAt'>,
    ): Promise<Appointment> => {
      const id = createId('appt');
      const nowIso = new Date().toISOString();
      const kineId = mode === 'cloud' && user ? user.uid : 'demo-kine-1';

      const newAppt: Appointment = {
        ...data,
        id,
        kinesiologistId: kineId,
        patientName: data.patientName.trim(),
        patientEmail: data.patientEmail.trim().toLowerCase(),
        notes: (data.notes ?? '').trim(),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (mode === 'cloud') {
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
      } else {
        setDemoData((prev) => ({
          ...prev,
          appointments: [...prev.appointments, newAppt],
        }));
      }

      return newAppt;
    },
    [mode, user],
  );

  const updateAppointment = useCallback(
    async (
      appointmentId: string,
      patch: Partial<Omit<Appointment, 'id' | 'kinesiologistId' | 'patientId' | 'createdAt' | 'updatedAt'>>,
    ) => {
      if (mode === 'cloud') {
        const path = `appointments/${appointmentId}`;
        try {
          await updateDoc(doc(db, 'appointments', appointmentId), {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      } else {
        const nowIso = new Date().toISOString();
        setDemoData((prev) => ({
          ...prev,
          appointments: prev.appointments.map((a) =>
            a.id === appointmentId ? { ...a, ...patch, updatedAt: nowIso } : a,
          ),
        }));
      }
    },
    [mode],
  );

  const deleteAppointment = useCallback(
    async (appointmentId: string) => {
      if (mode === 'cloud') {
        const path = `appointments/${appointmentId}`;
        try {
          await deleteDoc(doc(db, 'appointments', appointmentId));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, path);
        }
      } else {
        setDemoData((prev) => ({
          ...prev,
          appointments: prev.appointments.filter((a) => a.id !== appointmentId),
        }));
      }
    },
    [mode],
  );

  const getExercises = useCallback(
    (patientId: string) => activeData.exercises[patientId] ?? [],
    [activeData.exercises],
  );
  const getEvolutions = useCallback(
    (patientId: string) => activeData.evolutions[patientId] ?? [],
    [activeData.evolutions],
  );
  const getEvaluations = useCallback(
    (patientId: string) => activeData.evaluations[patientId] ?? [],
    [activeData.evaluations],
  );
  const getBodyCompositions = useCallback(
    (patientId: string) => activeData.bodyCompositions[patientId] ?? [],
    [activeData.bodyCompositions],
  );
  const getWorkoutLogs = useCallback(
    (patientId: string) => activeData.workoutLogs[patientId] ?? [],
    [activeData.workoutLogs],
  );
  const getReminders = useCallback(
    (patientId: string) => activeData.reminders[patientId] ?? [],
    [activeData.reminders],
  );

  const value: ClinicalStoreContextValue = {
    mode,
    role,
    authReady,
    user,
    authError,
    isLoadingCloud,
    patients: activeData.patients,
    appointments: activeData.appointments,
    selectedPatientId,
    setSelectedPatientId,
    setRole,
    enterDemoMode,
    exitToGateway,
    signInWithGoogle,
    signOutUser,
    resetDemoData,
    seedCloudDemoData,
    getExercises,
    getEvolutions,
    getEvaluations,
    getBodyCompositions,
    getWorkoutLogs,
    getReminders,
    allExercisesByPatient: activeData.exercises,
    allEvolutionsByPatient: activeData.evolutions,
    allEvaluationsByPatient: activeData.evaluations,
    allBodyCompositionsByPatient: activeData.bodyCompositions,
    allWorkoutLogsByPatient: activeData.workoutLogs,
    allRemindersByPatient: activeData.reminders,
    addPatient,
    updatePatient,
    deletePatient,
    addExercise,
    updateExercise,
    deleteExercise,
    addEvolution,
    deleteEvolution,
    addEvaluation,
    addBodyComposition,
    deleteBodyComposition,
    logWorkout,
    addReminder,
    toggleReminder,
    deleteReminder,
    addAppointment,
    updateAppointment,
    deleteAppointment,
  };

  return <ClinicalStoreContext.Provider value={value}>{children}</ClinicalStoreContext.Provider>;
}

export function useClinicalStore() {
  const ctx = useContext(ClinicalStoreContext);
  if (!ctx) throw new Error('useClinicalStore must be used within ClinicalStoreProvider');
  return ctx;
}
