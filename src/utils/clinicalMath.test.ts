import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysIso,
  buildDailyReadinessTrend,
  buildExercisesByDateMap,
  buildJumpBiomechanicsProfile,
  buildMonthlyCalendarGrid,
  buildPatientDiagnosisSyncPatch,
  buildPatientWeeklyPlan,
  calculateAdherencePercent,
  calculateAgeFromBirthDate,
  calculateBilateralDeficit,
  calculateBmi,
  calculateBodyCompositionSummary,
  calculateElasticityIndex,
  calculateEvaluationDelta,
  calculateJumpSeriesBiomechanics,
  calculatePainTrend,
  calculatePatientSessionMetrics,
  calculateStreakDays,
  calculateWaterGoalMl,
  calculateWeeklyActivity,
  calculateWeeklyInternalLoad,
  calculateWellnessTotal,
  canUserSwitchRole,
  describeBodyScore,
  describeHydrationStatus,
  describePatientRehabStage,
  describeRelativeDaysEs,
  describeRpeLevel,
  describeVisceralFatLevel,
  describeWellnessStatus,
  detectTreatmentZone,
  evaluateBodyFatPercent,
  evaluateProteinPercent,
  evaluateWeightStatus,
  formatLitersEs,
  formatTreatmentAreasSummary,
  generateAccessCode,
  getBlockedSessionDatesForPatient,
  getClinicalAlerts,
  getExerciseVideos,
  getNextPatientAppointment,
  getRoutineTimeOfDayOrder,
  getUpcomingPatientAppointments,
  groupExercisesIntoRoutines,
  inferPatientSex,
  isExerciseScheduledOnDate,
  isKinesiologistEmail,
  isValidHttpsVideoUrl,
  normalizeEmailAddress,
  normalizeRoutineTimeOfDay,
  resolveEffectivePatientWeightKg,
  resolvePatientTreatmentZones,
  resolveRoleForAuthenticatedEmail,
  resolveSyncedPatientDiagnoses,
  sanitizeAffectedAreas,
  sanitizeExerciseVideos,
  sanitizeSavedRoutineExercises,
  sanitizeScheduledDates,
  toggleExerciseScheduledDate,
  toggleTreatmentZone,
  validateAppointmentInput,
  validateBodyCompositionInput,
  validateDailyCheckInInput,
  validateEvaluationInput,
  validateEvolutionInput,
  validateExerciseInput,
  validatePatientInput,
  validateReminderInput,
} from './clinicalMath';
import type {
  Appointment,
  BodyCompositionRecord,
  ClinicalEvaluation,
  ClinicalEvolution,
  DailyCheckIn,
  JumpAssessmentRecord,
  Patient,
  PrescribedExercise,
  WorkoutLog,
} from '../types/clinical';

const REF_DATE = '2026-12-18';

const sampleExercises: PrescribedExercise[] = [
  {
    id: 'ex-1',
    patientId: 'p-1',
    kinesiologistId: 'k-1',
    title: 'Sentadilla isométrica en pared',
    location: 'Casa',
    category: 'Rodilla',
    sets: 3,
    reps: '45 seg',
    restSeconds: 60,
    frequency: 'Diario',
    tips: 'Mantén rodillas alineadas sobre el segundo dedo del pie.',
    active: true,
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
  },
  {
    id: 'ex-2',
    patientId: 'p-1',
    kinesiologistId: 'k-1',
    title: 'Prensa unilateral controlada',
    location: 'Gimnasio',
    category: 'Rodilla',
    sets: 4,
    reps: '10 reps',
    restSeconds: 90,
    frequency: 'Lun-Mié-Vie',
    tips: 'Desciende en 3 segundos sin colapso en valgo.',
    active: true,
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
  },
];

function makeLog(offsetDays: number, painEva = 2): WorkoutLog {
  return {
    id: `log-${offsetDays}-${painEva}`,
    patientId: 'p-1',
    exerciseId: 'ex-1',
    exerciseTitle: 'Sentadilla isométrica en pared',
    authorUid: 'u-1',
    date: addDaysIso(REF_DATE, offsetDays),
    location: 'Casa',
    painEva,
    rpe: 6,
    completedSets: 3,
    createdAt: '2026-12-18T12:00:00Z',
  };
}

test('calculateStreakDays counts consecutive active days ending today or yesterday', () => {
  const logsToday = [makeLog(0), makeLog(-1), makeLog(-2), makeLog(-4)];
  assert.equal(calculateStreakDays(logsToday, REF_DATE), 3);

  const logsYesterday = [makeLog(-1), makeLog(-2)];
  assert.equal(calculateStreakDays(logsYesterday, REF_DATE), 2);

  const brokenLogs = [makeLog(-3), makeLog(-4)];
  assert.equal(calculateStreakDays(brokenLogs, REF_DATE), 0);
});

test('calculateAdherencePercent computes bounded weekly adherence', () => {
  assert.equal(calculateAdherencePercent(sampleExercises, [], REF_DATE, 7), 0);
  const threeDaysLogs = [makeLog(0), makeLog(-1), makeLog(-3)];
  assert.equal(calculateAdherencePercent(sampleExercises, threeDaysLogs, REF_DATE, 7), 60);

  const fiveDaysLogs = [makeLog(0), makeLog(-1), makeLog(-2), makeLog(-3), makeLog(-4)];
  assert.equal(calculateAdherencePercent(sampleExercises, fiveDaysLogs, REF_DATE, 7), 100);
});

test('calculateEvaluationDelta computes clinical improvements between initial and latest assessment', () => {
  const evals: ClinicalEvaluation[] = [
    {
      id: 'ev-1',
      patientId: 'p-1',
      kinesiologistId: 'k-1',
      date: '2026-11-10',
      type: 'Inicial',
      painRestEva: 4,
      painMovementEva: 7,
      romDegrees: 95,
      romJointLabel: 'Flexión rodilla',
      strengthDaniels: 3,
      functionalTestName: 'Lysholm',
      functionalScore: 54,
      clinicalSummary: 'Edema leve post-op.',
      createdAt: '2026-11-10T10:00:00Z',
    },
    {
      id: 'ev-2',
      patientId: 'p-1',
      kinesiologistId: 'k-1',
      date: '2026-12-12',
      type: 'Reevaluación',
      painRestEva: 1,
      painMovementEva: 2,
      romDegrees: 132,
      romJointLabel: 'Flexión rodilla',
      strengthDaniels: 4.5,
      functionalTestName: 'Lysholm',
      functionalScore: 84,
      clinicalSummary: 'Excelente progresión funcional.',
      createdAt: '2026-12-12T10:00:00Z',
    },
  ];
  const delta = calculateEvaluationDelta(evals);
  assert.equal(delta.hasComparison, true);
  assert.equal(delta.romDelta, 37);
  assert.equal(delta.functionalDelta, 30);
  assert.equal(delta.painMovementDelta, -5);
  assert.equal(delta.strengthDelta, 1.5);
});

test('calculatePainTrend merges evaluations, evolutions, and workout logs chronologically', () => {
  const evolutions: ClinicalEvolution[] = [
    {
      id: 'evo-1',
      patientId: 'p-1',
      kinesiologistId: 'k-1',
      date: '2026-12-10',
      sessionNumber: 4,
      painEva: 4,
      mobilityNotes: 'Mejor extensión',
      treatmentPerformed: 'Terapia manual',
      createdAt: '2026-12-10T10:00:00Z',
    },
  ];
  const trend = calculatePainTrend([], evolutions, [makeLog(0, 2), makeLog(-2, 3)]);
  assert.equal(trend.length, 3);
  assert.equal(trend[0].date, '2026-12-10');
  assert.equal(trend[2].painEva, 2);
});

test('getClinicalAlerts flags high pain (EVA >= 7) and low adherence on active patients', () => {
  const patient: Patient = {
    id: 'p-1',
    kinesiologistId: 'k-1',
    kinesiologistName: 'Klgo. Franco',
    patientEmail: 'sofia@example.com',
    fullName: 'Sofía Méndez',
    documentId: '18.432.110-4',
    birthDate: '1997-05-14',
    age: 29,
    healthInsurance: 'Isapre',
    diagnosis: 'Post-op LCA',
    phase: 'Subaguda',
    status: 'Activo',
    goals: 'Retorno a trote sin dolor',
    accessCode: 'SOF-4821',
    createdAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-11-01T10:00:00Z',
  };

  const alerts = getClinicalAlerts(
    [patient],
    { 'p-1': sampleExercises },
    { 'p-1': [makeLog(0, 8)] },
    { 'p-1': [] },
    REF_DATE,
  );
  assert.equal(alerts.length, 2);
  assert.equal(alerts[0].severity, 'alta');
  assert.match(alerts[0].label, /EVA 8\/10/);
});

test('calculateWeeklyActivity returns Monday through Sunday week containing referenceIso', () => {
  // REF_DATE = 2026-12-18 (Friday) -> week is Mon 2026-12-14 to Sun 2026-12-20
  const week = calculateWeeklyActivity([makeLog(0, 2), makeLog(0, 4)], REF_DATE);
  assert.equal(week.length, 7);
  assert.deepEqual(
    week.map((d) => d.dayShort),
    ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'],
  );
  assert.equal(week[0].iso, '2026-12-14');
  assert.equal(week[4].iso, REF_DATE);
  assert.equal(week[4].completedCount, 2);
  assert.equal(week[4].avgPain, 3);
  assert.equal(week[6].iso, '2026-12-20');

  // Sunday reference (2026-12-20) stays in the same Mon-Sun week
  const sundayWeek = calculateWeeklyActivity([], '2026-12-20');
  assert.equal(sundayWeek[0].iso, '2026-12-14');
  assert.equal(sundayWeek[0].dayShort, 'Lun');
  assert.equal(sundayWeek[6].iso, '2026-12-20');
  assert.equal(sundayWeek[6].dayShort, 'Dom');
});

