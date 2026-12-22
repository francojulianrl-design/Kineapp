import { useMemo } from 'react';
import {
  Activity,
  Flame,
  Gauge,
  Scale,
  Sparkles,
  Timer,
  Zap,
} from 'lucide-react';
import type { JumpAssessmentRecord } from '../../types/clinical';
import {
  buildJumpBiomechanicsProfile,
  type JumpSeriesBiomechanics,
} from '../../utils/clinicalMath';

function fmt(val: number | null | undefined, decimals = 1): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  return val.toFixed(decimals).replace('.', ',');
}

function toneBadge(tone: 'emerald' | 'sky' | 'amber' | 'rose'): string {
  if (tone === 'emerald') return 'bg-emerald-50 border-emerald-200 text-[#15803D]';
  if (tone === 'sky') return 'bg-sky-50 border-sky-200 text-sky-800';
  if (tone === 'amber') return 'bg-amber-50 border-amber-200 text-[#92400E]';
  return 'bg-rose-50 border-rose-200 text-[#B91C1C]';
}

interface JumpSeriesBiomechanicsGridProps {
  biomechanics: JumpSeriesBiomechanics;
  sideLabel?: string;
  compact?: boolean;
}

/**
 * Per-series biomechanical breakdown used inside JumpDetailModal for any specific jump
 * (Bipodal or Left/Right Unipodal).
 */
