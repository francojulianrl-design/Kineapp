import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, ArrowUpRight, ClipboardList, Droplets, Users } from 'lucide-react';
import { useClinicalStore } from '../../context/ClinicalStoreContext';
import { BrandLogo } from '../BrandLogo';
import {
  calculateAdherencePercent,
  calculateWaterGoalMl,
  describeEvaSeverity,
  describeHydrationStatus,
  describeRpeLevel,
  describeWellnessStatus,
  formatIsoDate,
  formatLitersEs,
  formatShortDateEs,
  getCheckInForDate,
  getClinicalAlerts,
  getLatestDailyCheckIn,
} from '../../utils/clinicalMath';

interface ClinicalOverviewProps {
  onOpenPatient: (patientId: string) => void;
  onCreatePatient: () => void;
}

export function ClinicalOverview({ onOpenPatient, onCreatePatient }: ClinicalOverviewProps) {
  const {
    patients,
    allExercisesByPatient,
    allWorkoutLogsByPatient,
    allEvolutionsByPatient,
    allEvaluationsByPatient,
    allDailyCheckInsByPatient,
  } = useClinicalStore();

  const todayIso = useMemo(() => formatIsoDate(new Date()), []);

  const stats = useMemo(() => {
    const activePatients = patients.filter((p) => p.status !== 'Alta');
    const adherenceValues = activePatients.map((p) =>
      calculateAdherencePercent(
        allExercisesByPatient[p.id] ?? [],
        allWorkoutLogsByPatient[p.id] ?? [],
        todayIso,
        7,
      ),
    );
    const avgAdherence =
      adherenceValues.length > 0
        ? Math.round(adherenceValues.reduce((a, b) => a + b, 0) / adherenceValues.length)
        : 0;

    const totalEvals = Object.values(allEvaluationsByPatient).reduce((acc, list) => acc + list.length, 0);
    const allLogs = Object.values(allWorkoutLogsByPatient).flat();
    const recentLogs = [...allLogs]
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 6);

    const chartData = patients.slice(0, 8).map((p) => ({
      name: p.fullName.split(' ')[0],
      adherencia: calculateAdherencePercent(
        allExercisesByPatient[p.id] ?? [],
        allWorkoutLogsByPatient[p.id] ?? [],
        todayIso,
        7,
      ),
    }));

    const baseAlerts = getClinicalAlerts(
      patients,
      allExercisesByPatient,
      allWorkoutLogsByPatient,
      allEvolutionsByPatient,
      todayIso,
    );

    const readinessRows = activePatients.map((p) => {
      const checkIns = allDailyCheckInsByPatient[p.id] ?? [];
      const todayChk = getCheckInForDate(checkIns, todayIso);
      const latestChk = getLatestDailyCheckIn(checkIns);
      const waterGoalMl = todayChk?.waterGoalMl ?? calculateWaterGoalMl(p.weightKg);
      const waterMl = todayChk?.waterMl ?? 0;
      return {
        patient: p,
        latestChk,
        todayChk,
        waterMl,
        waterGoalMl,
        hydration: describeHydrationStatus(waterMl, waterGoalMl),
        wellnessStatus:
          typeof latestChk?.wellnessTotal === 'number'
            ? describeWellnessStatus(latestChk.wellnessTotal)
            : null,
        rpeMeta:
          typeof latestChk?.rpe === 'number' ? describeRpeLevel(latestChk.rpe) : null,
      };
    });

    const wellnessAlerts = readinessRows
      .filter(
        (r) =>
          typeof r.latestChk?.wellnessTotal === 'number' && r.latestChk.wellnessTotal <= 14,
      )
      .map((r) => ({
        patientId: r.patient.id,
        patientName: r.patient.fullName,
        severity: 'media' as const,
        label: `Wellness bajo (${r.latestChk?.wellnessTotal}/25 · Fatiga)`,
        detail: `Reportado el ${formatShortDateEs(r.latestChk?.date ?? todayIso)} · Sugiere regular carga`,
      }));

    const alerts = [...baseAlerts, ...wellnessAlerts].sort((a, b) =>
      a.severity === 'alta' && b.severity !== 'alta' ? -1 : 1,
    );

    return {
      activeCount: activePatients.length,
      totalPatients: patients.length,
      avgAdherence,
      totalEvals,
      totalLogsCount: allLogs.length,
      recentLogs,
      chartData,
      alerts,
      readinessRows,
    };
  }, [
    patients,
    allExercisesByPatient,
    allWorkoutLogsByPatient,
    allEvolutionsByPatient,
    allEvaluationsByPatient,
    allDailyCheckInsByPatient,
    todayIso,
  ]);

  if (patients.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center max-w-2xl mx-auto mt-8">
        <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto mb-4">
          <Users className="w-6 h-6" />
        </div>
        <h2 className="font-display text-xl font-bold text-[#18181B] mb-2">
          Tu base de datos clínica está lista
        </h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto mb-6">
          Registra a tu primer paciente para prescribir ejercicios, llevar sus evaluaciones y conectar su app diaria.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onCreatePatient}
            className="px-4 py-2.5 rounded-lg bg-[#0F766E] text-white text-sm font-medium hover:bg-[#115E59] transition-colors cursor-pointer"
          >
            Registrar primer paciente
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* KPI Strip (Single elevation, crisp tabular numerals) */}
      <section aria-label="Indicadores clínicos" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Pacientes activos</p>
          <p className="font-mono tabular-nums text-3xl font-semibold text-[#18181B] mt-2">
            {stats.activeCount}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            {stats.totalPatients} registrados en base clínica
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Adherencia semanal promedio</p>
          <p className="font-mono tabular-nums text-3xl font-semibold text-[#0F766E] mt-2">
            {stats.avgAdherence}%
          </p>
          <p className="text-xs text-slate-500 mt-2">
            Rutinas en casa y gimnasio (últimos 7 días)
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Entrenamientos reportados</p>
          <p className="font-mono tabular-nums text-3xl font-semibold text-[#18181B] mt-2">
            {stats.totalLogsCount}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            Sincronizados desde la app paciente
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Evaluaciones kinésicas</p>
          <p className="font-mono tabular-nums text-3xl font-semibold text-[#18181B] mt-2">
            {stats.totalEvals}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            Con métricas EVA, ROM y test funcional
          </p>
        </div>
      </section>

      {/* Main 2-Column Clinical View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Adherence Chart */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-display text-base font-semibold text-[#18181B]">
                Adherencia semanal por paciente
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Cumplimiento de ejercicios prescritos en los últimos 7 días (%)
              </p>
            </div>
            <ClipboardList className="w-4 h-4 text-slate-400" />
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#475569', fontSize: 12 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  unit="%"
                />
                <Tooltip
                  cursor={{ fill: 'rgba(15, 118, 110, 0.06)' }}
                  formatter={(value) => [`${value ?? 0}%`, 'Adherencia']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="adherencia"
                  fill="#0F766E"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={44}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Clinical Alerts */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-[#18181B]">
                Alertas de seguimiento
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Dolor elevado (EVA ≥ 7) o adherencia menor al 50%
              </p>
            </div>
            <AlertCircle className="w-4 h-4 text-slate-400" />
          </div>

          {stats.alerts.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <BrandLogo variant="light" size="md" showWordmark={false} className="mb-2" />
              <p className="text-sm font-medium text-[#18181B]">Sin alertas críticas</p>
              <p className="text-xs text-slate-500 mt-1">
                Todos los pacientes activos mantienen dolor controlado y buena adherencia.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {stats.alerts.map((alert, idx) => (
                <li key={`${alert.patientId}-${idx}`} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#18181B] truncate">
                        {alert.patientName}
                      </p>
                      <p
                        className={`text-xs font-medium mt-0.5 ${
                          alert.severity === 'alta' ? 'text-[#B91C1C]' : 'text-[#B45309]'
                        }`}
                      >
                        {alert.label}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">{alert.detail}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenPatient(alert.patientId)}
                      aria-label={`Abrir ficha de ${alert.patientName}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors shrink-0 whitespace-nowrap"
                    >
                      Revisar
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Daily Readiness Overview: Test Wellness, RPE & Hydration per Active Patient */}
      {stats.readinessRows.length > 0 && (
        <section
          data-testid="overview-readiness-table"
          className="bg-white border border-slate-200 rounded-xl p-6"
        >
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-[#18181B]">
                Bienestar, Esfuerzo (RPE) e Hidratación de pacientes activos
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Último Test Wellness (/25), percepción de esfuerzo (/10) e hidratación acumulada hoy
              </p>
            </div>
            <Droplets className="w-4 h-4 text-sky-600" />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-4">Paciente</th>
                  <th className="py-2.5 pr-4">Test Wellness</th>
                  <th className="py-2.5 pr-4">Esfuerzo RPE</th>
                  <th className="py-2.5 pr-4">Hidratación hoy</th>
                  <th className="py-2.5 text-right">Ficha</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {stats.readinessRows.map((row) => (
                  <tr key={row.patient.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 pr-4 font-medium text-[#18181B] whitespace-nowrap">
                      {row.patient.fullName}
                      <span className="block text-[11px] font-normal text-slate-500">
                        {row.patient.phase}
                      </span>
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      {typeof row.latestChk?.wellnessTotal === 'number' && row.wellnessStatus ? (
                        <span
                          className={`font-mono tabular-nums text-xs font-semibold ${
                            row.wellnessStatus.tone === 'emerald'
                              ? 'text-[#15803D]'
                              : row.wellnessStatus.tone === 'amber'
                                ? 'text-[#B45309]'
                                : 'text-[#B91C1C]'
                          }`}
                        >
                          {row.latestChk.wellnessTotal}/25 · {row.wellnessStatus.label}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Sin registro</span>
                      )}
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      {typeof row.latestChk?.rpe === 'number' && row.rpeMeta ? (
                        <span className="font-mono tabular-nums text-xs font-medium text-slate-700">
                          {row.latestChk.rpe}/10 · {row.rpeMeta.label}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Sin registro</span>
                      )}
                    </td>
                    <td className="py-3 pr-4 min-w-[170px]">
                      <div className="flex items-center gap-2">
                        <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden shrink-0">
                          <div
                            className={`h-full rounded-full ${
                              row.hydration.tone === 'emerald'
                                ? 'bg-emerald-500'
                                : row.hydration.tone === 'sky'
                                  ? 'bg-sky-500'
                                  : 'bg-amber-400'
                            }`}
                            style={{ width: `${row.hydration.percent}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                          {formatLitersEs(row.waterMl)} / {formatLitersEs(row.waterGoalMl)}
                        </span>
                        <span
                          className={`text-[11px] font-semibold whitespace-nowrap ${
                            row.hydration.tone === 'emerald'
                              ? 'text-[#15803D]'
                              : row.hydration.tone === 'sky'
                                ? 'text-sky-700'
                                : 'text-[#B45309]'
                          }`}
                        >
                          · {row.hydration.label}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenPatient(row.patient.id)}
                        className="text-xs font-medium text-[#0F766E] hover:underline cursor-pointer"
                      >
                        Ver ficha
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Live Patient Activity Feed */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="font-display text-base font-semibold text-[#18181B]">
              Últimos entrenamientos reportados por pacientes
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Feedback en tiempo real de dolor EVA y esfuerzo percibido (RPE) desde casa o gimnasio
            </p>
          </div>
        </div>

        {stats.recentLogs.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            Aún no hay entrenamientos completados. Cuando un paciente registre un ejercicio en su app aparecerá aquí.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-4">Fecha</th>
                  <th className="py-2.5 pr-4">Paciente</th>
                  <th className="py-2.5 pr-4">Ejercicio</th>
                  <th className="py-2.5 pr-4">Lugar</th>
                  <th className="py-2.5 pr-4 text-right">Dolor EVA</th>
                  <th className="py-2.5 pr-4 text-right">RPE</th>
                  <th className="py-2.5 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {stats.recentLogs.map((log) => {
                  const patient = patients.find((p) => p.id === log.patientId);
                  const sev = describeEvaSeverity(log.painEva);
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 pr-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {formatShortDateEs(log.date)}
                      </td>
                      <td className="py-3 pr-4 font-medium text-[#18181B] whitespace-nowrap">
                        {patient?.fullName ?? 'Paciente'}
                      </td>
                      <td className="py-3 pr-4 text-slate-700 max-w-xs truncate">
                        {log.exerciseTitle}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600 whitespace-nowrap">
                        {log.location}
                      </td>
                      <td className={`py-3 pr-4 text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap ${sev.colorClass}`}>
                        {log.painEva}/10 · {sev.label}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {log.rpe}/10
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        {patient && (
                          <button
                            type="button"
                            onClick={() => onOpenPatient(patient.id)}
                            className="text-xs font-medium text-[#0F766E] hover:underline"
                          >
                            Ver ficha
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