test('calculateAgeFromBirthDate computes exact age and rejects invalid or future dates', () => {
  assert.equal(calculateAgeFromBirthDate('1997-05-14', '2026-12-18'), 29);
  assert.equal(calculateAgeFromBirthDate('1997-12-18', '2026-12-18'), 29);
  assert.equal(calculateAgeFromBirthDate('1997-12-19', '2026-12-18'), 28);
  assert.equal(calculateAgeFromBirthDate('2027-01-01', '2026-12-18'), null);
  assert.equal(calculateAgeFromBirthDate('1990-02-30', '2026-12-18'), null);
});

test('blueprint-synchronized validators reject invalid inputs and accept valid ones', () => {
  assert.ok(
    validatePatientInput({
      fullName: 'A',
      documentId: '123',
      birthDate: '1995-04-10',
      healthInsurance: 'Fonasa',
      patientEmail: 'ok@test.com',
      diagnosis: 'Esguince',
      goals: 'Volver a correr',
      accessCode: 'KINE-1234',
    }, REF_DATE),
  );
  assert.ok(
    validatePatientInput({
      fullName: 'Lucía Herrera',
      documentId: '19.222.333-4',
      birthDate: '',
      healthInsurance: 'Fonasa',
      patientEmail: 'lucia@test.com',
      diagnosis: 'Esguince de tobillo grado II',
      goals: 'Estabilidad monopodal completa',
      accessCode: generateAccessCode('Lucía Herrera', 4521),
    }, REF_DATE),
  );
  assert.equal(
    validatePatientInput({
      fullName: 'Lucía Herrera',
      documentId: '19.222.333-4',
      birthDate: '1995-04-10',
      healthInsurance: 'Fonasa',
      patientEmail: 'lucia@test.com',
      diagnosis: 'Esguince de tobillo grado II',
      goals: 'Estabilidad monopodal completa',
      accessCode: generateAccessCode('Lucía Herrera', 4521),
    }, REF_DATE),
    null,
  );

  assert.ok(
    validateExerciseInput({
      title: 'Puente glúteo',
      category: 'Cadera',
      sets: 0,
      reps: '12',
      restSeconds: 45,
      frequency: 'Diario',
      tips: 'Eleva pelvis controlando zona lumbar',
    }),
  );

  assert.ok(
    validateEvaluationInput({
      date: '2026-12-18',
      painRestEva: 1,
      painMovementEva: 3,
      romDegrees: 120,
      romJointLabel: 'Flexión',
      strengthDaniels: 6, // invalid > 5
      functionalTestName: 'Lysholm',
      functionalScore: 80,
      clinicalSummary: 'Buena evolución',
    }),
  );

  assert.ok(
    validateEvaluationInput({
      date: '2026-12-18',
      painRestEva: 1,
      painMovementEva: 3,
      painWorstEva: 12, // invalid > 10
      romDegrees: 120,
      romJointLabel: 'Flexión rodilla',
      strengthDaniels: 4,
      functionalTestName: 'Lysholm',
      functionalScore: 80,
      clinicalSummary: 'Evaluación inicial',
    }),
  );

  assert.ok(
    validateEvaluationInput({
      date: '2026-12-18',
      painRestEva: 1,
      painMovementEva: 3,
      painWorstEva: 6,
      romDegrees: 120,
      romPassiveDegrees: 400, // invalid > 360
      romJointLabel: 'Flexión rodilla',
      strengthDaniels: 4,
      functionalTestName: 'Lysholm',
      functionalScore: 80,
      clinicalSummary: 'Evaluación inicial',
    }),
  );

  assert.equal(
    validateEvaluationInput({
      date: '2026-12-18',
      painRestEva: 1,
      painMovementEva: 3,
      painWorstEva: 6,
      romDegrees: 120,
      romPassiveDegrees: 128,
      romContralateralDegrees: 138,
      romJointLabel: 'Flexión rodilla derecha',
      romEntries: [
        { jointLabel: 'Flexión rodilla derecha', activeDegrees: 120, passiveDegrees: 128, contralateralDegrees: 138 },
        { jointLabel: 'Extensión rodilla derecha', activeDegrees: 0, passiveDegrees: 0, contralateralDegrees: 0 },
      ],
      strengthDaniels: 4,
      strengthEntries: [
        { muscle: 'Cuádriceps', daniels: 4 },
        { muscle: 'Glúteo medio', daniels: 4.5 },
      ],
      functionalTestName: 'Lysholm',
      functionalScore: 80,
      clinicalSummary: 'Evaluación completa sin banderas rojas.',
    }),
    null,
  );

  assert.ok(
    validateEvaluationInput({
      date: '2026-12-18',
      painRestEva: 1,
      painMovementEva: 3,
      romDegrees: 120,
      romJointLabel: 'Flexión rodilla',
      romEntries: [
        { jointLabel: 'Extensión rodilla', activeDegrees: 410 }, // invalid > 360
      ],
      strengthDaniels: 4,
      functionalTestName: 'Lysholm',
      functionalScore: 80,
      clinicalSummary: 'Test ROM inválido',
    }),
  );

  assert.ok(
    validateEvaluationInput({
      date: '2026-12-18',
      painRestEva: 1,
      painMovementEva: 3,
      romDegrees: 120,
      romJointLabel: 'Flexión rodilla',
      strengthDaniels: 4,
      strengthEntries: [
        { muscle: 'Glúteo medio', daniels: 5.5 }, // invalid > 5
      ],
      functionalTestName: 'Lysholm',
      functionalScore: 80,
      clinicalSummary: 'Test fuerza inválida',
    }),
  );

  assert.equal(
    validateEvaluationInput({
      date: '2026-12-18',
      painRestEva: 1,
      painMovementEva: 3,
      romDegrees: 120,
      romJointLabel: 'Flexión rodilla',
      strengthDaniels: 4,
      functionalTestName: 'Lysholm',
      functionalScore: 80,
      clinicalSummary: 'Evaluación inicial con composición corporal Xiaomi',
      bodyComposition: {
        weightKg: 62.4,
        heightCm: 165,
        fatFreeMassKg: 46.7,
        bodyScore: 79,
        bodyFatPercent: 25.2,
        totalFatMassKg: 15.7,
        visceralFatLevel: 6,
        muscleMassKg: 43.1,
        musclePercent: 69.1,
        skeletalMuscleMassKg: 24.9,
        proteinMassKg: 10.2,
        proteinPercent: 16.3,
        bodyWaterKg: 33.4,
        bodyWaterPercent: 53.5,
        boneMineralMassKg: 2.4,
        boneMineralPercent: 3.8,
      },
    }),
    null,
  );

  assert.ok(
    validateEvaluationInput({
      date: '2026-12-18',
      painRestEva: 1,
      painMovementEva: 3,
      romDegrees: 120,
      romJointLabel: 'Flexión rodilla',
      strengthDaniels: 4,
      functionalTestName: 'Lysholm',
      functionalScore: 80,
      clinicalSummary: 'Test composición corporal inválida',
      bodyComposition: {
        weightKg: 62.4,
        bodyFatPercent: 95, // invalid > 80
      },
    }),
  );

  assert.ok(
    validateReminderInput({
      title: 'Movilidad',
      time: '99:99',
      days: ['Lun'],
    }),
  );
});

test('buildMonthlyCalendarGrid builds a Monday-first month grid with accurate day boundaries', () => {
  // December 2026 starts on Tuesday (offset 1 from Monday) and has 31 days -> 35 cells
  const dec2026 = buildMonthlyCalendarGrid(2026, 11);
  assert.equal(dec2026.length, 35);
  assert.equal(dec2026[0].iso, '2026-11-30');
  assert.equal(dec2026[0].inCurrentMonth, false);
  assert.equal(dec2026[1].iso, '2026-12-01');
  assert.equal(dec2026[1].inCurrentMonth, true);
  assert.equal(dec2026[31].iso, '2026-12-31');
  assert.equal(dec2026[31].inCurrentMonth, true);
});

test('validateAppointmentInput and getNextPatientAppointment work accurately', () => {
  assert.ok(
    validateAppointmentInput({
      patientId: '',
      date: '2026-12-18',
      time: '10:00',
      durationMinutes: 60,
    }),
  );
  assert.equal(
    validateAppointmentInput({
      patientId: 'pat-sofia',
      date: '2026-12-18',
      time: '10:30',
      durationMinutes: 45,
      notes: 'Evaluación rodilla',
    }),
    null,
  );

  const appts: Appointment[] = [
    {
      id: 'a1',
      kinesiologistId: 'k1',
      patientId: 'pat-sofia',
      patientName: 'Sofía',
      patientEmail: 's@test.cl',
      date: '2026-12-19',
      time: '11:00',
      durationMinutes: 60,
      sessionType: 'Sesión Kinésica',
      modality: 'Consulta',
      status: 'Cancelada',
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-10T10:00:00Z',
    },
    {
      id: 'a2',
      kinesiologistId: 'k1',
      patientId: 'pat-sofia',
      patientName: 'Sofía',
      patientEmail: 's@test.cl',
      date: '2026-12-21',
      time: '09:30',
      durationMinutes: 60,
      sessionType: 'Reevaluación',
      modality: 'Consulta',
      status: 'Confirmada',
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-10T10:00:00Z',
    },
  ];
  const next = getNextPatientAppointment(appts, 'pat-sofia', '2026-12-18');
  assert.equal(next?.id, 'a2');
});