export function JumpSeriesBiomechanicsGrid({
  biomechanics,
  sideLabel,
  compact = false,
}: JumpSeriesBiomechanicsGridProps) {
  const hasMass = biomechanics.massKg !== null;
  const hasReactive = biomechanics.contactTimeMs !== null && biomechanics.rsiHeightContact !== null;

  return (
    <div
      data-testid="jump-series-biomechanics"
      className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-700">
          <Activity className="w-3.5 h-3.5 text-[#0F766E]" />
          <span>
            Biomecánica del salto{sideLabel ? ` · ${sideLabel}` : ''}
          </span>
        </div>
        {hasMass ? (
          <span className="text-[11px] font-mono tabular-nums text-slate-500">
            Masa ref.: <strong className="text-slate-700">{fmt(biomechanics.massKg, 1)} kg</strong>
          </span>
        ) : (
          <span className="text-[11px] text-amber-700">
            Sin peso registrado (solo v₀)
          </span>
        )}
      </div>

      {/* Direct + Force/Power grid */}
      <div className={`grid ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'} gap-2`}>
        <div className="rounded-lg bg-teal-50/70 border border-teal-200/80 px-2.5 py-2">
          <p className="text-[10.5px] font-medium text-[#0F766E]">Vel. despegue (v₀)</p>
          <p className="font-mono tabular-nums text-sm font-bold text-[#18181B] mt-0.5">
            {fmt(biomechanics.takeoffVelocityMs, 2)} <span className="text-[11px] font-normal text-slate-500">m/s</span>
          </p>
          <p className="text-[10px] text-slate-500 mt-0.5">
            {biomechanics.velocitySource === 'flight' ? 'g · tᵥ / 2' : '√(2 · g · h)'}
          </p>
        </div>

        <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-2">
          <p className="text-[10.5px] font-medium text-slate-600">Potencia pico (Sayers)</p>
          <p className="font-mono tabular-nums text-sm font-bold text-[#18181B] mt-0.5">
            {biomechanics.peakPowerSayersW !== null ? (
              <>
                {biomechanics.peakPowerSayersW} <span className="text-[11px] font-normal text-slate-500">W</span>
              </>
            ) : (
              '—'
            )}
          </p>
          <p className="text-[10px] font-mono tabular-nums text-slate-500 mt-0.5">
            {biomechanics.meanPowerLewisW !== null
              ? `Media: ${biomechanics.meanPowerLewisW} W`
              : 'Requiere peso (kg)'}
          </p>
        </div>

        <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-2">
          <p className="text-[10.5px] font-medium text-slate-600">Potencia relativa</p>
          <p className="font-mono tabular-nums text-sm font-bold text-[#0F766E] mt-0.5">
            {biomechanics.relativePeakPowerWKg !== null ? (
              <>
                {fmt(biomechanics.relativePeakPowerWKg, 1)}{' '}
                <span className="text-[11px] font-normal text-slate-500">W/kg</span>
              </>
            ) : (
              '—'
            )}
          </p>
          <p className="text-[10px] font-mono tabular-nums text-slate-500 mt-0.5">
            {biomechanics.relativeMeanPowerWKg !== null
              ? `Media: ${fmt(biomechanics.relativeMeanPowerWKg, 1)} W/kg`
              : 'W / masa corporal'}
          </p>
        </div>

        <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-2">
          <p className="text-[10.5px] font-medium text-slate-600">Impulso mecánico (I)</p>
          <p className="font-mono tabular-nums text-sm font-bold text-[#18181B] mt-0.5">
            {biomechanics.mechanicalImpulseNs !== null ? (
              <>
                {fmt(biomechanics.mechanicalImpulseNs, 1)}{' '}
                <span className="text-[11px] font-normal text-slate-500">N·s</span>
              </>
            ) : (
              '—'
            )}
          </p>
          <p className="text-[10px] text-slate-500 mt-0.5">m · v₀</p>
        </div>

        <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-2">
          <p className="text-[10.5px] font-medium text-slate-600">Energía / Trabajo (Eₚ)</p>
          <p className="font-mono tabular-nums text-sm font-bold text-[#18181B] mt-0.5">
            {biomechanics.potentialEnergyJ !== null ? (
              <>
                {fmt(biomechanics.potentialEnergyJ, 1)}{' '}
                <span className="text-[11px] font-normal text-slate-500">J</span>
              </>
            ) : (
              '—'
            )}
          </p>
          <p className="text-[10px] text-slate-500 mt-0.5">m · g · h</p>
        </div>
      </div>

      {/* Reactive metrics when tc is recorded */}
      {hasReactive && (
        <div className="pt-2.5 border-t border-slate-100 space-y-2">
          <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#92400E] flex items-center gap-1">
            <Timer className="w-3 h-3" />
            Variables reactivas (t꜀ = {biomechanics.contactTimeMs} ms)
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-lg bg-amber-50/70 border border-amber-200/80 px-2.5 py-2">
              <p className="text-[10px] font-medium text-[#92400E]">RSI (h / t꜀)</p>
              <p className="font-mono tabular-nums text-sm font-bold text-[#18181B] mt-0.5">
                {fmt(biomechanics.rsiHeightContact, 2)} <span className="text-[10px] font-normal text-slate-500">m/s</span>
              </p>
            </div>
            <div className="rounded-lg bg-amber-50/70 border border-amber-200/80 px-2.5 py-2">
              <p className="text-[10px] font-medium text-[#92400E]">RSI (tᵥ / t꜀)</p>
              <p className="font-mono tabular-nums text-sm font-bold text-[#18181B] mt-0.5">
                {fmt(biomechanics.rsiFlightContact, 2)}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-2">
              <p className="text-[10px] font-medium text-slate-600">Fuerza media rel.</p>
              <p className="font-mono tabular-nums text-sm font-bold text-[#18181B] mt-0.5">
                {fmt(biomechanics.meanReactiveForceRelNKg, 1)}{' '}
                <span className="text-[10px] font-normal text-slate-500">N/kg</span>
              </p>
              <p className="text-[10px] font-mono tabular-nums text-slate-500">
                {fmt(biomechanics.meanReactiveForceRelBw, 2)} BW
                {biomechanics.meanReactiveForceN !== null ? ` · ${biomechanics.meanReactiveForceN} N` : ''}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-2">
              <p className="text-[10px] font-medium text-slate-600">Rigidez vertical (Dalleau)</p>
              <p className="font-mono tabular-nums text-sm font-bold text-[#0F766E] mt-0.5">
                {biomechanics.legStiffnessKnM !== null ? (
                  <>
                    {fmt(biomechanics.legStiffnessKnM, 2)}{' '}
                    <span className="text-[10px] font-normal text-slate-500">kN/m</span>
                  </>
                ) : biomechanics.legStiffnessRelNMKg !== null ? (
                  <>
                    {biomechanics.legStiffnessRelNMKg}{' '}
                    <span className="text-[10px] font-normal text-slate-500">N/m/kg</span>
                  </>
                ) : (
                  '—'
                )}
              </p>
              {biomechanics.legStiffnessKnM !== null && biomechanics.legStiffnessRelNMKg !== null && (
                <p className="text-[10px] font-mono tabular-nums text-slate-500">
                  {biomechanics.legStiffnessRelNMKg} N/m/kg
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface JumpBiomechanicsPanelProps {
  record: JumpAssessmentRecord;
  weightKg?: number | null;
  compact?: boolean;
  audience?: 'kinesiologist' | 'patient';
}

/**
 * Full 4-section biomechanical performance summary for a jump assessment control:
 * 1. Direct variables (v0, h, tv)
 * 2. Force & Power variables (Sayers Peak Power, Lewis Mean Power, Relative Power, Impulse, Potential Energy)
 * 3. Neuromuscular indices (IE Elasticity, IUB Arm Utilization, DBL Bilateral Deficit)
 * 4. Reactive variables (RSI h/tc & tv/tc, Relative Mean Force, Dalleau Vertical Leg Stiffness)
 */
export function JumpBiomechanicsPanel({
  record,
  weightKg,
  compact = false,
  audience = 'kinesiologist',
}: JumpBiomechanicsPanelProps) {
  const profile = useMemo(
    () => buildJumpBiomechanicsProfile(record, weightKg),
    [record, weightKg],
  );

  if (!profile.directAndPower) {
    return null;
  }

  const dp = profile.directAndPower;
  const hasAnyIndex = Boolean(
    profile.elasticityIndex || profile.armUtilizationIndex || profile.bilateralDeficit,
  );

  return (
    <div
      data-testid="jump-biomechanics-panel"
      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="font-display text-sm font-semibold text-[#18181B] flex items-center gap-1.5">
            <Gauge className="w-4 h-4 text-[#0F766E]" />
            Perfil biomecánico y potencia neuromuscular
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Referencia:{' '}
            <span className="font-semibold text-slate-700">
              {profile.referenceProtocolTitle}
              {profile.referenceSideLabel ? ` (${profile.referenceSideLabel})` : ''}
            </span>
            {profile.massKg !== null
              ? ` · Masa corporal: ${fmt(profile.massKg, 1)} kg`
              : ' · Agrega el peso del paciente en la ficha para activar potencia, impulso y rigidez absoluta'}
          </p>
        </div>
        {profile.massKg !== null && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-mono tabular-nums font-semibold text-slate-700">
            <Scale className="w-3 h-3 text-[#0F766E]" />
            m = {fmt(profile.massKg, 1)} kg
          </span>
        )}
      </div>

      {/* 1 & 2. Direct + Force & Power Metrics */}
      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-[#0F766E]" />
          1. Variables directas y 2. Fuerza / potencia mecánica
        </p>

        <div
          className={`grid ${
            compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
          } gap-2.5`}
        >
          {/* v0 */}
          <div className="rounded-xl bg-teal-50/75 border border-teal-200/90 p-3">
            <p className="text-[11px] font-medium text-[#0F766E]">Vel. de despegue (v₀)</p>
            <p className="font-mono tabular-nums text-lg font-bold text-[#18181B] mt-1">
              {fmt(dp.takeoffVelocityMs, 2)}{' '}
              <span className="text-xs font-normal text-slate-500">m/s</span>
            </p>
            <p className="text-[10.5px] font-mono tabular-nums text-slate-500 mt-1">
              h = {fmt(dp.heightCm, 1)} cm · tᵥ = {dp.flightMs} ms
            </p>
          </div>

          {/* Potencia Pico (Sayers) + Media (Lewis) */}
          <div className="rounded-xl bg-white border border-slate-200 p-3">
            <p className="text-[11px] font-medium text-slate-600">Potencia pico (Sayers)</p>
            <p className="font-mono tabular-nums text-lg font-bold text-[#18181B] mt-1">
              {dp.peakPowerSayersW !== null ? (
                <>
                  {dp.peakPowerSayersW}{' '}
                  <span className="text-xs font-normal text-slate-500">W</span>
                </>
              ) : (
                '—'
              )}
            </p>
            <p className="text-[10.5px] font-mono tabular-nums text-slate-500 mt-1">
              {dp.meanPowerLewisW !== null
                ? `Media (Lewis): ${dp.meanPowerLewisW} W`
                : 'Requiere masa (kg)'}
            </p>
          </div>

          {/* Potencia Relativa */}
          <div className="rounded-xl bg-white border border-slate-200 p-3">
            <p className="text-[11px] font-medium text-slate-600">Potencia relativa</p>
            <p className="font-mono tabular-nums text-lg font-bold text-[#0F766E] mt-1">
              {dp.relativePeakPowerWKg !== null ? (
                <>
                  {fmt(dp.relativePeakPowerWKg, 1)}{' '}
                  <span className="text-xs font-normal text-slate-500">W/kg</span>
                </>
              ) : (
                '—'
              )}
            </p>
            <p className="text-[10.5px] font-mono tabular-nums text-slate-500 mt-1">
              {dp.relativeMeanPowerWKg !== null
                ? `Media: ${fmt(dp.relativeMeanPowerWKg, 1)} W/kg`
                : 'Potencia / peso'}
            </p>
          </div>

          {/* Impulso Mecánico */}
          <div className="rounded-xl bg-white border border-slate-200 p-3">
            <p className="text-[11px] font-medium text-slate-600">Impulso mecánico (I)</p>
            <p className="font-mono tabular-nums text-lg font-bold text-[#18181B] mt-1">
              {dp.mechanicalImpulseNs !== null ? (
                <>
                  {fmt(dp.mechanicalImpulseNs, 1)}{' '}
                  <span className="text-xs font-normal text-slate-500">N·s</span>
                </>
              ) : (
                '—'
              )}
            </p>
            <p className="text-[10.5px] text-slate-500 mt-1">I = m · v₀</p>
          </div>

          {/* Trabajo Mecánico / Energía Potencial */}
          <div className="rounded-xl bg-white border border-slate-200 p-3">
            <p className="text-[11px] font-medium text-slate-600">Trabajo / Energía (Eₚ)</p>
            <p className="font-mono tabular-nums text-lg font-bold text-[#18181B] mt-1">
              {dp.potentialEnergyJ !== null ? (
                <>
                  {fmt(dp.potentialEnergyJ, 1)}{' '}
                  <span className="text-xs font-normal text-slate-500">J</span>
                </>
              ) : (
                '—'
              )}
            </p>
            <p className="text-[10.5px] text-slate-500 mt-1">Eₚ = m · g · h</p>
          </div>
        </div>
      </div>

      {/* 3. Neuromuscular Comparative Indices */}
      {(!compact || hasAnyIndex) && (
        <div className="space-y-2 pt-2 border-t border-slate-200/80">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-sky-600" />
            3. Índices de rendimiento neuromuscular
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {/* IE: Elasticity Index */}
            <div className="rounded-xl bg-white border border-slate-200 p-3 flex flex-col justify-between gap-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-slate-700">
                    Índice de Elasticidad (IE)
                  </p>
                  <span className="text-[10px] font-mono text-slate-400">CMJ vs SJ</span>
                </div>
                {profile.elasticityIndex ? (
                  <>
                    <p className="font-mono tabular-nums text-lg font-bold text-[#18181B] mt-1">
                      {profile.elasticityIndex.percent >= 0 ? '+' : ''}
                      {fmt(profile.elasticityIndex.percent, 1)}%
                    </p>
                    <p className="text-[10.5px] font-mono tabular-nums text-slate-500 mt-0.5">
                      CMJ {fmt(profile.elasticityIndex.cmjCm, 1)} cm vs SJ{' '}
                      {fmt(profile.elasticityIndex.sjCm, 1)} cm
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-slate-400 mt-2">
                    {audience === 'kinesiologist'
                      ? 'Registra Squat Jump (SJ) + CMJ para calcular CEA.'
                      : 'Disponible cuando tu kinesiólogo evalúe SJ + CMJ.'}
                  </p>
                )}
              </div>
              {profile.elasticityIndex && (
                <span
                  className={`inline-block self-start px-2 py-0.5 rounded-md border text-[10.5px] font-semibold ${toneBadge(profile.elasticityIndex.tone)}`}
                >
                  {profile.elasticityIndex.label}
                </span>
              )}
            </div>

            {/* IUB: Arm Utilization Index */}
            <div className="rounded-xl bg-white border border-slate-200 p-3 flex flex-col justify-between gap-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-slate-700">
                    Utilización de Brazos (IUB)
                  </p>
                  <span className="text-[10px] font-mono text-slate-400">ABK vs CMJ</span>
                </div>
                {profile.armUtilizationIndex && profile.armUtilizationDetail ? (
                  <>
                    <p className="font-mono tabular-nums text-lg font-bold text-[#18181B] mt-1">
                      {profile.armUtilizationIndex.percent >= 0 ? '+' : ''}
                      {fmt(profile.armUtilizationIndex.percent, 1)}%
                    </p>
                    <p className="text-[10.5px] font-mono tabular-nums text-slate-500 mt-0.5">
                      ABK {fmt(profile.armUtilizationDetail.abkCm, 1)} cm vs CMJ{' '}
                      {fmt(profile.armUtilizationDetail.cmjCm, 1)} cm
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-slate-400 mt-2">
                    {audience === 'kinesiologist'
                      ? 'Registra Abalakov (ABK) + CMJ para medir coordinación.'
                      : 'Disponible cuando tu kinesiólogo evalúe Abalakov + CMJ.'}
                  </p>
                )}
              </div>
              {profile.armUtilizationIndex && (
                <span
                  className={`inline-block self-start px-2 py-0.5 rounded-md border text-[10.5px] font-semibold ${toneBadge(profile.armUtilizationIndex.tone)}`}
                >
                  {profile.armUtilizationIndex.label}
                </span>
              )}
            </div>

            {/* DBL: Bilateral Deficit */}
            <div className="rounded-xl bg-white border border-slate-200 p-3 flex flex-col justify-between gap-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-slate-700">
                    Déficit Bilateral (DBL)
                  </p>
                  <span className="text-[10px] font-mono text-slate-400">Bi vs I+D</span>
                </div>
                {profile.bilateralDeficit ? (
                  <>
                    <p className="font-mono tabular-nums text-lg font-bold text-[#18181B] mt-1">
                      {profile.bilateralDeficit.percent >= 0 ? '+' : ''}
                      {fmt(profile.bilateralDeficit.percent, 1)}%
                    </p>
                    <p className="text-[10.5px] font-mono tabular-nums text-slate-500 mt-0.5">
                      Bi {fmt(profile.bilateralDeficit.bipodalCm, 1)} cm vs Suma I+D{' '}
                      {fmt(profile.bilateralDeficit.unipodalSumCm, 1)} cm
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-slate-400 mt-2">
                    {audience === 'kinesiologist'
                      ? 'Registra CMJ bipodal + SL-CMJ Izq/Der para calcular DBL.'
                      : 'Disponible al registrar saltos bipodales y unipodales.'}
                  </p>
                )}
              </div>
              {profile.bilateralDeficit && (
                <span
                  className={`inline-block self-start px-2 py-0.5 rounded-md border text-[10.5px] font-semibold ${toneBadge(profile.bilateralDeficit.tone)}`}
                >
                  {profile.bilateralDeficit.label}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. Reactive Variables (when contact time tc is available) */}
      {(!compact || profile.reactive) && (
        <div className="space-y-2 pt-2 border-t border-slate-200/80">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-[#D97706]" />
              4. Variables reactivas y rigidez vertical (t꜀)
            </p>
            {profile.reactive && profile.reactiveProtocolTitle && (
              <span className="text-[11px] font-mono tabular-nums text-[#92400E] bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                {profile.reactiveProtocolTitle} · t꜀ = {profile.reactive.contactTimeMs} ms
              </span>
            )}
          </div>

          {profile.reactive ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl bg-amber-50/70 border border-amber-200/90 p-3">
                <p className="text-[11px] font-medium text-[#92400E]">RSI (h / t꜀)</p>
                <p className="font-mono tabular-nums text-lg font-bold text-[#18181B] mt-1">
                  {fmt(profile.reactive.rsiHeightContact, 2)}{' '}
                  <span className="text-xs font-normal text-slate-500">m/s</span>
                </p>
                <p className="text-[10.5px] text-slate-500 mt-1">Altura (m) / contacto (s)</p>
              </div>

              <div className="rounded-xl bg-amber-50/70 border border-amber-200/90 p-3">
                <p className="text-[11px] font-medium text-[#92400E]">RSI (tᵥ / t꜀)</p>
                <p className="font-mono tabular-nums text-lg font-bold text-[#18181B] mt-1">
                  {fmt(profile.reactive.rsiFlightContact, 2)}
                </p>
                <p className="text-[10.5px] font-mono tabular-nums text-slate-500 mt-1">
                  Vuelo {profile.reactive.flightMs} ms / t꜀ {profile.reactive.contactTimeMs} ms
                </p>
              </div>

              <div className="rounded-xl bg-white border border-slate-200 p-3">
                <p className="text-[11px] font-medium text-slate-600">Fuerza media relativa</p>
                <p className="font-mono tabular-nums text-lg font-bold text-[#18181B] mt-1">
                  {fmt(profile.reactive.meanReactiveForceRelNKg, 1)}{' '}
                  <span className="text-xs font-normal text-slate-500">N/kg</span>
                </p>
                <p className="text-[10.5px] font-mono tabular-nums text-slate-500 mt-1">
                  {fmt(profile.reactive.meanReactiveForceRelBw, 2)} BW
                  {profile.reactive.meanReactiveForceN !== null
                    ? ` · ${profile.reactive.meanReactiveForceN} N`
                    : ''}
                </p>
              </div>

              <div className="rounded-xl bg-white border border-slate-200 p-3">
                <p className="text-[11px] font-medium text-slate-600">Rigidez vertical (Dalleau)</p>
                <p className="font-mono tabular-nums text-lg font-bold text-[#0F766E] mt-1">
                  {profile.reactive.legStiffnessKnM !== null ? (
                    <>
                      {fmt(profile.reactive.legStiffnessKnM, 2)}{' '}
                      <span className="text-xs font-normal text-slate-500">kN/m</span>
                    </>
                  ) : profile.reactive.legStiffnessRelNMKg !== null ? (
                    <>
                      {profile.reactive.legStiffnessRelNMKg}{' '}
                      <span className="text-xs font-normal text-slate-500">N/m/kg</span>
                    </>
                  ) : (
                    '—'
                  )}
                </p>
                <p className="text-[10.5px] font-mono tabular-nums text-slate-500 mt-1">
                  {profile.reactive.legStiffnessKnM !== null &&
                  profile.reactive.legStiffnessRelNMKg !== null
                    ? `Relativa: ${profile.reactive.legStiffnessRelNMKg} N/m/kg`
                    : 'Leg stiffness reactivo'}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500 bg-white border border-dashed border-slate-200 rounded-xl px-3.5 py-2.5">
              {audience === 'kinesiologist'
                ? 'Registra el tiempo de contacto (t꜀ en ms) en un Drop Jump o serie de 3 saltos para calcular automáticamente RSI (h/t꜀ y tᵥ/t꜀), fuerza media relativa y rigidez vertical (Dalleau).'
                : 'Cuando tu kinesiólogo registre saltos con rebote y tiempo de contacto (t꜀), verás aquí tu índice de fuerza reactiva (RSI), fuerza media y rigidez vertical.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
