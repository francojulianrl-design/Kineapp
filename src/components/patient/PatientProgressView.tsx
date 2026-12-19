import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, Flame, TrendingDown, TrendingUp } from 'lucide-react';
import { useClinicalStore } from '../../context/ClinicalStoreContext';
import type { Patient } from '../../types/clinical';
import {
  calculateAdherencePercent,
  calculateEvaluationDelta,
  calculatePainTrend,
  calculateStreakDays,
  calculateWeeklyActivity,
  formatIsoDate,
} from '../../utils/clinicalMath';

interface PatientProgressViewProps {
  patient: Patient;
}

export function PatientProgressView({ patient }: PatientProgressViewProps) {
  const { getExercises, getEvolutions, getEvaluations, getWorkoutLogs } = useClinicalStore();
  const todayIso = useMemo(() => formatIsoDate(new Date()), []);

  const exercises = getExercises(patient.id);
  const evolutions = getEvolutions(patient.id);
  const evaluations = getEvaluations(patient.id);
  const logs = getWorkoutLogs(patient.id);

  const painTrend = useMemo(
    () => calculatePainTrend(evaluations, evolutions, logs),
    [evaluations, evolutions, logs],
  );
  const weekly = useMemo(() => calculateWeeklyActivity(logs, todayIso), [logs, todayIso]);
  const streak = useMemo(() => calculateStreakDays(logs, todayIso), [logs, todayIso]);
  const adherence = useMemo(
    () => calculateAdherencePercent(exercises, logs, todayIso, 7),
    [exercises, logs, todayIso],
  );
  const evalDelta = useMemo(() => calculateEvaluationDelta(evaluations), [evaluations]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#18181B]">Tu progreso real</h1>
        <p className="text-sm text-slate-600 mt-1">
          Gráficos actualizados automáticamente con tus entrenamientos diarios y las evaluaciones de {patient.kinesiologistName}.
        </p>
      </div>

      {/* Achievement & Real Progress Summary */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-medium text-slate-500">Racha constante</span>
            <Flame className="w-4 h-4 text-[#0F766E]" />
          </div>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#18181B]">{streak} días</p>
          <p className="text-xs text-slate-500 mt-1">Adherencia semanal: {adherence}%</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-medium text-slate-500">Ejercicios completados</span>
            <Award className="w-4 h-4 text-[#0F766E]" />
          </div>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#18181B]">{logs.length}</p>
          <p className="text-xs text-slate-500 mt-1">Entre casa y gimnasio</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-medium text-slate-500">Cambio en dolor EVA</span>
            <TrendingDown className="w-4 h-4 text-[#15803D]" />
          </div>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#15803D]">
            {evalDelta.hasComparison
              ? `${evalDelta.painMovementDelta > 0 ? '+' : ''}${evalDelta.painMovementDelta} pts`
              : evalDelta.latest
              ? `${evalDelta.latest.painMovementEva}/10`
              : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {evalDelta.hasComparison ? 'Comparado con tu inicio' : 'Evaluación actual'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-medium text-slate-500">Capacidad funcional</span>
            <TrendingUp className="w-4 h-4 text-[#0F766E]" />
          </div>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#0F766E]">
            {evalDelta.latest ? `${evalDelta.latest.functionalScore}%` : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {evalDelta.hasComparison
              ? `${evalDelta.functionalDelta >= 0 ? '+' : ''}${evalDelta.functionalDelta}% de ganancia`
              : evalDelta.latest?.functionalTestName ?? 'Pendiente de evaluación'}
          </p>
        </div>
      </section>

      {/* Two Interactive Recharts Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="font-display text-base font-semibold text-[#18181B]">
            Evolución de tu dolor (EVA 0–10)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Mientras más baja la curva, mejor tolerancia a la carga y al movimiento.
          </p>

          {painTrend.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">
              Registra tu primer ejercicio en "Hoy" para comenzar a graficar tu evolución.
            </p>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={painTrend} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="painGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0F766E" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#0F766E" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 12 }} tickLine={false} />
                  <YAxis domain={[0, 10]} tick={{ fill: '#64748B', fontSize: 12 }} tickLine={false} axisLine={false} />
                  <Tooltip
                    formatter={(val) => [`${val ?? 0}/10`, 'Dolor EVA']}
                    contentStyle={{ borderRadius: '12px', borderColor: '#E2E8F0', fontSize: '12px' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="painEva"
                    stroke="#0F766E"
                    strokeWidth={2.5}
                    fill="url(#painGrad)"
                    dot={{ r: 3.5, fill: '#0F766E' }}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="font-display text-base font-semibold text-[#18181B]">
            Constancia de la semana (Lun–Dom)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Cantidad de ejercicios registrados por día de lunes a domingo.
          </p>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekly} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="dayShort" tick={{ fill: '#64748B', fontSize: 12 }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#64748B', fontSize: 12 }} tickLine={false} axisLine={false} />
                <Tooltip
                  cursor={{ fill: 'rgba(24, 24, 27, 0.05)' }}
                  formatter={(val) => [`${val ?? 0} ejercicios`, 'Completados']}
                  contentStyle={{ borderRadius: '12px', borderColor: '#E2E8F0', fontSize: '12px' }}
                />
                <Bar
                  dataKey="completedCount"
                  fill="#18181B"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={36}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Evaluation Comparison Card */}
      {evalDelta.latest && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="font-display text-base font-semibold text-[#18181B] mb-1">
            Resumen de tus evaluaciones kinésicas
          </h2>
          <p className="text-xs text-slate-500 mb-5">
            {evalDelta.latest.romJointLabel} · {evalDelta.latest.functionalTestName}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div>
              <p className="text-xs text-slate-500">Rango articular (ROM)</p>
              <p className="font-mono tabular-nums text-xl font-bold text-[#18181B] mt-1">
                {evalDelta.latest.romDegrees}°
              </p>
              {evalDelta.hasComparison && evalDelta.initial && (
                <p className="text-xs text-[#0F766E] font-mono mt-0.5">
                  Inicio: {evalDelta.initial.romDegrees}° ({evalDelta.romDelta >= 0 ? '+' : ''}
                  {evalDelta.romDelta}°)
                </p>
              )}
            </div>
            <div>
              <p className="text-xs text-slate-500">Fuerza muscular (Daniels)</p>
              <p className="font-mono tabular-nums text-xl font-bold text-[#18181B] mt-1">
                {evalDelta.latest.strengthDaniels}/5
              </p>
              {evalDelta.hasComparison && evalDelta.initial && (
                <p className="text-xs text-[#0F766E] font-mono mt-0.5">
                  Inicio: {evalDelta.initial.strengthDaniels}/5
                </p>
              )}
            </div>
            <div>
              <p className="text-xs text-slate-500">Última nota de evaluación</p>
              <p className="text-sm text-slate-700 mt-1 leading-relaxed">
                {evalDelta.latest.clinicalSummary}
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