test('calculatePatientSessionMetrics computes 10-session cycle completed/pending and weekly progress accurately', () => {
  // Reference date 2026-12-18 is Friday (week Mon 2026-12-14 .. Sun 2026-12-20)
  const appts: Appointment[] = [
    {
      id: 'a-done',
      kinesiologistId: 'k1',
      patientId: 'pat-sofia',
      patientName: 'Sofía',
      patientEmail: 's@test.cl',
      date: '2026-12-14',
      time: '09:30',
      durationMinutes: 60,
      sessionType: 'Reevaluación',
      modality: 'Consulta',
      status: 'Realizada',
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-14T10:00:00Z',
    },
    {
      id: 'a-today',
      kinesiologistId: 'k1',
      patientId: 'pat-sofia',
      patientName: 'Sofía',
      patientEmail: 's@test.cl',
      date: '2026-12-18',
      time: '11:00',
      durationMinutes: 60,
      sessionType: 'Sesión Kinésica',
      modality: 'Consulta',
      status: 'Confirmada',
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-14T10:00:00Z',
    },
    {
      id: 'a-cancelled',
      kinesiologistId: 'k1',
      patientId: 'pat-sofia',
      patientName: 'Sofía',
      patientEmail: 's@test.cl',
      date: '2026-12-19',
      time: '10:00',
      durationMinutes: 45,
      sessionType: 'Control',
      modality: 'Domicilio',
      status: 'Cancelada',
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-14T10:00:00Z',
    },
  ];
  const evolutions: ClinicalEvolution[] = [
    {
      id: 'evo-1',
      patientId: 'pat-sofia',
      kinesiologistId: 'k1',
      date: '2026-11-28',
      sessionNumber: 1,
      painEva: 5,
      mobilityNotes: 'Inicio',
      treatmentPerformed: 'Movilidad',
      createdAt: '2026-11-28T10:00:00Z',
    },
    {
      id: 'evo-2',
      patientId: 'pat-sofia',
      kinesiologistId: 'k1',
      date: '2026-12-05',
      sessionNumber: 2,
      painEva: 4,
      mobilityNotes: 'Control',
      treatmentPerformed: 'Fuerza',
      createdAt: '2026-12-05T10:00:00Z',
    },
    {
      id: 'evo-3',
      patientId: 'pat-sofia',
      kinesiologistId: 'k1',
      date: '2026-12-12',
      sessionNumber: 3,
      painEva: 3,
      mobilityNotes: 'Progresión',
      treatmentPerformed: 'Carga unilateral',
      createdAt: '2026-12-12T10:00:00Z',
    },
    {
      id: 'evo-same-day-as-done',
      patientId: 'pat-sofia',
      kinesiologistId: 'k1',
      date: '2026-12-14',
      sessionNumber: 4,
      painEva: 2,
      mobilityNotes: 'Deduplicada con cita Realizada',
      treatmentPerformed: 'Fuerza',
      createdAt: '2026-12-14T10:00:00Z',
    },
  ];

  // Plan of 10 sessions, 3 per week -> strictly based on Agenda: only 1 'Realizada' appointment counts
  // (evolutions on other dates do NOT inflate completedSessions)
  const metrics3 = calculatePatientSessionMetrics(appts, evolutions, 'pat-sofia', REF_DATE, 10, 3);
  assert.equal(metrics3.planTotalSessions, 10);
  assert.equal(metrics3.completedSessions, 1);
  assert.equal(metrics3.pendingSessions, 9);
  assert.equal(metrics3.weeklyCompletedSessions, 1);
  assert.equal(metrics3.weeklyTargetSessions, 3);
  assert.equal(metrics3.nextAppointment?.id, 'a-today');

  // Intensive 5 sessions/week target -> 1 de 5 this week
  const metrics5 = calculatePatientSessionMetrics(appts, evolutions, 'pat-sofia', REF_DATE, 10, 5);
  assert.equal(metrics5.weeklyCompletedSessions, 1);
  assert.equal(metrics5.weeklyTargetSessions, 5);
});

test('calculatePatientSessionMetrics counts strictly Realizada agenda appointments and ignores canceled, upcoming, and extra evolutions', () => {
  // Reference date: 2026-12-18 (Friday). Week: Mon 2026-12-14 .. Sun 2026-12-20.
  // Scenario: 3 completed agenda sessions + 1 canceled + 1 tomorrow + evolutions on mismatched/canceled/future dates
  const appts: Appointment[] = [
    {
      id: 'adolfo-1',
      kinesiologistId: 'k1',
      patientId: 'pat-adolfo',
      patientName: 'Adolfo',
      patientEmail: 'adolfo@test.cl',
      date: '2026-12-10',
      time: '10:00',
      durationMinutes: 60,
      sessionType: 'Sesión Kinésica',
      modality: 'Consulta',
      status: 'Realizada',
      createdAt: '2026-12-09T10:00:00Z',
      updatedAt: '2026-12-10T11:00:00Z',
    },
    {
      id: 'adolfo-2',
      kinesiologistId: 'k1',
      patientId: 'pat-adolfo',
      patientName: 'Adolfo',
      patientEmail: 'adolfo@test.cl',
      date: '2026-12-14',
      time: '10:00',
      durationMinutes: 60,
      sessionType: 'Sesión Kinésica',
      modality: 'Consulta',
      status: 'Realizada',
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-14T11:00:00Z',
    },
    {
      id: 'adolfo-3',
      kinesiologistId: 'k1',
      patientId: 'pat-adolfo',
      patientName: 'Adolfo',
      patientEmail: 'adolfo@test.cl',
      date: '2026-12-16',
      time: '10:00',
      durationMinutes: 60,
      sessionType: 'Sesión Kinésica',
      modality: 'Consulta',
      status: 'Realizada',
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-16T11:00:00Z',
    },
    {
      id: 'adolfo-canceled',
      kinesiologistId: 'k1',
      patientId: 'pat-adolfo',
      patientName: 'Adolfo',
      patientEmail: 'adolfo@test.cl',
      date: '2026-12-17',
      time: '10:00',
      durationMinutes: 60,
      sessionType: 'Sesión Kinésica',
      modality: 'Consulta',
      status: 'Cancelada',
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-17T08:00:00Z',
    },
    {
      id: 'adolfo-tomorrow',
      kinesiologistId: 'k1',
      patientId: 'pat-adolfo',
      patientName: 'Adolfo',
      patientEmail: 'adolfo@test.cl',
      date: '2026-12-19',
      time: '10:00',
      durationMinutes: 60,
      sessionType: 'Sesión Kinésica',
      modality: 'Consulta',
      status: 'Confirmada',
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-17T08:00:00Z',
    },
  ];

  const evolutions: ClinicalEvolution[] = [
    {
      id: 'evo-different-day',
      patientId: 'pat-adolfo',
      kinesiologistId: 'k1',
      date: '2026-12-15',
      sessionNumber: 2,
      painEva: 3,
      mobilityNotes: 'Registrada un día después',
      treatmentPerformed: 'Trabajo de fuerza',
      createdAt: '2026-12-15T09:00:00Z',
    },
    {
      id: 'evo-canceled-day',
      patientId: 'pat-adolfo',
      kinesiologistId: 'k1',
      date: '2026-12-17',
      sessionNumber: 4,
      painEva: 2,
      mobilityNotes: 'Cancelada posteriormente',
      treatmentPerformed: 'No realizada',
      createdAt: '2026-12-17T09:00:00Z',
    },
    {
      id: 'evo-future-day',
      patientId: 'pat-adolfo',
      kinesiologistId: 'k1',
      date: '2026-12-19',
      sessionNumber: 5,
      painEva: 2,
      mobilityNotes: 'Borrador sesión mañana',
      treatmentPerformed: 'Planificación',
      createdAt: '2026-12-18T09:00:00Z',
    },
  ];

  const metrics = calculatePatientSessionMetrics(appts, evolutions, 'pat-adolfo', REF_DATE, 10, 3);
  assert.equal(metrics.completedSessions, 3);
  assert.equal(metrics.pendingSessions, 7);
  assert.equal(metrics.weeklyCompletedSessions, 2); // Dec 14 & Dec 16 only
  assert.equal(metrics.nextAppointment?.id, 'adolfo-tomorrow');

  // If a morning slot is canceled and rescheduled & completed later the same day, that completed slot counts once
  const rescheduledSameDayAppts: Appointment[] = [
    ...appts,
    {
      id: 'adolfo-rescheduled-done',
      kinesiologistId: 'k1',
      patientId: 'pat-adolfo',
      patientName: 'Adolfo',
      patientEmail: 'adolfo@test.cl',
      date: '2026-12-17',
      time: '18:00',
      durationMinutes: 60,
      sessionType: 'Sesión Kinésica',
      modality: 'Consulta',
      status: 'Realizada',
      createdAt: '2026-12-17T10:00:00Z',
      updatedAt: '2026-12-17T19:00:00Z',
    },
  ];
  const rescheduledMetrics = calculatePatientSessionMetrics(
    rescheduledSameDayAppts,
    evolutions,
    'pat-adolfo',
    REF_DATE,
    10,
    3,
  );
  assert.equal(rescheduledMetrics.completedSessions, 4);
  assert.equal(rescheduledMetrics.weeklyCompletedSessions, 3);
});

test('calculateBmi computes accurate IMC categories and rejects out-of-range values', () => {
  assert.deepEqual(calculateBmi(50, 170), {
    value: 17.3,
    category: 'Bajo peso',
    colorClass: 'text-[#B45309]',
  });
  assert.deepEqual(calculateBmi(61, 165), {
    value: 22.4,
    category: 'Normal',
    colorClass: 'text-[#15803D]',
  });
  assert.deepEqual(calculateBmi(84, 176), {
    value: 27.1,
    category: 'Sobrepeso',
    colorClass: 'text-[#B45309]',
  });
  assert.deepEqual(calculateBmi(98, 172), {
    value: 33.1,
    category: 'Obesidad',
    colorClass: 'text-[#B91C1C]',
  });
  assert.equal(calculateBmi(undefined, 170), null);
  assert.equal(calculateBmi(0, 170), null);
  assert.equal(calculateBmi(70, 20), null);

  assert.ok(
    validatePatientInput({
      fullName: 'Lucía Herrera',
      documentId: '19.222.333-4',
      birthDate: '1995-04-10',
      healthInsurance: 'Fonasa',
      patientEmail: 'lucia@test.com',
      weightKg: 500, // invalid > 350
      heightCm: 165,
      diagnosis: 'Esguince tobillo',
      goals: 'Retorno deportivo',
      accessCode: 'LUC-1234',
    }, REF_DATE),
  );
});

