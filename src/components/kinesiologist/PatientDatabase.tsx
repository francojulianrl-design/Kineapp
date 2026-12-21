import React, { useMemo, useState } from 'react';
import { Plus, Search, Smartphone, X } from 'lucide-react';
import { useClinicalStore } from '../../context/ClinicalStoreContext';
import { InteractiveBodySilhouetteCard } from '../patient/BodySilhouetteCard';
import type {
  HealthInsurance,
  PatientSex,
  PatientStatus,
  RehabPhase,
  SelectableZoneId,
} from '../../types/clinical';
import {
  calculateAdherencePercent,
  calculateAgeFromBirthDate,
  calculateBmi,
  describeEvaSeverity,
  formatClinicalSaveError,
  formatIsoDate,
  formatTreatmentAreasSummary,
  generateAccessCode,
  toggleTreatmentZone,
  validatePatientInput,
} from '../../utils/clinicalMath';

interface PatientDatabaseProps {
  onSelectPatient: (patientId: string) => void;
  onPreviewPatientApp: (patientId: string) => void;
  showCreateModal: boolean;
  onCloseCreateModal: () => void;
  onOpenCreateModal: () => void;
}

export function PatientDatabase({
  onSelectPatient,
  onPreviewPatientApp,
  showCreateModal,
  onCloseCreateModal,
  onOpenCreateModal,
}: PatientDatabaseProps) {
  const {
    patients,
    allExercisesByPatient,
    allWorkoutLogsByPatient,
    allEvolutionsByPatient,
    addPatient,
  } = useClinicalStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Todos' | PatientStatus>('Todos');

  // New Patient Form State
  const [fullName, setFullName] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [sex, setSex] = useState<PatientSex>('Mujer');
  const [healthInsurance, setHealthInsurance] = useState<HealthInsurance>('Fonasa');
  const [weightKg, setWeightKg] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [patientEmail, setPatientEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [medicalDiagnosis, setMedicalDiagnosis] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [selectedZones, setSelectedZones] = useState<SelectableZoneId[]>([]);
  const [phase, setPhase] = useState<RehabPhase>('Subaguda');
  const [status, setStatus] = useState<PatientStatus>('Activo');
  const [planTotalSessions, setPlanTotalSessions] = useState<number>(10);
  const [weeklyTargetSessions, setWeeklyTargetSessions] = useState<number>(3);
  const [goals, setGoals] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const todayIso = useMemo(() => formatIsoDate(new Date()), []);
  const computedFormAge = useMemo(
    () => calculateAgeFromBirthDate(birthDate, todayIso),
    [birthDate, todayIso],
  );
  const parsedWeightKg =
    weightKg.trim() === '' ? undefined : Number(weightKg.trim().replace(',', '.'));
  const parsedHeightCm =
    heightCm.trim() === '' ? undefined : Number(heightCm.trim().replace(',', '.'));
  const computedFormBmi = useMemo(
    () => calculateBmi(parsedWeightKg, parsedHeightCm),
    [parsedWeightKg, parsedHeightCm],
  );

  const filteredPatients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return patients.filter((p) => {
      const matchesStatus = statusFilter === 'Todos' || p.status === statusFilter;
      const matchesSearch =
        q.length === 0 ||
        p.fullName.toLowerCase().includes(q) ||
        (p.medicalDiagnosis ?? '').toLowerCase().includes(q) ||
        p.diagnosis.toLowerCase().includes(q) ||
        p.healthInsurance.toLowerCase().includes(q) ||
        p.documentId.toLowerCase().includes(q) ||
        p.accessCode.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [patients, searchQuery, statusFilter]);

  const resetForm = () => {
    setFullName('');
    setDocumentId('');
    setBirthDate('');
    setSex('Mujer');
    setHealthInsurance('Fonasa');
    setWeightKg('');
    setHeightCm('');
    setPatientEmail('');
    setPhone('');
    setMedicalDiagnosis('');
    setDiagnosis('');
    setSelectedZones([]);
    setPhase('Subaguda');
    setStatus('Activo');
    setPlanTotalSessions(10);
    setWeeklyTargetSessions(3);
    setGoals('');
    setFormError(null);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const generatedCode = generateAccessCode(fullName || 'KIN');

    const validationErr = validatePatientInput(
      {
        fullName,
        documentId,
        birthDate,
        healthInsurance,
        weightKg: parsedWeightKg,
        heightCm: parsedHeightCm,
        patientEmail,
        medicalDiagnosis,
        diagnosis,
        goals,
        accessCode: generatedCode,
      },
      todayIso,
    );

    if (validationErr) {
      setFormError(validationErr);
      return;
    }

    const numericAge = calculateAgeFromBirthDate(birthDate, todayIso) ?? 0;

    setSubmitting(true);
    setFormError(null);
    try {
      const created = await addPatient({
        fullName: fullName.trim(),
        documentId: documentId.trim(),
        birthDate: birthDate.trim(),
        age: numericAge,
        sex,
        ...(parsedWeightKg !== undefined && Number.isFinite(parsedWeightKg)
          ? { weightKg: parsedWeightKg }
          : {}),
        ...(parsedHeightCm !== undefined && Number.isFinite(parsedHeightCm)
          ? { heightCm: parsedHeightCm }
          : {}),
        healthInsurance,
        patientEmail: patientEmail.trim().toLowerCase(),
        phone: phone.trim(),
        ...(medicalDiagnosis.trim() ? { medicalDiagnosis: medicalDiagnosis.trim() } : {}),
        diagnosis: diagnosis.trim(),
        ...(selectedZones.length > 0
          ? {
              affectedAreas: selectedZones,
              affectedArea: formatTreatmentAreasSummary(selectedZones),
            }
          : {}),
        phase,
        status,
        planTotalSessions,
        weeklyTargetSessions,
        goals: goals.trim(),
        accessCode: generatedCode,
      });
      resetForm();
      onCloseCreateModal();
      onSelectPatient(created.id);
    } catch (error) {
      setFormError(
        formatClinicalSaveError(error, 'No se pudo registrar el paciente. Intenta nuevamente.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Filter & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="patient-search" className="sr-only">
            Buscar paciente por nombre, RUT, diagnóstico o código
          </label>
          <input
            id="patient-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por nombre, diagnóstico, RUT o código..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Filtrar pacientes por estado"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {(['Todos', 'Activo', 'Seguimiento', 'Alta'] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setStatusFilter(item)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === item
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-slate-600 hover:text-[#18181B]'
                }`}
              >
                {item}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F766E] text-white text-sm font-medium hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Nuevo Paciente
          </button>
        </div>
      </div>

      {/* Patient Data Grid */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredPatients.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-[#18181B]">
              No se encontraron pacientes con los filtros actuales.
            </p>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Prueba limpiando la búsqueda o registra un nuevo paciente en la base de datos.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('Todos');
              }}
              className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Limpiar filtros
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Paciente</th>
                  <th className="py-3 px-4">Previsión</th>
                  <th className="py-3 px-4">Diagnóstico</th>
                  <th className="py-3 px-4">Fase / Estado</th>
                  <th className="py-3 px-4 text-right">Último EVA</th>
                  <th className="py-3 px-4 text-right">Adherencia 7d</th>
                  <th className="py-3 px-4">Código App</th>
                  <th className="py-3 px-5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredPatients.map((patient) => {
                  const exs = allExercisesByPatient[patient.id] ?? [];
                  const logs = allWorkoutLogsByPatient[patient.id] ?? [];
                  const evos = allEvolutionsByPatient[patient.id] ?? [];
                  const adherence = calculateAdherencePercent(exs, logs, todayIso, 7);
                  const latestLog = [...logs].sort((a, b) => b.date.localeCompare(a.date))[0];
                  const latestEvo = [...evos].sort((a, b) => b.date.localeCompare(a.date))[0];
                  const latestEva =
                    latestLog && (!latestEvo || latestLog.date >= latestEvo.date)
                      ? latestLog.painEva
                      : latestEvo?.painEva ?? null;
                  const evaInfo = latestEva !== null ? describeEvaSeverity(latestEva) : null;
                  const displayAge =
                    calculateAgeFromBirthDate(patient.birthDate, todayIso) ?? patient.age;

                  return (
                    <tr key={patient.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-5">
                        <button
                          type="button"
                          onClick={() => onSelectPatient(patient.id)}
                          className="text-left group"
                        >
                          <p className="font-semibold text-[#18181B] group-hover:text-[#0F766E] transition-colors">
                            {patient.fullName}
                          </p>
                          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                            RUT {patient.documentId} · {displayAge} años
                          </p>
                        </button>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="text-xs font-medium text-[#18181B]">
                          {patient.healthInsurance}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <p className="text-sm text-slate-800 truncate">{patient.diagnosis}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {exs.filter((e) => e.active).length} ejercicios activos
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="text-xs font-medium text-[#18181B]">{patient.phase}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{patient.status}</p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {evaInfo && latestEva !== null ? (
                          <span className={`text-xs font-semibold ${evaInfo.colorClass}`}>
                            {latestEva}/10 · {evaInfo.label}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">Sin registro</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <span className="text-xs font-semibold text-[#18181B]">{adherence}%</span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {patient.accessCode}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectPatient(patient.id)}
                            className="px-3 py-1.5 rounded-lg bg-[#18181B] text-white text-xs font-medium hover:bg-slate-800 transition-colors"
                          >
                            Abrir ficha
                          </button>
                          <button
                            type="button"
                            onClick={() => onPreviewPatientApp(patient.id)}
                            aria-label={`Abrir app paciente de ${patient.fullName}`}
                            title="Ver App Paciente conectada"
                            className="p-1.5 rounded-lg border border-slate-200 text-[#0F766E] hover:bg-teal-50 transition-colors"
                          >
                            <Smartphone className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Patient Modal */}
      {showCreateModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-new-patient-title"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full p-5 sm:p-6 my-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div>
                <h2 id="modal-new-patient-title" className="font-display text-lg font-bold text-[#18181B]">
                  Registrar nuevo paciente
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Completa la ficha y selecciona una o varias zonas en la silueta para su app conectada.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  onCloseCreateModal();
                }}
                aria-label="Cerrar formulario de nuevo paciente"
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-5 space-y-5" noValidate>
              {formError && (
                <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#B91C1C]">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_248px] gap-5 items-start">
                {/* Left Column: Clinical & Demographic Form Fields */}
                <div className="space-y-4 min-w-0">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="np-name" className="block text-xs font-medium text-slate-700 mb-1">
                        Nombre completo *
                      </label>
                      <input
                        id="np-name"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Ej. Lucía Herrera Díaz"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                      />
                    </div>
                    <div>
                      <label htmlFor="np-doc" className="block text-xs font-medium text-slate-700 mb-1">
                        RUT *
                      </label>
                      <input
                        id="np-doc"
                        type="text"
                        required
                        value={documentId}
                        onChange={(e) => setDocumentId(e.target.value)}
                        placeholder="Ej. 19.240.511-3"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="np-birthdate" className="block text-xs font-medium text-slate-700 mb-1">
                        Fecha de nacimiento *
                      </label>
                      <input
                        id="np-birthdate"
                        type="date"
                        max={todayIso}
                        required
                        value={birthDate}
                        onChange={(e) => setBirthDate(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                      />
                    </div>
                    <div>
                      <span className="block text-xs font-medium text-slate-700 mb-1">
                        Edad
                      </span>
                      <div
                        data-testid="computed-patient-age"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 text-[#18181B] font-mono tabular-nums"
                      >
                        {computedFormAge !== null ? `${computedFormAge} años` : '—'}
                      </div>
                    </div>
                    <div>
                      <label htmlFor="np-insurance" className="block text-xs font-medium text-slate-700 mb-1">
                        Previsión *
                      </label>
                      <select
                        id="np-insurance"
                        value={healthInsurance}
                        onChange={(e) => setHealthInsurance(e.target.value as HealthInsurance)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                      >
                        <option value="Fonasa">Fonasa</option>
                        <option value="Isapre">Isapre</option>
                        <option value="Particular">Particular</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="np-weight" className="block text-xs font-medium text-slate-700 mb-1">
                        Peso (kg)
                      </label>
                      <input
                        id="np-weight"
                        type="number"
                        min={1}
                        max={350}
                        step="0.1"
                        value={weightKg}
                        onChange={(e) => setWeightKg(e.target.value)}
                        placeholder="Ej. 68"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                      />
                    </div>
                    <div>
                      <label htmlFor="np-height" className="block text-xs font-medium text-slate-700 mb-1">
                        Estatura (cm)
                      </label>
                      <input
                        id="np-height"
                        type="number"
                        min={30}
                        max={250}
                        step="1"
                        value={heightCm}
                        onChange={(e) => setHeightCm(e.target.value)}
                        placeholder="Ej. 170"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                      />
                    </div>
                    <div>
                      <span className="block text-xs font-medium text-slate-700 mb-1">
                        IMC automático
                      </span>
                      <div
                        data-testid="computed-patient-bmi"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 font-mono tabular-nums"
                      >
                        {computedFormBmi ? (
                          <span className={`font-semibold ${computedFormBmi.colorClass}`}>
                            {computedFormBmi.value.toFixed(1)} · {computedFormBmi.category}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="np-email" className="block text-xs font-medium text-slate-700 mb-1">
                        Correo del paciente (opcional)
                      </label>
                      <input
                        id="np-email"
                        type="email"
                        value={patientEmail}
                        onChange={(e) => setPatientEmail(e.target.value)}
                        placeholder="Opcional — si no tiene, entra con RUT y Código"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                      />
                    </div>
                    <div>
                      <label htmlFor="np-phone" className="block text-xs font-medium text-slate-700 mb-1">
                        Teléfono
                      </label>
                      <input
                        id="np-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+56 9 8000 0000"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                      />
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label htmlFor="np-medical-diagnosis" className="block text-xs font-medium text-slate-700 mb-1">
                        Diagnóstico médico
                      </label>
                      <input
                        id="np-medical-diagnosis"
                        type="text"
                        value={medicalDiagnosis}
                        onChange={(e) => setMedicalDiagnosis(e.target.value)}
                        placeholder="Ej. Rotura de LCA rodilla derecha / Lumbalgia mecánica"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                      />
                    </div>

                    <div>
                      <label htmlFor="np-diagnosis" className="block text-xs font-medium text-slate-700 mb-1">
                        Diagnóstico kinésico y pronóstico *
                      </label>
                      <textarea
                        id="np-diagnosis"
                        rows={2}
                        required
                        value={diagnosis}
                        onChange={(e) => setDiagnosis(e.target.value)}
                        placeholder="Ej. Déficit de flexión activa y control motor; pronóstico favorable en 6 semanas."
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="np-phase" className="block text-xs font-medium text-slate-700 mb-1">
                        Fase de rehabilitación
                      </label>
                      <select
                        id="np-phase"
                        value={phase}
                        onChange={(e) => setPhase(e.target.value as RehabPhase)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                      >
                        <option value="Aguda">Aguda</option>
                        <option value="Subaguda">Subaguda</option>
                        <option value="Readaptación">Readaptación</option>
                        <option value="Alta">Alta</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="np-status" className="block text-xs font-medium text-slate-700 mb-1">
                        Estado clínico
                      </label>
                      <select
                        id="np-status"
                        value={status}
                        onChange={(e) => setStatus(e.target.value as PatientStatus)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                      >
                        <option value="Activo">Activo</option>
                        <option value="Seguimiento">Seguimiento</option>
                        <option value="Alta">Alta</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="np-plan-sessions" className="block text-xs font-medium text-slate-700 mb-1">
                        Orden / Plan de sesiones
                      </label>
                      <select
                        id="np-plan-sessions"
                        value={planTotalSessions}
                        onChange={(e) => setPlanTotalSessions(Number(e.target.value))}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                      >
                        <option value={5}>5 sesiones</option>
                        <option value={10}>10 sesiones (estándar)</option>
                        <option value={15}>15 sesiones</option>
                        <option value={20}>20 sesiones</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="np-weekly-target" className="block text-xs font-medium text-slate-700 mb-1">
                        Frecuencia semanal objetivo
                      </label>
                      <select
                        id="np-weekly-target"
                        value={weeklyTargetSessions}
                        onChange={(e) => setWeeklyTargetSessions(Number(e.target.value))}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                      >
                        {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                          <option key={n} value={n}>
                            {n} {n === 1 ? 'sesión' : 'sesiones'} / semana
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="np-goals" className="block text-xs font-medium text-slate-700 mb-1">
                      Objetivos del tratamiento
                    </label>
                    <textarea
                      id="np-goals"
                      rows={2}
                      value={goals}
                      onChange={(e) => setGoals(e.target.value)}
                      placeholder="Ej. Recuperar movilidad completa sin dolor y volver a entrenar 3 veces por semana."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                    />
                  </div>
                </div>

                {/* Right Column: Interactive Multi-Zone Body Silhouette & Sex Selector */}
                <div className="w-full lg:w-[248px]">
                  <InteractiveBodySilhouetteCard
                    title="Silueta y zonas"
                    sex={sex}
                    activeZones={selectedZones}
                    onChangeSex={setSex}
                    onToggleZone={(zoneId) =>
                      setSelectedZones((prev) => toggleTreatmentZone(prev, zoneId))
                    }
                    onClearZones={() => setSelectedZones([])}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    onCloseCreateModal();
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-[#0F766E] text-white text-sm font-medium hover:bg-[#115E59] disabled:opacity-60 transition-colors"
                >
                  {submitting ? 'Guardando...' : 'Guardar paciente'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
