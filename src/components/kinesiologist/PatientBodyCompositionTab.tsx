import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { BodyCompositionRecord, Patient } from '../../types/clinical';
import {
  calculateBmi,
  calculateBodyCompositionSummary,
  describeBodyScore,
  describeVisceralFatLevel,
  formatClinicalSaveError,
  formatIsoDate,
  formatShortDateEs,
  validateBodyCompositionInput,
} from '../../utils/clinicalMath';

interface PatientBodyCompositionTabProps {
  patient: Patient;
  records: BodyCompositionRecord[];
  onAddRecord: (
    data: Omit<BodyCompositionRecord, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt'>,
  ) => Promise<void>;
  onDeleteRecord: (recordId: string) => Promise<void>;
}

function parseOptionalNumber(raw: string): number | undefined {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : Number.NaN;
}

function formatMetric(value: number | undefined, suffix: string, decimals = 1): string {
  if (value === undefined || !Number.isFinite(value)) return '—';
  const formatted = decimals === 0 ? String(Math.round(value)) : value.toFixed(decimals);
  return `${formatted}${suffix}`;
}

function formatDelta(delta: number | null, suffix: string): string | null {
  if (delta === null || delta === 0) return null;
  const sign = delta > 0 ? '+' : '';
  return `${sign}${delta.toFixed(1)}${suffix} vs anterior`;
}