test('Xiaomi body composition validators, descriptors, and delta summary work accurately', () => {
  assert.equal(
    validateBodyCompositionInput({
      date: '2026-12-18',
      weightKg: 61,
      heightCm: 165,
      fatFreeMassKg: 46.7,
      bodyScore: 86,
      bodyFatPercent: 23.4,
      totalFatMassKg: 14.3,
      visceralFatLevel: 5,
      muscleMassKg: 44.2,
      musclePercent: 72.5,
      skeletalMuscleMassKg: 25.8,
      proteinMassKg: 10.6,
      proteinPercent: 17.4,
      bodyWaterKg: 34.0,
      bodyWaterPercent: 55.7,
      boneMineralMassKg: 2.5,
      boneMineralPercent: 4.1,
    }),
    null,
  );
  assert.ok(
    validateBodyCompositionInput({
      date: '2026-12-18',
      weightKg: 61,
      bodyScore: 120, // invalid > 100
    }),
  );
  assert.ok(
    validateBodyCompositionInput({
      date: '2026-12-18',
      weightKg: 61,
      visceralFatLevel: 0, // invalid < 1
    }),
  );

  assert.equal(describeVisceralFatLevel(6).label, 'Normal');
  assert.equal(describeVisceralFatLevel(12).label, 'Elevado');
  assert.equal(describeVisceralFatLevel(16).label, 'Alto');
  assert.equal(describeBodyScore(86).label, 'Óptimo');
  assert.equal(describeBodyScore(70).label, 'Adecuado');

  const records: BodyCompositionRecord[] = [
    {
      id: 'bc-1',
      patientId: 'pat-sofia',
      kinesiologistId: 'k-1',
      date: '2026-11-18',
      weightKg: 62.4,
      heightCm: 165,
      bodyFatPercent: 25.2,
      muscleMassKg: 43.1,
      visceralFatLevel: 6,
      createdAt: '2026-11-18T10:00:00Z',
    },
    {
      id: 'bc-2',
      patientId: 'pat-sofia',
      kinesiologistId: 'k-1',
      date: '2026-12-16',
      weightKg: 61.0,
      heightCm: 165,
      bodyFatPercent: 23.4,
      muscleMassKg: 44.2,
      visceralFatLevel: 5,
      createdAt: '2026-12-16T10:00:00Z',
    },
  ];
  const summary = calculateBodyCompositionSummary(records);
  assert.equal(summary.latest?.id, 'bc-2');
  assert.equal(summary.weightDelta, -1.4);
  assert.equal(summary.bodyFatDelta, -1.8);
  assert.equal(summary.muscleMassDelta, 1.1);
  assert.equal(summary.visceralFatDelta, -1);
});

test('validateEvolutionInput validates session exercises and therapies applied accurately', () => {
  // Rejects empty session with neither therapies, exercises, nor treatment description
  assert.ok(
    validateEvolutionInput({
      date: '2026-12-18',
      sessionNumber: 4,
      painEva: 2,
      therapiesUsed: [],
      exercisesPerformed: [],
      mobilityNotes: '',
      treatmentPerformed: '',
    }),
  );

  // Rejects exercise with empty name
  assert.ok(
    validateEvolutionInput({
      date: '2026-12-18',
      sessionNumber: 4,
      painEva: 2,
      exercisesPerformed: [{ name: '' }],
      mobilityNotes: '',
      treatmentPerformed: '',
    }),
  );

  // Accepts structured session with therapies and exercises even without free-text notes
  assert.equal(
    validateEvolutionInput({
      date: '2026-12-18',
      sessionNumber: 4,
      painEva: 2,
      therapiesUsed: ['Terapia manual / Movilización articular', 'Ejercicio terapéutico'],
      exercisesPerformed: [
        { name: 'Prensa unilateral controlada', sets: '4', reps: '10 reps', load: '35 kg' },
      ],
      mobilityNotes: 'Buena tolerancia a la carga.',
      treatmentPerformed: '',
      nextPlan: 'Progresar a 40 kg',
    }),
    null,
  );
});

test('exercise calendar blocks scheduled kine session dates and toggles open dates accurately', () => {
  const appts: Appointment[] = [
    {
      id: 'a-confirmed',
      kinesiologistId: 'k1',
      patientId: 'pat-sofia',
      patientName: 'Sofía',
      patientEmail: 'sofia@test.cl',
      date: '2026-12-18',
      time: '09:30',
      durationMinutes: 60,
      sessionType: 'Sesión Kinésica',
      modality: 'Consulta',
      status: 'Confirmada',
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-10T10:00:00Z',
    },
    {
      id: 'a-pending',
      kinesiologistId: 'k1',
      patientId: 'pat-sofia',
      patientName: 'Sofía',
      patientEmail: 'sofia@test.cl',
      date: '2026-12-22',
      time: '11:00',
      durationMinutes: 60,
      sessionType: 'Control',
      modality: 'Consulta',
      status: 'Pendiente',
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-10T10:00:00Z',
    },
    {
      id: 'a-cancelled',
      kinesiologistId: 'k1',
      patientId: 'pat-sofia',
      patientName: 'Sofía',
      patientEmail: 'sofia@test.cl',
      date: '2026-12-19',
      time: '10:00',
      durationMinutes: 60,
      sessionType: 'Sesión Kinésica',
      modality: 'Consulta',
      status: 'Cancelada',
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-10T10:00:00Z',
    },
    {
      id: 'a-other-patient',
      kinesiologistId: 'k1',
      patientId: 'pat-martin',
      patientName: 'Martín',
      patientEmail: 'martin@test.cl',
      date: '2026-12-20',
      time: '10:00',
      durationMinutes: 45,
      sessionType: 'Sesión Kinésica',
      modality: 'Domicilio',
      status: 'Confirmada',
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-10T10:00:00Z',
    },
  ];

  const blockedMap = getBlockedSessionDatesForPatient(appts, 'pat-sofia');
  const blockedSet = new Set(blockedMap.keys());

  assert.equal(blockedSet.has('2026-12-18'), true);
  assert.equal(blockedSet.has('2026-12-22'), true);
  // Cancelled appointments and other patients' appointments must NOT block Sofía
  assert.equal(blockedSet.has('2026-12-19'), false);
  assert.equal(blockedSet.has('2026-12-20'), false);

  // Attempting to schedule on a blocked session day returns blocked: true and leaves dates unchanged
  const blockedAttempt = toggleExerciseScheduledDate(['2026-12-19'], '2026-12-18', blockedSet);
  assert.equal(blockedAttempt.blocked, true);
  assert.equal(blockedAttempt.changed, false);
  assert.deepEqual(blockedAttempt.dates, ['2026-12-19']);

  // Scheduling on an open day adds it sorted
  const added = toggleExerciseScheduledDate(['2026-12-21'], '2026-12-19', blockedSet);
  assert.equal(added.blocked, false);
  assert.equal(added.changed, true);
  assert.deepEqual(added.dates, ['2026-12-19', '2026-12-21']);

  // Toggling an already scheduled day removes it
  const removed = toggleExerciseScheduledDate(added.dates, '2026-12-19', blockedSet);
  assert.equal(removed.blocked, false);
  assert.equal(removed.changed, true);
  assert.deepEqual(removed.dates, ['2026-12-21']);

  // sanitizeScheduledDates strips invalid dates, duplicates, and blocked session days
  assert.deepEqual(
    sanitizeScheduledDates(['2026-12-21', '2026-12-18', 'invalid', '2026-12-19', '2026-12-21'], blockedSet),
    ['2026-12-19', '2026-12-21'],
  );
});

test('inferPatientSex honors explicit sex and falls back gracefully on Spanish first names', () => {
  assert.equal(inferPatientSex({ sex: 'Mujer', fullName: 'Alex Soto' }), 'Mujer');
  assert.equal(inferPatientSex({ sex: 'Hombre', fullName: 'Andrea López' }), 'Hombre');
  assert.equal(inferPatientSex({ fullName: 'Sofía Méndez Valdés' }), 'Mujer');
  assert.equal(inferPatientSex({ fullName: 'Martín Paredes Silva' }), 'Hombre');
  assert.equal(inferPatientSex({ fullName: 'Valentina Rojas' }), 'Mujer');
  assert.equal(inferPatientSex({ fullName: 'Diego Fuentes' }), 'Hombre');
});

test('detectTreatmentZone identifies anatomical regions and laterality from diagnosis and affectedArea', () => {
  assert.deepEqual(
    detectTreatmentZone('Reconstrucción LCA rodilla derecha (Semana 8)'),
    { zoneId: 'rodilla-der', label: 'Rodilla derecha' },
  );
  assert.deepEqual(
    detectTreatmentZone('Lumbalgia mecánica inespecífica con rigidez matutina'),
    { zoneId: 'lumbar', label: 'Columna lumbar' },
  );
  assert.deepEqual(
    detectTreatmentZone('Tendinopatía del manguito rotador (Supraespinoso)'),
    { zoneId: 'hombro-der', label: 'Hombro derecho' },
  );
  assert.deepEqual(
    detectTreatmentZone('Esguince lateral de tobillo grado II', 'Tobillo izquierdo'),
    { zoneId: 'tobillo-izq', label: 'Tobillo izquierdo' },
  );
  assert.deepEqual(
    detectTreatmentZone('Cervicalgia tensional crónica'),
    { zoneId: 'cervical', label: 'Columna cervical' },
  );
  assert.deepEqual(
    detectTreatmentZone('Condromalacia rotuliana bilateral'),
    { zoneId: 'rodilla-bilateral', label: 'Ambas rodillas' },
  );
});

test('buildPatientWeeklyPlan differentiates kine sessions vs Casa, Gym, Casa·Gym, and rest days (Mon–Sun)', () => {
  // REF_DATE = 2026-12-18 (Friday) -> Mon 2026-12-14 .. Sun 2026-12-20
  const appts: Appointment[] = [
    {
      id: 'appt-mon',
      kinesiologistId: 'k1',
      patientId: 'pat-sofia',
      patientName: 'Sofía',
      patientEmail: 'sofia@test.cl',
      date: '2026-12-14', // Monday
      time: '09:30',
      durationMinutes: 60,
      sessionType: 'Reevaluación',
      modality: 'Consulta',
      status: 'Realizada',
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-14T10:00:00Z',
    },
    {
      id: 'appt-fri',
      kinesiologistId: 'k1',
      patientId: 'pat-sofia',
      patientName: 'Sofía',
      patientEmail: 'sofia@test.cl',
      date: '2026-12-18', // Friday (today)
      time: '10:00',
      durationMinutes: 60,
      sessionType: 'Sesión Kinésica',
      modality: 'Consulta',
      status: 'Confirmada',
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-15T10:00:00Z',
    },
  ];

  const exs: PrescribedExercise[] = [
    {
      ...sampleExercises[0], // Casa
      patientId: 'pat-sofia',
      scheduledDates: ['2026-12-15', '2026-12-16', '2026-12-18'], // Tue, Wed, Fri (Fri blocked by kine)
    },
    {
      ...sampleExercises[1], // Gimnasio
      patientId: 'pat-sofia',
      scheduledDates: ['2026-12-16', '2026-12-19'], // Wed, Sat
    },
  ];

  const logs: WorkoutLog[] = [
    {
      ...makeLog(-3), // Tue 2026-12-15
      patientId: 'pat-sofia',
      date: '2026-12-15',
      location: 'Casa',
    },
  ];

  const week = buildPatientWeeklyPlan(REF_DATE, appts, exs, logs, 'pat-sofia');
  assert.equal(week.length, 7);
  assert.deepEqual(
    week.map((d) => d.dayShort),
    ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'],
  );
  // Mon = Kine (Realizada)
  assert.equal(week[0].dayKind, 'kine');
  assert.equal(week[0].kineAppointment?.time, '09:30');
  // Tue = Casa (scheduled + logged)
  assert.equal(week[1].dayKind, 'casa');
  assert.equal(week[1].completedLogCount, 1);
  // Wed = Casa + Gym
  assert.equal(week[2].dayKind, 'casa-gym');
  assert.equal(week[2].scheduledHomeCount, 1);
  assert.equal(week[2].scheduledGymCount, 1);
  // Thu = Libre
  assert.equal(week[3].dayKind, 'libre');
  // Fri (Today) = Kine + still preserves scheduled home exercises on that day
  assert.equal(week[4].isToday, true);
  assert.equal(week[4].dayKind, 'kine');
  assert.equal(week[4].scheduledHomeCount, 1);
  // Sat = Gym
  assert.equal(week[5].dayKind, 'gym');
  // Sun = Libre
  assert.equal(week[6].dayKind, 'libre');
});

test('multi-zone anatomical helpers toggle, sanitize, and resolve multiple zones and legacy bilateral fallbacks', () => {
  // Explicit multi-zone selection
  const multi = resolvePatientTreatmentZones({
    affectedAreas: ['rodilla-der', 'lumbar', 'cadera-der'],
    diagnosis: 'Post-op LCA rodilla derecha',
  });
  assert.deepEqual(multi.zoneIds, ['rodilla-der', 'lumbar', 'cadera-der']);
  assert.deepEqual(multi.labels, ['Rodilla derecha', 'Columna lumbar', 'Cadera derecha']);

  // Intentionally cleared empty array stays empty (does not re-infer from diagnosis)
  const cleared = resolvePatientTreatmentZones({
    affectedAreas: [],
    diagnosis: 'Post-op LCA rodilla derecha',
  });
  assert.deepEqual(cleared.zoneIds, []);
  assert.deepEqual(cleared.labels, []);

  // Legacy patient without affectedAreas expands bilateral diagnosis into both left & right zones
  const bilateralFallback = resolvePatientTreatmentZones({
    diagnosis: 'Condromalacia rotuliana bilateral',
  });
  assert.deepEqual(bilateralFallback.zoneIds, ['rodilla-der', 'rodilla-izq']);
  assert.deepEqual(bilateralFallback.labels, ['Rodilla derecha', 'Rodilla izquierda']);

  // toggleTreatmentZone adds, removes, and preserves order
  const added1 = toggleTreatmentZone(['rodilla-der'], 'lumbar');
  assert.deepEqual(added1, ['rodilla-der', 'lumbar']);
  const added2 = toggleTreatmentZone(added1, 'cadera-der');
  assert.deepEqual(added2, ['rodilla-der', 'lumbar', 'cadera-der']);
  const removed = toggleTreatmentZone(added2, 'lumbar');
  assert.deepEqual(removed, ['rodilla-der', 'cadera-der']);

  // sanitizeAffectedAreas drops invalid values and duplicates
  assert.deepEqual(
    sanitizeAffectedAreas(['rodilla-der', 'invalid-zone', 'rodilla-der', 'tobillo-izq']),
    ['rodilla-der', 'tobillo-izq'],
  );

  // formatTreatmentAreasSummary stays within Firestore 80-char limit
  const summary = formatTreatmentAreasSummary([
    'cabeza',
    'cervical',
    'hombro-der',
    'brazo-der',
    'antebrazo-der',
    'mano-der',
    'espalda-alta',
    'lumbar',
    'muslo-der',
    'pantorrilla-izq',
    'pie-der',
  ]);
  assert.ok(summary.length <= 80);
  assert.ok(summary.startsWith('Cabeza, Columna cervical'));

  // Newly added full-body regions are accepted by sanitizeAffectedAreas & detectTreatmentZone
  assert.deepEqual(
    sanitizeAffectedAreas([
      'cabeza',
      'brazo-izq',
      'antebrazo-der',
      'mano-izq',
      'muslo-der',
      'pantorrilla-izq',
      'pie-der',
    ]),
    ['cabeza', 'brazo-izq', 'antebrazo-der', 'mano-izq', 'muslo-der', 'pantorrilla-izq', 'pie-der'],
  );
  assert.deepEqual(detectTreatmentZone('Desgarro isquiotibial muslo izquierdo'), {
    zoneId: 'muslo-izq',
    label: 'Muslo izquierdo',
  });
  assert.deepEqual(detectTreatmentZone('Desgarro gemelo pantorrilla derecha'), {
    zoneId: 'pantorrilla-der',
    label: 'Pantorrilla derecha',
  });
  assert.deepEqual(detectTreatmentZone('Fascitis plantar pie izquierdo'), {
    zoneId: 'pie-izq',
    label: 'Pie izquierdo',
  });
  assert.deepEqual(detectTreatmentZone('Dolor ATM y cefalea tensional'), {
    zoneId: 'cabeza',
    label: 'Cabeza',
  });
});

test('diagnosis sync helpers resolve medical & kinesic diagnoses and build evaluation-to-patient sync patches', () => {
  // Prefers master patient medicalDiagnosis and diagnosis
  const syncedDirect = resolveSyncedPatientDiagnoses(
    {
      medicalDiagnosis: 'Rotura LCA rodilla derecha',
      diagnosis: 'Déficit de flexión activa; pronóstico favorable en 12 semanas.',
    },
    [],
  );
  assert.equal(syncedDirect.medicalDiagnosis, 'Rotura LCA rodilla derecha');
  assert.equal(
    syncedDirect.kinesicDiagnosisAndPrognosis,
    'Déficit de flexión activa; pronóstico favorable en 12 semanas.',
  );

  // Falls back to latest evaluation anamnesis.medicalDiagnosis for legacy patients without medicalDiagnosis
  const legacyEval: ClinicalEvaluation = {
    id: 'ev-legacy',
    patientId: 'p-1',
    kinesiologistId: 'k-1',
    date: '2026-12-10',
    type: 'Inicial',
    painRestEva: 1,
    painMovementEva: 3,
    romDegrees: 115,
    romJointLabel: 'Flexión rodilla',
    strengthDaniels: 4,
    functionalTestName: 'Lysholm',
    functionalScore: 76,
    clinicalSummary: 'Pronóstico favorable con fortalecimiento progresivo.',
    anamnesis: {
      medicalDiagnosis: 'Meniscopatía medial rodilla derecha',
    },
    createdAt: '2026-12-10T10:00:00Z',
  };
  const syncedFallback = resolveSyncedPatientDiagnoses(
    { diagnosis: 'Déficit de control motor en rodilla derecha.' },
    [legacyEval],
  );
  assert.equal(syncedFallback.medicalDiagnosis, 'Meniscopatía medial rodilla derecha');
  assert.equal(
    syncedFallback.kinesicDiagnosisAndPrognosis,
    'Déficit de control motor en rodilla derecha.',
  );

  // Evaluation save syncs both medicalDiagnosis and clinicalSummary back to Patient within Firestore limits
  const patch = buildPatientDiagnosisSyncPatch({
    anamnesis: { medicalDiagnosis: '  Tendinopatía supraespinoso derecho  ' },
    clinicalSummary: '  Disquinesia escapular con pronóstico favorable en 6 semanas.  ',
  });
  assert.equal(patch.medicalDiagnosis, 'Tendinopatía supraespinoso derecho');
  assert.equal(patch.diagnosis, 'Disquinesia escapular con pronóstico favorable en 6 semanas.');

  // Rejects medicalDiagnosis > 300 chars in patient validator
  const overlongMedical = validatePatientInput(
    {
      fullName: 'Camila Soto',
      documentId: '18.200.111-4',
      birthDate: '1994-03-15',
      healthInsurance: 'Isapre',
      patientEmail: 'camila@test.cl',
      medicalDiagnosis: 'M'.repeat(301),
      diagnosis: 'Pronóstico favorable',
      goals: '',
      accessCode: 'CAM-1234',
    },
    REF_DATE,
  );
  assert.ok(overlongMedical !== null);
});