export function PatientBodyCompositionTab({
  patient,
  records,
  onAddRecord,
  onDeleteRecord,
}: PatientBodyCompositionTabProps) {
  const todayIso = useMemo(() => formatIsoDate(new Date()), []);
  const sortedRecords = useMemo(
    () =>
      [...records].sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
      ),
    [records],
  );
  const summary = useMemo(() => calculateBodyCompositionSummary(records), [records]);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const activeRecord =
    sortedRecords.find((r) => r.id === selectedRecordId) ?? sortedRecords[0] ?? null;

  const activeHeightCm = activeRecord?.heightCm ?? patient.heightCm;
  const activeBmi = useMemo(
    () => (activeRecord ? calculateBmi(activeRecord.weightKg, activeHeightCm) : null),
    [activeRecord, activeHeightCm],
  );

  // --- New Xiaomi Bioimpedance Form State ---
  const [showForm, setShowForm] = useState(false);
  const [date, setDate] = useState(todayIso);
  // 1. Peso y estructura general
  const [weightKg, setWeightKg] = useState(
    patient.weightKg !== undefined ? String(patient.weightKg) : '',
  );
  const [heightCm, setHeightCm] = useState(
    patient.heightCm !== undefined ? String(patient.heightCm) : '',
  );
  const [fatFreeMassKg, setFatFreeMassKg] = useState('');
  const [bodyScore, setBodyScore] = useState('');
  // 2. Grasa
  const [bodyFatPercent, setBodyFatPercent] = useState('');
  const [totalFatMassKg, setTotalFatMassKg] = useState('');
  const [visceralFatLevel, setVisceralFatLevel] = useState('');
  // 3. Músculo y proteínas
  const [muscleMassKg, setMuscleMassKg] = useState('');
  const [musclePercent, setMusclePercent] = useState('');
  const [skeletalMuscleMassKg, setSkeletalMuscleMassKg] = useState('');
  const [proteinMassKg, setProteinMassKg] = useState('');
  const [proteinPercent, setProteinPercent] = useState('');
  // 4. Hidratación
  const [bodyWaterKg, setBodyWaterKg] = useState('');
  const [bodyWaterPercent, setBodyWaterPercent] = useState('');
  // 5. Hueso
  const [boneMineralMassKg, setBoneMineralMassKg] = useState('');
  const [boneMineralPercent, setBoneMineralPercent] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const formLiveBmi = useMemo(() => {
    const w = parseOptionalNumber(weightKg);
    const h = parseOptionalNumber(heightCm) ?? patient.heightCm;
    return calculateBmi(w, h);
  }, [weightKg, heightCm, patient.heightCm]);

  const openNewForm = () => {
    setDate(todayIso);
    setWeightKg(
      activeRecord?.weightKg !== undefined
        ? String(activeRecord.weightKg)
        : patient.weightKg !== undefined
          ? String(patient.weightKg)
          : '',
    );
    setHeightCm(
      activeRecord?.heightCm !== undefined
        ? String(activeRecord.heightCm)
        : patient.heightCm !== undefined
          ? String(patient.heightCm)
          : '',
    );
    setFatFreeMassKg('');
    setBodyScore('');
    setBodyFatPercent('');
    setTotalFatMassKg('');
    setVisceralFatLevel('');
    setMuscleMassKg('');
    setMusclePercent('');
    setSkeletalMuscleMassKg('');
    setProteinMassKg('');
    setProteinPercent('');
    setBodyWaterKg('');
    setBodyWaterPercent('');
    setBoneMineralMassKg('');
    setBoneMineralPercent('');
    setNotes('');
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedWeight = parseOptionalNumber(weightKg);
    const payload = {
      date,
      weightKg: parsedWeight ?? Number.NaN,
      heightCm: parseOptionalNumber(heightCm),
      fatFreeMassKg: parseOptionalNumber(fatFreeMassKg),
      bodyScore: parseOptionalNumber(bodyScore),
      bodyFatPercent: parseOptionalNumber(bodyFatPercent),
      totalFatMassKg: parseOptionalNumber(totalFatMassKg),
      visceralFatLevel: parseOptionalNumber(visceralFatLevel),
      muscleMassKg: parseOptionalNumber(muscleMassKg),
      musclePercent: parseOptionalNumber(musclePercent),
      skeletalMuscleMassKg: parseOptionalNumber(skeletalMuscleMassKg),
      proteinMassKg: parseOptionalNumber(proteinMassKg),
      proteinPercent: parseOptionalNumber(proteinPercent),
      bodyWaterKg: parseOptionalNumber(bodyWaterKg),
      bodyWaterPercent: parseOptionalNumber(bodyWaterPercent),
      boneMineralMassKg: parseOptionalNumber(boneMineralMassKg),
      boneMineralPercent: parseOptionalNumber(boneMineralPercent),
      notes: notes.trim() || undefined,
    };

    const err = validateBodyCompositionInput(payload);
    if (err) {
      setFormError(err);
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      await onAddRecord(payload);
      setShowForm(false);
      setSelectedRecordId(null);
    } catch (error) {
      setFormError(
        formatClinicalSaveError(
          error,
          'No se pudo guardar la medición corporal. Intenta nuevamente.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const visceralInfo =
    activeRecord?.visceralFatLevel !== undefined
      ? describeVisceralFatLevel(activeRecord.visceralFatLevel)
      : null;
  const scoreInfo =
    activeRecord?.bodyScore !== undefined ? describeBodyScore(activeRecord.bodyScore) : null;
  const isViewingLatest = activeRecord?.id === summary.latest?.id;

  return (
    <section className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-[#18181B]">
            Composición corporal (Báscula Xiaomi)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Registro por categorías: peso y estructura, grasa, músculo y proteínas, hidratación y hueso.
          </p>
        </div>
        <button
          type="button"
          onClick={() => (showForm ? setShowForm(false) : openNewForm())}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#18181B] text-white text-xs font-medium hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          {showForm ? 'Cerrar formulario' : 'Nueva medición'}
        </button>
      </div>

      {/* Create Xiaomi Measurement Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#18181B]">
                Registrar medición de báscula Xiaomi
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                El IMC se calcula automáticamente y el peso corporal actualiza la ficha del paciente.
              </p>
            </div>
            <div className="w-44">
              <label htmlFor="bc-date" className="block text-xs font-medium text-slate-700 mb-1">
                Fecha *
              </label>
              <input
                id="bc-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
          </div>

          {formError && (
            <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#B91C1C]">
              {formError}
            </div>
          )}

          {/* 1. Peso y estructura general */}
          <fieldset className="space-y-3">
            <legend className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              1. Peso y estructura general
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label htmlFor="bc-weight" className="block text-xs font-medium text-slate-700 mb-1">
                  Peso corporal (kg) *
                </label>
                <input
                  id="bc-weight"
                  type="number"
                  step="0.1"
                  min={1}
                  max={350}
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="Ej. 61.0"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="bc-height" className="block text-xs font-medium text-slate-700 mb-1">
                  Estatura (cm)
                </label>
                <input
                  id="bc-height"
                  type="number"
                  step="1"
                  min={30}
                  max={250}
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  placeholder="Ej. 165"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="bc-ffm" className="block text-xs font-medium text-slate-700 mb-1">
                  Peso libre de grasa (kg)
                </label>
                <input
                  id="bc-ffm"
                  type="number"
                  step="0.1"
                  min={1}
                  max={250}
                  value={fatFreeMassKg}
                  onChange={(e) => setFatFreeMassKg(e.target.value)}
                  placeholder="Ej. 46.7"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1">
                  IMC (automático)
                </span>
                <div
                  data-testid="bc-form-bmi"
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
                <label htmlFor="bc-score" className="block text-xs font-medium text-slate-700 mb-1">
                  Puntuación corporal (0–100)
                </label>
                <input
                  id="bc-score"
                  type="number"
                  step="1"
                  min={0}
                  max={100}
                  value={bodyScore}
                  onChange={(e) => setBodyScore(e.target.value)}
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
                <label htmlFor="bc-fat-pct" className="block text-xs font-medium text-slate-700 mb-1">
                  Porcentaje de grasa corporal (%)
                </label>
                <input
                  id="bc-fat-pct"
                  type="number"
                  step="0.1"
                  min={0}
                  max={80}
                  value={bodyFatPercent}
                  onChange={(e) => setBodyFatPercent(e.target.value)}
                  placeholder="Ej. 23.4"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="bc-fat-kg" className="block text-xs font-medium text-slate-700 mb-1">
                  Masa grasa total (kg)
                </label>
                <input
                  id="bc-fat-kg"
                  type="number"
                  step="0.1"
                  min={0}
                  max={250}
                  value={totalFatMassKg}
                  onChange={(e) => setTotalFatMassKg(e.target.value)}
                  placeholder="Ej. 14.3"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="bc-visceral" className="block text-xs font-medium text-slate-700 mb-1">
                  Nivel de grasa visceral
                </label>
                <input
                  id="bc-visceral"
                  type="number"
                  step="1"
                  min={1}
                  max={60}
                  value={visceralFatLevel}
                  onChange={(e) => setVisceralFatLevel(e.target.value)}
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
                <label htmlFor="bc-muscle-kg" className="block text-xs font-medium text-slate-700 mb-1">
                  Masa muscular (kg)
                </label>
                <input
                  id="bc-muscle-kg"
                  type="number"
                  step="0.1"
                  min={1}
                  max={200}
                  value={muscleMassKg}
                  onChange={(e) => setMuscleMassKg(e.target.value)}
                  placeholder="Ej. 44.2"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="bc-muscle-pct" className="block text-xs font-medium text-slate-700 mb-1">
                  Porcentaje muscular (%)
                </label>
                <input
                  id="bc-muscle-pct"
                  type="number"
                  step="0.1"
                  min={0}
                  max={100}
                  value={musclePercent}
                  onChange={(e) => setMusclePercent(e.target.value)}
                  placeholder="Ej. 72.5"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="bc-skeletal-kg" className="block text-xs font-medium text-slate-700 mb-1">
                  Masa muscular esquelética (kg)
                </label>
                <input
                  id="bc-skeletal-kg"
                  type="number"
                  step="0.1"
                  min={1}
                  max={150}
                  value={skeletalMuscleMassKg}
                  onChange={(e) => setSkeletalMuscleMassKg(e.target.value)}
                  placeholder="Ej. 25.8"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="bc-protein-kg" className="block text-xs font-medium text-slate-700 mb-1">
                  Cantidad de proteína (kg)
                </label>
                <input
                  id="bc-protein-kg"
                  type="number"
                  step="0.1"
                  min={0}
                  max={100}
                  value={proteinMassKg}
                  onChange={(e) => setProteinMassKg(e.target.value)}
                  placeholder="Ej. 10.6"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="bc-protein-pct" className="block text-xs font-medium text-slate-700 mb-1">
                  Porcentaje de proteína (%)
                </label>
                <input
                  id="bc-protein-pct"
                  type="number"
                  step="0.1"
                  min={0}
                  max={50}
                  value={proteinPercent}
                  onChange={(e) => setProteinPercent(e.target.value)}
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
                  <label htmlFor="bc-water-kg" className="block text-xs font-medium text-slate-700 mb-1">
                    Agua corporal total (kg)
                  </label>
                  <input
                    id="bc-water-kg"
                    type="number"
                    step="0.1"
                    min={1}
                    max={200}
                    value={bodyWaterKg}
                    onChange={(e) => setBodyWaterKg(e.target.value)}
                    placeholder="Ej. 34.0"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="bc-water-pct" className="block text-xs font-medium text-slate-700 mb-1">
                    Porcentaje de agua corporal (%)
                  </label>
                  <input
                    id="bc-water-pct"
                    type="number"
                    step="0.1"
                    min={0}
                    max={90}
                    value={bodyWaterPercent}
                    onChange={(e) => setBodyWaterPercent(e.target.value)}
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
                  <label htmlFor="bc-bone-kg" className="block text-xs font-medium text-slate-700 mb-1">
                    Contenido mineral óseo / sal ósea (kg)
                  </label>
                  <input
                    id="bc-bone-kg"
                    type="number"
                    step="0.1"
                    min={0.1}
                    max={20}
                    value={boneMineralMassKg}
                    onChange={(e) => setBoneMineralMassKg(e.target.value)}
                    placeholder="Ej. 2.5"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="bc-bone-pct" className="block text-xs font-medium text-slate-700 mb-1">
                    Porcentaje mineral óseo (%)
                  </label>
                  <input
                    id="bc-bone-pct"
                    type="number"
                    step="0.1"
                    min={0}
                    max={25}
                    value={boneMineralPercent}
                    onChange={(e) => setBoneMineralPercent(e.target.value)}
                    placeholder="Ej. 4.1"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>
            </fieldset>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <label htmlFor="bc-notes" className="block text-xs font-medium text-slate-700 mb-1">
              Observaciones clínicas (opcional)
            </label>
            <input
              id="bc-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Medición en ayunas / post entrenamiento / progresión favorable de masa magra."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-medium hover:bg-[#115E59] disabled:opacity-60"
            >
              {submitting ? 'Guardando...' : 'Guardar medición'}
            </button>
          </div>
        </form>
      )}

      {/* Active Record View */}
      {!activeRecord ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-[#18181B]">
            Sin registros de composición corporal aún
          </p>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            Registra la primera evaluación de tu báscula Xiaomi para hacer seguimiento de grasa, músculo, hidratación y hueso.
          </p>
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-medium hover:bg-[#115E59]"
          >
            <Plus className="w-3.5 h-3.5" />
            Registrar primera medición
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Measurement Selector Strip (if multiple weigh-ins exist) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {sortedRecords.map((rec, idx) => {
                const isSelected = rec.id === activeRecord.id;
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => setSelectedRecordId(rec.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors tabular-nums ${
                      isSelected
                        ? 'bg-[#18181B] text-white border-[#18181B]'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-[#18181B]'
                    }`}
                  >
                    {formatShortDateEs(rec.date)}
                    {idx === 0 ? ' · Última' : ''}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                void onDeleteRecord(activeRecord.id);
                setSelectedRecordId(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-[#B91C1C] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Eliminar medición
            </button>
          </div>

          {/* 5 Xiaomi Categories Structured Clinical Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* 1. Peso y estructura general */}
            <article className="bg-white border border-slate-200 rounded-xl p-5 lg:col-span-2">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h3 className="font-display text-sm font-semibold text-[#18181B]">
                  Peso y estructura general
                </h3>
                <span className="text-xs text-slate-500 tabular-nums">
                  {formatShortDateEs(activeRecord.date)}
                </span>
              </div>
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-5 pt-4">
                <div>
                  <dt className="text-xs text-slate-500">Peso corporal</dt>
                  <dd className="text-xl font-semibold text-[#18181B] tabular-nums mt-1">
                    {formatMetric(activeRecord.weightKg, ' kg')}
                  </dd>
                  {isViewingLatest && formatDelta(summary.weightDelta, ' kg') && (
                    <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                      {formatDelta(summary.weightDelta, ' kg')}
                    </p>
                  )}
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Peso libre de grasa (masa magra)</dt>
                  <dd className="text-xl font-semibold text-[#18181B] tabular-nums mt-1">
                    {formatMetric(activeRecord.fatFreeMassKg, ' kg')}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">IMC (Índice de Masa Corporal)</dt>
                  <dd className="text-xl font-semibold tabular-nums mt-1">
                    {activeBmi ? (
                      <span className={activeBmi.colorClass}>{activeBmi.value.toFixed(1)}</span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </dd>
                  {activeBmi && (
                    <p className={`text-xs font-medium mt-0.5 ${activeBmi.colorClass}`}>
                      {activeBmi.category}
                    </p>
                  )}
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Puntuación corporal general</dt>
                  <dd className="text-xl font-semibold tabular-nums mt-1 text-[#18181B]">
                    {activeRecord.bodyScore !== undefined ? (
                      <>
                        {Math.round(activeRecord.bodyScore)}
                        <span className="text-sm font-normal text-slate-400"> / 100</span>
                      </>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </dd>
                  {scoreInfo && (
                    <p className={`text-xs font-medium mt-0.5 ${scoreInfo.colorClass}`}>
                      {scoreInfo.label}
                    </p>
                  )}
                </div>
              </dl>
            </article>

            {/* 2. Grasa */}
            <article className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="font-display text-sm font-semibold text-[#18181B] pb-3 border-b border-slate-100">
                Grasa
              </h3>
              <dl className="grid grid-cols-3 gap-4 pt-4">
                <div>
                  <dt className="text-xs text-slate-500">Grasa corporal</dt>
                  <dd className="text-lg font-semibold text-[#18181B] tabular-nums mt-1">
                    {formatMetric(activeRecord.bodyFatPercent, '%')}
                  </dd>
                  {isViewingLatest && formatDelta(summary.bodyFatDelta, '%') && (
                    <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                      {formatDelta(summary.bodyFatDelta, '%')}
                    </p>
                  )}
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Masa grasa total</dt>
                  <dd className="text-lg font-semibold text-[#18181B] tabular-nums mt-1">
                    {formatMetric(activeRecord.totalFatMassKg, ' kg')}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Grasa visceral</dt>
                  <dd className="text-lg font-semibold tabular-nums mt-1 text-[#18181B]">
                    {activeRecord.visceralFatLevel !== undefined
                      ? `Nivel ${Math.round(activeRecord.visceralFatLevel)}`
                      : '—'}
                  </dd>
                  {visceralInfo && (
                    <p className={`text-xs font-medium mt-0.5 ${visceralInfo.colorClass}`}>
                      {visceralInfo.label}
                    </p>
                  )}
                </div>
              </dl>
            </article>

            {/* 3. Músculo y proteínas */}
            <article className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="font-display text-sm font-semibold text-[#18181B] pb-3 border-b border-slate-100">
                Músculo y proteínas
              </h3>
              <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4">
                <div>
                  <dt className="text-xs text-slate-500">Masa muscular</dt>
                  <dd className="text-lg font-semibold text-[#0F766E] tabular-nums mt-1">
                    {formatMetric(activeRecord.muscleMassKg, ' kg')}
                  </dd>
                  {isViewingLatest && formatDelta(summary.muscleMassDelta, ' kg') && (
                    <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                      {formatDelta(summary.muscleMassDelta, ' kg')}
                    </p>
                  )}
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Porcentaje muscular</dt>
                  <dd className="text-lg font-semibold text-[#18181B] tabular-nums mt-1">
                    {formatMetric(activeRecord.musclePercent, '%')}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Masa muscular esquelética</dt>
                  <dd className="text-lg font-semibold text-[#18181B] tabular-nums mt-1">
                    {formatMetric(activeRecord.skeletalMuscleMassKg, ' kg')}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Cantidad de proteína</dt>
                  <dd className="text-lg font-semibold text-[#18181B] tabular-nums mt-1">
                    {formatMetric(activeRecord.proteinMassKg, ' kg')}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Porcentaje de proteína</dt>
                  <dd className="text-lg font-semibold text-[#18181B] tabular-nums mt-1">
                    {formatMetric(activeRecord.proteinPercent, '%')}
                  </dd>
                </div>
              </dl>
            </article>

            {/* 4. Hidratación */}
            <article className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="font-display text-sm font-semibold text-[#18181B] pb-3 border-b border-slate-100">
                Hidratación
              </h3>
              <dl className="grid grid-cols-2 gap-4 pt-4">
                <div>
                  <dt className="text-xs text-slate-500">Agua corporal total</dt>
                  <dd className="text-lg font-semibold text-[#18181B] tabular-nums mt-1">
                    {formatMetric(activeRecord.bodyWaterKg, ' kg')}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Porcentaje de agua corporal</dt>
                  <dd className="text-lg font-semibold text-[#18181B] tabular-nums mt-1">
                    {formatMetric(activeRecord.bodyWaterPercent, '%')}
                  </dd>
                </div>
              </dl>
            </article>

            {/* 5. Hueso */}
            <article className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="font-display text-sm font-semibold text-[#18181B] pb-3 border-b border-slate-100">
                Hueso
              </h3>
              <dl className="grid grid-cols-2 gap-4 pt-4">
                <div>
                  <dt className="text-xs text-slate-500">Contenido mineral óseo (sal ósea)</dt>
                  <dd className="text-lg font-semibold text-[#18181B] tabular-nums mt-1">
                    {formatMetric(activeRecord.boneMineralMassKg, ' kg')}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Porcentaje mineral óseo</dt>
                  <dd className="text-lg font-semibold text-[#18181B] tabular-nums mt-1">
                    {formatMetric(activeRecord.boneMineralPercent, '%')}
                  </dd>
                </div>
              </dl>
            </article>
          </div>

          {activeRecord.notes && (
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">Observaciones de la medición</p>
              <p className="text-sm text-slate-700 mt-1">{activeRecord.notes}</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