test('getUpcomingPatientAppointments, describeRelativeDaysEs, and buildExercisesByDateMap support patient home and routine calendar', () => {
  const appts: Appointment[] = [
    {
      id: 'a-past',
      kinesiologistId: 'k1',
      patientId: 'p1',
      patientName: 'Ana',
      patientEmail: 'ana@test.cl',
      date: '2026-12-17',
      time: '09:00',
      durationMinutes: 60,
      sessionType: 'Sesión Kinésica',
      modality: 'Consulta',
      status: 'Realizada',
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-10T10:00:00Z',
    },
    {
      id: 'a-later',
      kinesiologistId: 'k1',
      patientId: 'p1',
      patientName: 'Ana',
      patientEmail: 'ana@test.cl',
      date: '2026-12-23',
      time: '11:00',
      durationMinutes: 60,
      sessionType: 'Sesión Kinésica',
      modality: 'Consulta',
      status: 'Confirmada',
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-10T10:00:00Z',
    },
    {
      id: 'a-cancel',
      kinesiologistId: 'k1',
      patientId: 'p1',
      patientName: 'Ana',
      patientEmail: 'ana@test.cl',
      date: '2026-12-19',
      time: '10:00',
      durationMinutes: 60,
      sessionType: 'Control',
      modality: 'Online',
      status: 'Cancelada',
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-10T10:00:00Z',
    },
    {
      id: 'a-next',
      kinesiologistId: 'k1',
      patientId: 'p1',
      patientName: 'Ana',
      patientEmail: 'ana@test.cl',
      date: '2026-12-20',
      time: '09:30',
      durationMinutes: 45,
      sessionType: 'Reevaluación',
      modality: 'Consulta',
      status: 'Pendiente',
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-10T10:00:00Z',
    },
  ];

  const upcoming = getUpcomingPatientAppointments(appts, 'p1', '2026-12-18');
  assert.deepEqual(
    upcoming.map((a) => a.id),
    ['a-next', 'a-later'],
  );

  assert.equal(describeRelativeDaysEs('2026-12-18', '2026-12-18'), 'Hoy');
  assert.equal(describeRelativeDaysEs('2026-12-19', '2026-12-18'), 'Mañana');
  assert.equal(describeRelativeDaysEs('2026-12-23', '2026-12-18'), 'En 5 días');
  assert.equal(describeRelativeDaysEs('2026-12-17', '2026-12-18'), 'Ayer');

  const exs: PrescribedExercise[] = [
    {
      ...sampleExercises[0],
      id: 'ex-home',
      active: true,
      scheduledDates: ['2026-12-19', '2026-12-20', '2026-12-21'],
    },
    {
      ...sampleExercises[1],
      id: 'ex-paused',
      active: false,
      scheduledDates: ['2026-12-19'],
    },
  ];

  // Block 2026-12-20 (kine session date)
  const map = buildExercisesByDateMap(exs, new Set(['2026-12-20']));
  assert.deepEqual(
    (map.get('2026-12-19') ?? []).map((e) => e.id),
    ['ex-home'],
  );
  assert.equal(map.has('2026-12-20'), false);
  assert.deepEqual(
    (map.get('2026-12-21') ?? []).map((e) => e.id),
    ['ex-home'],
  );
});

test('automatic role detection resolves kinesiologist vs patient accounts and enforces cloud role-switch permissions', () => {
  assert.equal(normalizeEmailAddress('  FrancoJulianRL@gmail.com '), 'francojulianrl@gmail.com');
  assert.equal(isKinesiologistEmail('francojulianrl@gmail.com'), true);
  assert.equal(isKinesiologistEmail('  FRANCOJULIANRL@GMAIL.COM  '), true);
  assert.equal(isKinesiologistEmail('paciente@gmail.com'), false);
  assert.equal(isKinesiologistEmail(''), false);
  assert.equal(isKinesiologistEmail(null), false);
  assert.equal(isKinesiologistEmail(undefined), false);

  assert.equal(resolveRoleForAuthenticatedEmail('francojulianrl@gmail.com'), 'kinesiologist');
  assert.equal(resolveRoleForAuthenticatedEmail('  FrancoJulianRL@Gmail.com '), 'kinesiologist');
  assert.equal(resolveRoleForAuthenticatedEmail('sofia.mendez@gmail.com'), 'patient');
  assert.equal(resolveRoleForAuthenticatedEmail(null), 'patient');

  // Cloud mode: only kinesiologist can switch roles; patients are locked to Patient App
  assert.equal(canUserSwitchRole('cloud', 'francojulianrl@gmail.com'), true);
  assert.equal(canUserSwitchRole('cloud', 'sofia.mendez@gmail.com'), false);
  assert.equal(canUserSwitchRole('cloud', null), false);

  // Gateway mode: unauthenticated users cannot switch roles
  assert.equal(canUserSwitchRole('gateway', null), false);
  assert.equal(canUserSwitchRole('gateway', 'francojulianrl@gmail.com'), false);
});

test('daily wellness, Borg CR-10 RPE, hydration goals, validators, and readiness trend work accurately', () => {
  assert.equal(calculateWaterGoalMl(undefined), 2500);
  assert.equal(calculateWaterGoalMl(61), 2250); // 61 * 35 = 2135 -> nearest 250 = 2250
  assert.equal(calculateWaterGoalMl(84), 3000); // 84 * 35 = 2940 -> nearest 250 = 3000
  assert.equal(calculateWaterGoalMl(40), 1750); // clamped floor

  const total = calculateWellnessTotal({ sleep: 4, fatigue: 4, soreness: 4, stress: 5, mood: 4 });
  assert.equal(total, 21);
  assert.equal(describeWellnessStatus(21).label, 'Óptimo');
  assert.equal(describeWellnessStatus(17).label, 'Moderado');
  assert.equal(describeWellnessStatus(12).label, 'Fatiga');

  assert.equal(describeRpeLevel(2).zone, 'Recuperación');
  assert.equal(describeRpeLevel(6).label, 'Moderado alto');
  assert.equal(describeRpeLevel(10).zone, 'Máximo');

  assert.equal(describeHydrationStatus(500, 2500).label, 'Baja');
  assert.equal(describeHydrationStatus(1500, 2500).label, 'En progreso');
  assert.equal(describeHydrationStatus(2250, 2500).label, 'Óptima');
  assert.equal(formatLitersEs(1500), '1,5 L');
  assert.equal(formatLitersEs(2000), '2 L');

  assert.equal(
    validateDailyCheckInInput({
      date: '2026-12-19',
      wellness: { sleep: 4, fatigue: 4, soreness: 4, stress: 4, mood: 5 },
      rpe: 6,
      waterMl: 1500,
      waterGoalMl: 2250,
    }),
    null,
  );
  assert.ok(
    validateDailyCheckInInput({
      date: '2026-12-19',
      wellness: { sleep: 6, fatigue: 4, soreness: 4, stress: 4, mood: 5 },
      waterMl: 1500,
      waterGoalMl: 2250,
    }),
  );
  assert.ok(
    validateDailyCheckInInput({
      date: '2026-12-19',
      rpe: 11,
      waterMl: 1500,
      waterGoalMl: 2250,
    }),
  );

  const checkIns: DailyCheckIn[] = [
    {
      id: 'chk-2026-12-17',
      patientId: 'p-1',
      authorUid: 'u-1',
      date: '2026-12-17',
      wellness: { sleep: 3, fatigue: 3, soreness: 3, stress: 4, mood: 4 },
      wellnessTotal: 17,
      rpe: 7,
      waterMl: 1750,
      waterGoalMl: 2250,
      createdAt: '2026-12-17T10:00:00Z',
      updatedAt: '2026-12-17T18:00:00Z',
    },
    {
      id: 'chk-2026-12-19',
      patientId: 'p-1',
      authorUid: 'u-1',
      date: '2026-12-19',
      wellness: { sleep: 5, fatigue: 4, soreness: 4, stress: 4, mood: 5 },
      wellnessTotal: 22,
      rpe: 5,
      waterMl: 2000,
      waterGoalMl: 2250,
      createdAt: '2026-12-19T10:00:00Z',
      updatedAt: '2026-12-19T18:00:00Z',
    },
  ];
  const trend = buildDailyReadinessTrend(checkIns, [], 2250, 10);
  assert.equal(trend.length, 2);
  assert.equal(trend[0].wellnessTotal, 17);
  assert.equal(trend[1].wellnessTotal, 22);
  assert.equal(trend[1].waterLiters, 2);
});

test('jump biomechanics computes direct velocity, force/power, neuromuscular indices (IE, IUB, DBL), reactive RSI & Dalleau stiffness', () => {
  // 1. Direct & Force/Power variables for 70 kg athlete jumping 35 cm (tv = 534 ms)
  const bio = calculateJumpSeriesBiomechanics({
    heightCm: 35,
    flightMs: 534,
    contactTimeMs: 200,
    massKg: 70,
  });
  assert.ok(bio !== null);
  // v0 = 9.81 * 0.534 / 2 = 2.61927 -> ~2.62 m/s
  assert.equal(bio.takeoffVelocityMs, 2.62);
  assert.equal(bio.velocitySource, 'flight');
  // Sayers Peak Power = 60.7 * 35 + 45.3 * 70 - 2055 = 2124.5 + 3171 - 2055 = 3240.5 -> 3241 W
  assert.equal(bio.peakPowerSayersW, 3241);
  // Relative Peak Power = 3240.5 / 70 = 46.29 -> 46.3 W/kg
  assert.equal(bio.relativePeakPowerWKg, 46.3);
  // Lewis Mean Power = sqrt(4.9) * 70 * 9.81 * sqrt(0.35) = ~900 W
  assert.ok(bio.meanPowerLewisW !== null && bio.meanPowerLewisW > 880 && bio.meanPowerLewisW < 920);
  // Mechanical Impulse I = m * v0 = 70 * 2.61927 = ~183.3 N·s
  assert.ok(bio.mechanicalImpulseNs !== null && Math.abs(bio.mechanicalImpulseNs - 183.3) <= 0.5);
  // Potential Energy Ep = m * g * h = 70 * 9.81 * 0.35 = 240.3 J
  assert.equal(bio.potentialEnergyJ, 240.3);
  // Reactive RSI: h_m / tc = 0.35 / 0.20 = 1.75 m/s; tv / tc = 0.534 / 0.20 = 2.67
  assert.equal(bio.rsiHeightContact, 1.75);
  assert.equal(bio.rsiFlightContact, 2.67);
  // Mean relative force = 1 + tv/tc = 3.67 BW
  assert.equal(bio.meanReactiveForceRelBw, 3.67);
  assert.ok(bio.meanReactiveForceRelNKg !== null && Math.abs(bio.meanReactiveForceRelNKg - 36.0) <= 0.5);
  // Dalleau leg stiffness should be realistic (~15–35 kN/m)
  assert.ok(bio.legStiffnessKnM !== null && bio.legStiffnessKnM > 15 && bio.legStiffnessKnM < 35);

  // Without massKg, direct v0 and RSI still compute while force/power remain null
  const noMassBio = calculateJumpSeriesBiomechanics({
    heightCm: 30,
    flightMs: null,
    contactTimeMs: 220,
    massKg: null,
  });
  assert.ok(noMassBio !== null);
  assert.equal(noMassBio.velocitySource, 'height');
  assert.equal(noMassBio.takeoffVelocityMs, 2.43); // sqrt(2 * 9.81 * 0.30) = 2.426
  assert.equal(noMassBio.peakPowerSayersW, null);
  assert.equal(noMassBio.rsiHeightContact, 1.36);

  // 2. Neuromuscular Indices: IE (cmj, sj), DBL
  const ie = calculateElasticityIndex(34.5, 30); // (34.5 - 30) / 30 * 100 = 15%
  assert.ok(ie !== null);
  assert.equal(ie.percent, 15);
  assert.equal(ie.tone, 'emerald');

  const dbl = calculateBilateralDeficit(34, 18, 18); // (34 - 36) / 36 * 100 = -5.6%
  assert.ok(dbl !== null);
  assert.equal(dbl.percent, -5.6);
  assert.equal(dbl.unipodalSumCm, 36);

  // 3. Effective patient weight resolution picks the newest bodyComposition/evaluation over patient profile
  const resolvedWeight = resolveEffectivePatientWeightKg(
    { weightKg: 72 },
    [
      {
        date: '2026-12-20',
        weightKg: 68.5,
      },
    ],
    [],
  );
  assert.equal(resolvedWeight, 68.5);

  // 4. Full profile builder aggregates all 4 sections cleanly
  const jumpRec: JumpAssessmentRecord = {
    id: 'jmp-bio-1',
    patientId: 'p-1',
    kinesiologistId: 'k-1',
    date: '2026-12-21',
    protocols: {
      sj_hip: { bipodal: { jump1Cm: 30, jump1FlightMs: 495 } },
      cmj_hip: { bipodal: { jump1Cm: 34.5, jump1FlightMs: 530 } },
      cmj_free: { bipodal: { jump1Cm: 39.7, jump1FlightMs: 569 } },
      sl_cmj_hip: {
        left: { jump1Cm: 18.2, jump1FlightMs: 385 },
        right: { jump1Cm: 17.8, jump1FlightMs: 381 },
      },
      dj_hip: { dropHeightCm: 30, bipodal: { jump1Cm: 32, jump1FlightMs: 511, contactTimeMs: 195 } },
    },
    createdAt: '2026-12-21T10:00:00Z',
  };
  const profile = buildJumpBiomechanicsProfile(jumpRec, 70);
  assert.equal(profile.referenceProtocolId, 'cmj_hip');
  assert.ok(profile.directAndPower !== null && profile.directAndPower.peakPowerSayersW !== null);
  assert.ok(profile.elasticityIndex !== null && profile.elasticityIndex.percent === 15);
  assert.ok(profile.armUtilizationIndex !== null && profile.armUtilizationIndex.percent > 14);
  assert.ok(profile.bilateralDeficit !== null && profile.bilateralDeficit.percent < 0);
  assert.equal(profile.reactiveProtocolId, 'dj_hip');
  assert.ok(profile.reactive !== null && profile.reactive.rsiHeightContact !== null);
});

test('routines support daily schedules, blocked kine day exclusion, grouping by routineOrder, and HTTPS video validation', () => {
  // Video URL validator allows https:// and rejects http://, javascript:, or invalid URLs
  assert.equal(isValidHttpsVideoUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), true);
  assert.equal(isValidHttpsVideoUrl('https://drive.google.com/file/d/1234567890abcdef/view'), true);
  assert.equal(isValidHttpsVideoUrl('http://example.com/video.mp4'), false);
  assert.equal(isValidHttpsVideoUrl('javascript:alert(1)'), false);
  assert.equal(isValidHttpsVideoUrl('not-a-url'), false);

  // Exercise input validator allows empty tips and validates optional videoUrl & routineVideoUrl
  assert.equal(
    validateExerciseInput({
      title: 'Puente de glúteo',
      category: 'Cadera',
      sets: 3,
      reps: '12 reps',
      restSeconds: 60,
      frequency: 'Diario',
      tips: '',
      videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
      routineTitle: 'Rutina Casa Mañana',
      routineVideoUrl: 'https://drive.google.com/file/d/1234567890abcdef/view',
    }),
    null,
  );
  assert.ok(
    validateExerciseInput({
      title: 'Puente de glúteo',
      category: 'Cadera',
      sets: 3,
      reps: '12 reps',
      restSeconds: 60,
      frequency: 'Diario',
      tips: '',
      videoUrl: 'http://insecure.example.com/vid.mp4',
    }),
  );

  // Daily routine starts on 2026-12-16 and skips blocked kine date 2026-12-18
  const dailyEx1: PrescribedExercise = {
    ...sampleExercises[0],
    id: 'ex-daily-2',
    title: 'Movilidad torácica',
    routineId: 'rut-casa-1',
    routineTitle: 'Rutina Casa Diaria',
    routineOrder: 1,
    scheduleMode: 'daily',
    dailyStartDate: '2026-12-16',
    routineVideoUrl: 'https://youtu.be/dQw4w9WgXcQ',
    videoId: 'vid-abc-123',
    videoName: 'movilidad.mp4',
    scheduledDates: [],
    active: true,
  };
  const dailyEx0: PrescribedExercise = {
    ...sampleExercises[0],
    id: 'ex-daily-1',
    title: 'Activación de core',
    routineId: 'rut-casa-1',
    routineTitle: 'Rutina Casa Diaria',
    routineOrder: 0,
    scheduleMode: 'daily',
    dailyStartDate: '2026-12-16',
    routineVideoUrl: 'https://youtu.be/dQw4w9WgXcQ',
    scheduledDates: [],
    active: true,
  };

  const blocked = new Set(['2026-12-18']);
  assert.equal(isExerciseScheduledOnDate(dailyEx0, '2026-12-15', blocked), false); // before start
  assert.equal(isExerciseScheduledOnDate(dailyEx0, '2026-12-16', blocked), true);
  assert.equal(isExerciseScheduledOnDate(dailyEx0, '2026-12-18', blocked), false); // kine session day
  assert.equal(isExerciseScheduledOnDate(dailyEx0, '2026-12-19', blocked), true);

  const visible = ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'];
  const map = buildExercisesByDateMap([dailyEx1, dailyEx0], blocked, visible);
  assert.equal(map.has('2026-12-15'), false);
  assert.equal(map.has('2026-12-18'), false);
  assert.deepEqual(
    (map.get('2026-12-17') ?? []).map((e) => e.id),
    ['ex-daily-1', 'ex-daily-2'],
  );

  // groupExercisesIntoRoutines preserves routineOrder and propagates video metadata
  const groups = groupExercisesIntoRoutines([dailyEx1, dailyEx0]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].routineId, 'rut-casa-1');
  assert.equal(groups[0].routineTitle, 'Rutina Casa Diaria');
  assert.equal(groups[0].scheduleMode, 'daily');
  assert.equal(groups[0].hasAnyVideo, true);
  assert.deepEqual(
    groups[0].exercises.map((e) => e.id),
    ['ex-daily-1', 'ex-daily-2'],
  );

  // Without a blocked set (standard app behavior), daily routines run EVERY day from dailyStartDate including kine days
  const unblockedMap = buildExercisesByDateMap([dailyEx1, dailyEx0], undefined, visible);
  assert.equal(unblockedMap.has('2026-12-15'), false);
  assert.deepEqual(
    (unblockedMap.get('2026-12-18') ?? []).map((e) => e.id),
    ['ex-daily-1', 'ex-daily-2'],
  );

  // Weekly plan reflects daily routines on all days from dailyStartDate including days with a kine session
  const week = buildPatientWeeklyPlan('2026-12-18', [], [dailyEx0], [], 'p-1');
  // Mon 14 & Tue 15 are before 2026-12-16 -> libre; Wed 16..Sun 20 -> casa
  assert.equal(week[0].dayKind, 'libre');
  assert.equal(week[1].dayKind, 'libre');
  assert.equal(week[2].dayKind, 'casa');
  assert.equal(week[6].dayKind, 'casa');
});

test('multi-video exercises sanitize, fall back to legacy single video, validate limits, and propagate hasAnyVideo', () => {
  // Legacy single-video fallback
  const legacyList = getExerciseVideos({
    videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
  });
  assert.equal(legacyList.length, 1);
  assert.equal(legacyList[0].videoUrl, 'https://youtu.be/dQw4w9WgXcQ');

  // Multi-video array takes precedence and preserves order + optional labels (mixing URL and cloud MP4)
  const multi = getExerciseVideos({
    videoUrl: 'https://youtu.be/legacy',
    videos: [
      { id: 'v1', label: 'Vista frontal', videoUrl: 'https://youtu.be/front123' },
      { id: 'v2', label: 'Vista lateral', videoId: 'jvid-1234', videoName: 'lateral.mp4' },
    ],
  });
  assert.equal(multi.length, 2);
  assert.equal(multi[0].label, 'Vista frontal');
  assert.equal(multi[0].videoUrl, 'https://youtu.be/front123');
  assert.equal(multi[1].label, 'Vista lateral');
  assert.equal(multi[1].videoId, 'jvid-1234');

  // Sanitizer strips invalid URLs, empty entries, and caps at 10
  const twelve = Array.from({ length: 12 }, (_, idx) => ({
    id: `v-${idx + 1}`,
    videoUrl: `https://example.com/v${idx + 1}.mp4`,
  }));
  assert.equal(sanitizeExerciseVideos(twelve).length, 10);
  assert.equal(
    sanitizeExerciseVideos([{ id: 'bad', videoUrl: 'http://insecure.com/a.mp4' }]).length,
    0,
  );

  // Validator accepts valid multi-video list and rejects >10, invalid URL, or >80-char label
  const baseInput = {
    title: 'Sentadilla búlgara',
    category: 'Rodilla',
    sets: 3,
    reps: '10 reps',
    restSeconds: 60,
    frequency: 'Diario',
    tips: '',
  };
  assert.equal(
    validateExerciseInput({
      ...baseInput,
      videos: [
        { label: 'Vista frontal', videoUrl: 'https://youtu.be/front123' },
        { label: 'Vista lateral', videoId: 'jvid-555', videoName: 'lateral.mp4' },
      ],
    }),
    null,
  );
  assert.ok(validateExerciseInput({ ...baseInput, videos: twelve }));
  assert.ok(
    validateExerciseInput({
      ...baseInput,
      videos: [{ label: 'X'.repeat(81), videoUrl: 'https://youtu.be/front123' }],
    }),
  );
  assert.ok(
    validateExerciseInput({
      ...baseInput,
      videos: [{ label: 'Vista 1', videoUrl: 'http://insecure.test/a.mp4' }],
    }),
  );

  // groupExercisesIntoRoutines detects hasAnyVideo when only videos[] is populated
  const exWithVideosOnly: PrescribedExercise = {
    ...sampleExercises[0],
    id: 'ex-multi-v',
    videoUrl: undefined,
    videoId: undefined,
    videos: [{ id: 'v1', label: 'Ángulo 1', videoUrl: 'https://youtu.be/abc123' }],
  };
  const groups = groupExercisesIntoRoutines([exWithVideosOnly]);
  assert.equal(groups[0].hasAnyVideo, true);
});

test('groupExercisesIntoRoutines orders routines chronologically by timeOfDay and sanitizes saved templates', () => {
  assert.equal(normalizeRoutineTimeOfDay('Mañana'), 'Mañana');
  assert.equal(normalizeRoutineTimeOfDay('Tarde'), 'Tarde');
  assert.equal(normalizeRoutineTimeOfDay('Noche'), 'Noche');
  assert.equal(normalizeRoutineTimeOfDay('Libre'), 'Libre');
  assert.equal(normalizeRoutineTimeOfDay('invalid'), undefined);
  assert.ok(getRoutineTimeOfDayOrder('Mañana') < getRoutineTimeOfDayOrder('Tarde'));
  assert.ok(getRoutineTimeOfDayOrder('Tarde') < getRoutineTimeOfDayOrder('Noche'));
  assert.ok(getRoutineTimeOfDayOrder('Noche') < getRoutineTimeOfDayOrder('Libre'));
  assert.equal(getRoutineTimeOfDayOrder(undefined), getRoutineTimeOfDayOrder('Libre'));

  const nightEx: PrescribedExercise = {
    ...sampleExercises[0],
    id: 'ex-night',
    routineId: 'rut-night',
    routineTitle: 'Movilidad nocturna',
    timeOfDay: 'Noche',
  };
  const morningEx: PrescribedExercise = {
    ...sampleExercises[0],
    id: 'ex-morning',
    routineId: 'rut-morning',
    routineTitle: 'Activación matinal',
    timeOfDay: 'Mañana',
  };
  const freeEx: PrescribedExercise = {
    ...sampleExercises[0],
    id: 'ex-free',
    routineId: 'rut-free',
    routineTitle: 'Rutina libre',
    timeOfDay: undefined,
  };
  const afternoonEx: PrescribedExercise = {
    ...sampleExercises[0],
    id: 'ex-afternoon',
    routineId: 'rut-afternoon',
    routineTitle: 'Fuerza tarde',
    timeOfDay: 'Tarde',
  };

  const ordered = groupExercisesIntoRoutines([nightEx, freeEx, afternoonEx, morningEx]);
  assert.deepEqual(
    ordered.map((g) => g.routineTitle),
    ['Activación matinal', 'Fuerza tarde', 'Movilidad nocturna', 'Rutina libre'],
  );
  assert.deepEqual(
    ordered.map((g) => g.timeOfDay),
    ['Mañana', 'Tarde', 'Noche', undefined],
  );

  // sanitizeSavedRoutineExercises drops short titles, clamps dosage, cleans videos, caps at 30
  const sanitized = sanitizeSavedRoutineExercises([
    {
      title: 'A',
      category: 'Rodilla',
      sets: 3,
      reps: '10',
      restSeconds: 45,
      tips: '',
    },
    {
      title: '  Puente glúteo unilateral  ',
      category: 'Cadera',
      sets: 99,
      reps: '12 por lado',
      restSeconds: 999,
      tips: 'Mantener pelvis nivelada',
      videos: [
        { id: 'v1', label: 'Vista frontal', videoUrl: 'https://youtu.be/abc123' },
        { id: 'v2', label: 'Mala URL', videoUrl: 'http://insecure.test/bad.mp4' },
      ],
    },
  ]);

  assert.equal(sanitized.length, 1);
  assert.equal(sanitized[0].title, 'Puente glúteo unilateral');
  assert.equal(sanitized[0].sets, 20);
  assert.equal(sanitized[0].restSeconds, 600);
  assert.equal(sanitized[0].videos?.length, 1);
  assert.equal(sanitized[0].videos?.[0]?.videoUrl, 'https://youtu.be/abc123');

  const thirtyFive = Array.from({ length: 35 }, (_, i) => ({
    title: `Ejercicio ${i + 1}`,
    category: 'Rodilla',
    sets: 3,
    reps: '10',
    restSeconds: 45,
    tips: '',
  }));
  assert.equal(sanitizeSavedRoutineExercises(thirtyFive).length, 30);
});

test('describePatientRehabStage maps rehab phase and status to Recuperación / Readaptación / Al 100%', () => {
  assert.deepEqual(describePatientRehabStage('Aguda', 'Activo'), {
    label: 'Recuperación',
    step: 1,
    tone: 'bad',
  });
  assert.deepEqual(describePatientRehabStage('Subaguda', 'Activo'), {
    label: 'Recuperación',
    step: 1,
    tone: 'regular',
  });
  assert.deepEqual(describePatientRehabStage('Readaptación', 'Activo'), {
    label: 'Readaptación',
    step: 2,
    tone: 'regular',
  });
  assert.deepEqual(describePatientRehabStage('Alta', 'Activo'), {
    label: 'Al 100%',
    step: 3,
    tone: 'good',
  });
  assert.deepEqual(describePatientRehabStage('Readaptación', 'Alta'), {
    label: 'Al 100%',
    step: 3,
    tone: 'good',
  });
});

test('evaluateWeightStatus, evaluateBodyFatPercent, and evaluateProteinPercent classify Bien, Regular, and Mal', () => {
  assert.equal(evaluateWeightStatus(72, 178)?.tone, 'good');
  assert.equal(evaluateWeightStatus(85, 178)?.tone, 'regular');
  assert.equal(evaluateWeightStatus(105, 178)?.tone, 'bad');
  assert.equal(evaluateWeightStatus(72, undefined), null);

  assert.equal(evaluateBodyFatPercent(16.5, 'Hombre')?.tone, 'good');
  assert.equal(evaluateBodyFatPercent(22.5, 'Hombre')?.tone, 'regular');
  assert.equal(evaluateBodyFatPercent(28.0, 'Hombre')?.tone, 'bad');
  assert.equal(evaluateBodyFatPercent(24.0, 'Mujer')?.tone, 'good');
  assert.equal(evaluateBodyFatPercent(31.0, 'Mujer')?.tone, 'regular');
  assert.equal(evaluateBodyFatPercent(36.0, 'Mujer')?.tone, 'bad');

  assert.equal(evaluateProteinPercent(17.4, 'Hombre')?.tone, 'good');
  assert.equal(evaluateProteinPercent(15.2, 'Hombre')?.tone, 'regular');
  assert.equal(evaluateProteinPercent(13.8, 'Hombre')?.tone, 'bad');
  assert.equal(evaluateProteinPercent(15.5, 'Mujer')?.tone, 'good');
  assert.equal(evaluateProteinPercent(14.0, 'Mujer')?.tone, 'regular');
  assert.equal(evaluateProteinPercent(12.8, 'Mujer')?.tone, 'bad');
});

test('calculateWeeklyInternalLoad sums current Mon–Sun session UA and grades load', () => {
  // 2026-12-30 is Wednesday -> Mon 2026-12-28 .. Sun 2027-01-03
  const checkIns: DailyCheckIn[] = [
    {
      id: 'chk-1',
      patientId: 'p-1',
      authorUid: 'u-1',
      date: '2026-12-28',
      rpe: 6,
      waterMl: 2000,
      waterGoalMl: 2500,
      createdAt: '2026-12-28T10:00:00Z',
      updatedAt: '2026-12-28T10:00:00Z',
    },
    {
      id: 'chk-2',
      patientId: 'p-1',
      authorUid: 'u-1',
      date: '2026-12-30',
      rpe: 7,
      waterMl: 2000,
      waterGoalMl: 2500,
      createdAt: '2026-12-30T10:00:00Z',
      updatedAt: '2026-12-30T10:00:00Z',
    },
  ];
  const evolutions: ClinicalEvolution[] = [
    {
      id: 'evo-prev-week',
      patientId: 'p-1',
      kinesiologistId: 'k-1',
      date: '2026-12-26', // previous week Saturday — must NOT be counted
      sessionNumber: 1,
      workDurationMinutes: 60,
      painEva: 2,
      mobilityNotes: '',
      treatmentPerformed: '',
      createdAt: '2026-12-26T10:00:00Z',
    },
    {
      id: 'evo-1',
      patientId: 'p-1',
      kinesiologistId: 'k-1',
      date: '2026-12-28',
      sessionNumber: 2,
      workDurationMinutes: 50, // 6 * 50 = 300 UA
      painEva: 2,
      mobilityNotes: '',
      treatmentPerformed: '',
      createdAt: '2026-12-28T10:00:00Z',
    },
    {
      id: 'evo-2',
      patientId: 'p-1',
      kinesiologistId: 'k-1',
      date: '2026-12-30',
      sessionNumber: 3,
      workDurationMinutes: 60, // 7 * 60 = 420 UA
      painEva: 2,
      mobilityNotes: '',
      treatmentPerformed: '',
      createdAt: '2026-12-30T10:00:00Z',
    },
  ];

  const weekly = calculateWeeklyInternalLoad(checkIns, evolutions, [], '2026-12-30');
  assert.equal(weekly.totalLoadAu, 720);
  assert.equal(weekly.sessionCount, 2);
  assert.equal(weekly.status.tone, 'good');
  assert.equal(weekly.status.label, 'Bien');
});


