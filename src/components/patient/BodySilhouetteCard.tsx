import React, { useEffect, useId, useMemo, useState } from 'react';
import { Check, Droplets, Flame, Trash2, X } from 'lucide-react';
import { BrandLogo } from '../BrandLogo';
import type {
  AffectedStructureType,
  AnatomicalAspect,
  DailyCheckIn,
  PatientSex,
  PatientStatus,
  RehabPhase,
  SelectableZoneId,
  TreatmentZoneDetail,
} from '../../types/clinical';
import {
  AFFECTED_STRUCTURE_TYPES,
  DEFAULT_WATER_GOAL_ML,
  MAX_ZONE_STRUCTURES_LENGTH,
  describeHydrationStatus,
  describePatientRehabStage,
  describeRpeLevel,
  describeWellnessStatus,
  evaluateBodyFatPercent,
  evaluateProteinPercent,
  evaluateWeightStatus,
  formatLitersEs,
  getDefaultAspectForZone,
  getSelectableZoneLabel,
  getZoneDetailKey,
  removeTreatmentZoneDetail,
  upsertTreatmentZoneDetail,
  type ClinicalTrafficTone,
  type SessionInternalLoadSummary,
  type WeeklyInternalLoadSummary,
} from '../../utils/clinicalMath';

export type SilhouetteView = 'anterior' | 'posterior';

interface SilhouetteViewOption {
  id: SilhouetteView;
  shortLabel: string;
  fullLabel: string;
  aspect: AnatomicalAspect;
}

const SILHOUETTE_VIEWS: readonly SilhouetteViewOption[] = [
  { id: 'anterior', shortLabel: 'Anterior', fullLabel: 'Vista anterior', aspect: 'Anterior' },
  { id: 'posterior', shortLabel: 'Posterior', fullLabel: 'Vista posterior', aspect: 'Posterior' },
];

function getViewLabel(view: SilhouetteView): string {
  return view === 'posterior' ? 'Posterior' : 'Anterior';
}

function getAspectForView(view: SilhouetteView): AnatomicalAspect {
  return view === 'posterior' ? 'Posterior' : 'Anterior';
}

function getViewForZoneDetail(detail: TreatmentZoneDetail): SilhouetteView {
  return detail.aspect === 'Posterior' ? 'posterior' : 'anterior';
}

function doesDetailAppearInView(detail: TreatmentZoneDetail, view: SilhouetteView): boolean {
  if (view === 'posterior') {
    return detail.aspect === 'Posterior';
  }
  return detail.aspect !== 'Posterior';
}

function formatDetailViewTag(detail: TreatmentZoneDetail): string {
  return detail.aspect === 'Posterior' ? 'Posterior' : 'Anterior';
}

function getZoneLaterality(zoneId: SelectableZoneId): 'derecho' | 'izquierdo' | null {
  if (zoneId.endsWith('-der')) return 'derecho';
  if (zoneId.endsWith('-izq')) return 'izquierdo';
  return null;
}

function formatPatientBubbleLabel(detail: TreatmentZoneDetail): string {
  const customNote = detail.structures?.trim() ?? '';
  if (!customNote) {
    return getSelectableZoneLabel(detail.zoneId);
  }
  const laterality = getZoneLaterality(detail.zoneId);
  if (!laterality) {
    return customNote;
  }
  if (/\b(derech[oa]s?|izquierd[oa]s?|der\.?|izq\.?|bilateral)\b/i.test(customNote)) {
    return customNote;
  }
  return `${customNote} ${laterality}`;
}

function formatDecimalEs(value: number): string {
  return value.toFixed(1).replace('.', ',');
}

function getTrafficToneClasses(tone: ClinicalTrafficTone): {
  text: string;
  dot: string;
  bar: string;
} {
  if (tone === 'good') {
    return {
      text: 'text-emerald-300',
      dot: 'bg-emerald-400',
      bar: 'bg-emerald-400',
    };
  }
  if (tone === 'regular') {
    return {
      text: 'text-amber-300',
      dot: 'bg-amber-400',
      bar: 'bg-amber-400',
    };
  }
  if (tone === 'bad') {
    return {
      text: 'text-rose-300',
      dot: 'bg-rose-400',
      bar: 'bg-rose-400',
    };
  }
  return {
    text: 'text-slate-300',
    dot: 'bg-slate-400',
    bar: 'bg-slate-500',
  };
}

interface ZoneCoord {
  id: SelectableZoneId;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rotate?: number;
}

// ============================================================================
// Crisp 2D Anatomical Vector Silhouette Paths (viewBox 0 0 220 420)
// ============================================================================

const MALE_FRONT_PATH = [
  'M 110 18',
  'C 122 18 129 27 129 41',
  'C 129 52 124 61 119 66',
  'C 118 71 119 76 123 80',
  'C 134 83 148 86 156 94',
  'C 163 102 167 118 171 138',
  'C 175 156 179 175 184 195',
  'C 187 205 190 214 190 222',
  'C 190 228 186 232 182 231',
  'C 178 230 175 224 173 215',
  'C 170 202 165 184 160 164',
  'C 155 147 150 132 145 122',
  'C 143 136 141 154 139 172',
  'C 138 184 140 197 143 212',
  'C 146 229 145 252 142 276',
  'C 140 292 138 302 138 314',
  'C 139 332 139 351 134 371',
  'C 132 380 131 387 134 393',
  'C 138 399 142 403 139 406',
  'C 134 409 124 408 119 405',
  'C 116 402 117 394 118 384',
  'C 119 367 116 346 116 324',
  'C 116 306 116 292 116 276',
  'C 115 254 113 235 110 224',
  'C 107 235 105 254 104 276',
  'C 104 292 104 306 104 324',
  'C 104 346 101 367 102 384',
  'C 103 394 104 402 101 405',
  'C 96 408 86 409 81 406',
  'C 78 403 82 399 86 393',
  'C 89 387 88 380 86 371',
  'C 81 351 81 332 82 314',
  'C 82 302 80 292 78 276',
  'C 75 252 74 229 77 212',
  'C 80 197 82 184 81 172',
  'C 79 154 77 136 75 122',
  'C 70 132 65 147 60 164',
  'C 55 184 50 202 47 215',
  'C 45 224 42 230 38 231',
  'C 34 232 30 228 30 222',
  'C 30 214 33 205 36 195',
  'C 41 175 45 156 49 138',
  'C 53 118 57 102 64 94',
  'C 72 86 86 83 97 80',
  'C 101 76 102 71 101 66',
  'C 96 61 91 52 91 41',
  'C 91 27 98 18 110 18 Z',
].join(' ');

const FEMALE_FRONT_PATH = [
  'M 110 20',
  'C 121 20 127 29 127 42',
  'C 127 52 122 61 117 66',
  'C 116 72 117 77 121 82',
  'C 130 85 142 88 149 95',
  'C 155 103 159 118 164 137',
  'C 168 155 173 174 178 194',
  'C 181 204 184 212 183 220',
  'C 183 226 179 229 176 228',
  'C 172 227 169 221 167 212',
  'C 164 199 159 182 154 163',
  'C 149 146 144 131 139 122',
  'C 137 136 135 151 131 166',
  'C 129 176 135 189 141 205',
  'C 145 218 145 232 142 252',
  'C 139 272 136 290 135 308',
  'C 136 328 135 349 131 370',
  'C 129 380 128 388 131 394',
  'C 135 400 138 403 135 406',
  'C 130 409 122 408 118 404',
  'C 115 401 116 393 117 383',
  'C 118 366 115 345 115 322',
  'C 115 304 115 290 115 274',
  'C 114 252 113 234 110 223',
  'C 107 234 106 252 105 274',
  'C 105 290 105 304 105 322',
  'C 105 345 102 366 103 383',
  'C 104 393 105 401 102 404',
  'C 98 408 90 409 85 406',
  'C 82 403 85 400 89 394',
  'C 92 388 91 380 89 370',
  'C 85 349 84 328 85 308',
  'C 84 290 81 272 78 252',
  'C 75 232 75 218 79 205',
  'C 85 189 91 176 89 166',
  'C 85 151 83 136 81 122',
  'C 76 131 71 146 66 163',
  'C 61 182 56 199 53 212',
  'C 51 221 48 227 44 228',
  'C 41 229 37 226 37 220',
  'C 36 212 39 204 42 194',
  'C 47 174 52 155 56 137',
  'C 61 118 65 103 71 95',
  'C 78 88 90 85 99 82',
  'C 103 77 104 72 103 66',
  'C 98 61 93 52 93 42',
  'C 93 29 99 20 110 20 Z',
].join(' ');

function getViewZoneCoords(sex: PatientSex, view: SilhouetteView): ZoneCoord[] {
  const f = sex === 'Mujer';
  const shX = f ? 36 : 41;
  const armX = f ? 48 : 53;
  const elbX = f ? 55 : 60;
  const foreX = f ? 61 : 66;
  const wriX = f ? 66 : 71;
  const handX = f ? 70 : 75;
  const hipX = f ? 20 : 18;
  const legX = f ? 17 : 18;

  // Anterior: viewer LEFT = anatomical right (-der), viewer RIGHT = anatomical left (-izq)
  // Posterior: viewer LEFT = anatomical left (-izq), viewer RIGHT = anatomical right (-der)
  const isPosterior = view === 'posterior';
  const derSign = isPosterior ? 1 : -1;
  const izqSign = isPosterior ? -1 : 1;

  return [
    { id: 'cabeza', cx: 110, cy: 42, rx: 17, ry: 22 },
    { id: 'cervical', cx: 110, cy: 74, rx: 13, ry: 11 },
    { id: 'espalda-alta', cx: 110, cy: 118, rx: f ? 24 : 28, ry: 25 },
    { id: 'lumbar', cx: 110, cy: 168, rx: f ? 21 : 24, ry: 22 },

    { id: 'hombro-der', cx: 110 + derSign * shX, cy: 96, rx: 13, ry: 14 },
    { id: 'hombro-izq', cx: 110 + izqSign * shX, cy: 96, rx: 13, ry: 14 },
    { id: 'brazo-der', cx: 110 + derSign * armX, cy: 130, rx: 10, ry: 19, rotate: -derSign * 14 },
    { id: 'brazo-izq', cx: 110 + izqSign * armX, cy: 130, rx: 10, ry: 19, rotate: -izqSign * 14 },
    { id: 'codo-der', cx: 110 + derSign * elbX, cy: 158, rx: 10, ry: 11, rotate: -derSign * 14 },
    { id: 'codo-izq', cx: 110 + izqSign * elbX, cy: 158, rx: 10, ry: 11, rotate: -izqSign * 14 },
    {
      id: 'antebrazo-der',
      cx: 110 + derSign * foreX,
      cy: 184,
      rx: 9,
      ry: 17,
      rotate: -derSign * 14,
    },
    {
      id: 'antebrazo-izq',
      cx: 110 + izqSign * foreX,
      cy: 184,
      rx: 9,
      ry: 17,
      rotate: -izqSign * 14,
    },
    { id: 'muneca-der', cx: 110 + derSign * wriX, cy: 206, rx: 8, ry: 8 },
    { id: 'muneca-izq', cx: 110 + izqSign * wriX, cy: 206, rx: 8, ry: 8 },
    { id: 'mano-der', cx: 110 + derSign * handX, cy: 222, rx: 9, ry: 12 },
    { id: 'mano-izq', cx: 110 + izqSign * handX, cy: 222, rx: 9, ry: 12 },

    { id: 'cadera-der', cx: 110 + derSign * hipX, cy: 206, rx: 16, ry: 19 },
    { id: 'cadera-izq', cx: 110 + izqSign * hipX, cy: 206, rx: 16, ry: 19 },
    { id: 'muslo-der', cx: 110 + derSign * legX, cy: 256, rx: 15, ry: 30 },
    { id: 'muslo-izq', cx: 110 + izqSign * legX, cy: 256, rx: 15, ry: 30 },
    { id: 'rodilla-der', cx: 110 + derSign * legX, cy: 300, rx: 13, ry: 14 },
    { id: 'rodilla-izq', cx: 110 + izqSign * legX, cy: 300, rx: 13, ry: 14 },
    { id: 'pantorrilla-der', cx: 110 + derSign * legX, cy: 344, rx: 12, ry: 27 },
    { id: 'pantorrilla-izq', cx: 110 + izqSign * legX, cy: 344, rx: 12, ry: 27 },
    { id: 'tobillo-der', cx: 110 + derSign * legX, cy: 384, rx: 10, ry: 11 },
    { id: 'tobillo-izq', cx: 110 + izqSign * legX, cy: 384, rx: 10, ry: 11 },
    { id: 'pie-der', cx: 110 + derSign * (legX + 4), cy: 401, rx: 14, ry: 9 },
    { id: 'pie-izq', cx: 110 + izqSign * (legX + 4), cy: 401, rx: 14, ry: 9 },
  ];
}

// ============================================================================
// Compact 2-View Switcher (Anterior / Posterior inside the silhouette box)
// ============================================================================

interface SilhouetteViewTabsProps {
  activeView: SilhouetteView;
  onChangeView: (view: SilhouetteView) => void;
  viewHasDetails: Record<SilhouetteView, boolean>;
  theme: 'dark' | 'light';
}

function SilhouetteViewTabs({
  activeView,
  onChangeView,
  viewHasDetails,
  theme,
}: SilhouetteViewTabsProps) {
  const isDark = theme === 'dark';

  return (
    <div
      role="tablist"
      aria-label="Vistas anatómicas de la silueta"
      className={`w-full grid grid-cols-2 gap-1 rounded-lg p-0.5 ${
        isDark
          ? 'bg-white/[0.06] border border-white/10'
          : 'bg-slate-100 border border-slate-200/80'
      }`}
    >
      {SILHOUETTE_VIEWS.map((view) => {
        const isActive = activeView === view.id;
        const hasMarked = viewHasDetails[view.id];
        return (
          <button
            key={view.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            data-testid={`silhouette-view-${view.id}`}
            onClick={() => onChangeView(view.id)}
            className={`relative flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              isActive
                ? isDark
                  ? 'bg-teal-500/20 text-teal-200 shadow-xs'
                  : 'bg-[#0F766E] text-white shadow-xs'
                : isDark
                  ? 'text-slate-400 hover:text-white'
                  : 'text-slate-600 hover:text-[#18181B]'
            }`}
          >
            <span>{view.shortLabel}</span>
            {hasMarked && (
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  isActive
                    ? isDark
                      ? 'bg-teal-300'
                      : 'bg-teal-200'
                    : isDark
                      ? 'bg-teal-400 shadow-[0_0_6px_rgba(45,212,191,0.9)]'
                      : 'bg-[#0F766E]'
                }`}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

// ============================================================================
// Core 2D Anatomical Silhouette SVG (Anterior & Posterior)
// ============================================================================

interface AnatomicalSilhouetteSvgProps {
  sex: PatientSex;
  view: SilhouetteView;
  viewDetails: TreatmentZoneDetail[];
  theme: 'dark' | 'light';
  mode: 'patient' | 'kinesiologist';
  selectedDetailKey?: string | null;
  calloutSide?: 'left' | 'right' | null;
  onSelectDetail?: (detail: TreatmentZoneDetail, coord: ZoneCoord) => void;
  onSelectZoneInView?: (zoneId: SelectableZoneId) => void;
  onHoverZone?: (zoneId: SelectableZoneId | null) => void;
  onBackgroundClick?: () => void;
  className?: string;
}

function AnatomicalSilhouetteSvg({
  sex,
  view,
  viewDetails,
  theme,
  mode,
  selectedDetailKey = null,
  calloutSide = null,
  onSelectDetail,
  onSelectZoneInView,
  onHoverZone,
  onBackgroundClick,
  className = 'h-[248px] w-auto',
}: AnatomicalSilhouetteSvgProps) {
  const uid = useId().replace(/:/g, '');
  const [hoveredId, setHoveredId] = useState<SelectableZoneId | null>(null);

  const isDark = theme === 'dark';
  const silhouettePath = sex === 'Mujer' ? FEMALE_FRONT_PATH : MALE_FRONT_PATH;
  const coords = useMemo(() => getViewZoneCoords(sex, view), [sex, view]);

  const detailByZoneId = useMemo(() => {
    const map = new Map<SelectableZoneId, TreatmentZoneDetail>();
    for (const d of viewDetails) {
      if (!map.has(d.zoneId)) {
        map.set(d.zoneId, d);
      }
    }
    return map;
  }, [viewDetails]);

  const handleEnter = (id: SelectableZoneId) => {
    setHoveredId(id);
    onHoverZone?.(id);
  };

  const handleLeave = () => {
    setHoveredId(null);
    onHoverZone?.(null);
  };

  const viewAriaLabel = view === 'posterior' ? 'Vista posterior' : 'Vista anterior';

  return (
    <svg
      viewBox="0 0 220 420"
      className={`select-none ${className}`}
      role="img"
      aria-label={`Silueta anatómica ${sex === 'Mujer' ? 'femenina' : 'masculina'} — ${viewAriaLabel}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onBackgroundClick?.();
        }
      }}
    >
      <defs>
        <clipPath id={`${uid}-clip`}>
          <path d={silhouettePath} />
        </clipPath>
        <linearGradient id={`${uid}-body-fill`} x1="0%" y1="0%" x2="0%" y2="100%">
          {isDark ? (
            <>
              <stop offset="0%" stopColor="#3F3F46" stopOpacity="0.58" />
              <stop offset="50%" stopColor="#27272A" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#18181B" stopOpacity="0.82" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#F1F5F9" />
              <stop offset="100%" stopColor="#E2E8F0" />
            </>
          )}
        </linearGradient>
        <radialGradient id={`${uid}-active-glow`}>
          {isDark ? (
            <>
              <stop offset="0%" stopColor="#5EEAD4" stopOpacity="0.98" />
              <stop offset="42%" stopColor="#14B8A6" stopOpacity="0.75" />
              <stop offset="78%" stopColor="#0F766E" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#0F766E" stopOpacity="0" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#14B8A6" stopOpacity="0.92" />
              <stop offset="48%" stopColor="#0F766E" stopOpacity="0.62" />
              <stop offset="100%" stopColor="#0F766E" stopOpacity="0" />
            </>
          )}
        </radialGradient>
        <radialGradient id={`${uid}-hover-glow`}>
          <stop offset="0%" stopColor={isDark ? '#2DD4BF' : '#0F766E'} stopOpacity="0.46" />
          <stop offset="100%" stopColor={isDark ? '#2DD4BF' : '#0F766E'} stopOpacity="0" />
        </radialGradient>
        <filter id={`${uid}-blur`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="5.5" />
        </filter>
      </defs>

      {/* Soft ambient ground shadow */}
      <ellipse
        cx="110"
        cy="409"
        rx="44"
        ry="5.5"
        fill={isDark ? 'rgba(0,0,0,0.48)' : 'rgba(15,23,42,0.1)'}
        onClick={onBackgroundClick}
      />

      {/* Base Sculpted Silhouette Fill */}
      <path d={silhouettePath} fill={`url(#${uid}-body-fill)`} onClick={onBackgroundClick} />

      {/* Subtle Internal Anatomical Guides (Anterior vs Posterior) */}
      <g
        clipPath={`url(#${uid}-clip)`}
        stroke={isDark ? 'rgba(255,255,255,0.14)' : 'rgba(71,85,105,0.18)'}
        strokeWidth="1.05"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="pointer-events-none"
      >
        {view === 'anterior' ? (
          <>
            <line x1="110" y1="84" x2="110" y2="210" strokeDasharray="2 3" />
            <path d="M 86 92 Q 110 98 134 92" />
            <path d="M 88 182 Q 110 190 132 182" />
            <path d="M 87 300 Q 93 296 99 300" />
            <path d="M 121 300 Q 127 296 133 300" />
          </>
        ) : (
          <>
            <line x1="110" y1="68" x2="110" y2="202" strokeDasharray="2.5 3" />
            <path d="M 84 102 Q 95 112 97 132" />
            <path d="M 136 102 Q 125 112 123 132" />
            <path d="M 82 216 Q 96 223 110 215 Q 124 223 138 216" />
            <path d="M 85 300 Q 93 304 100 300" />
            <path d="M 120 300 Q 127 304 135 300" />
            <line x1="92" y1="364" x2="92" y2="394" />
            <line x1="128" y1="364" x2="128" y2="394" />
          </>
        )}
      </g>

      {/* Illuminated Affected Zones Clipped Cleanly Inside Silhouette */}
      <g clipPath={`url(#${uid}-clip)`} className="pointer-events-none">
        {coords.map((zone) => {
          const detail = detailByZoneId.get(zone.id);
          const isActive = Boolean(detail);
          const isHovered = mode === 'kinesiologist' && hoveredId === zone.id;
          if (!isActive && !isHovered) return null;
          const transform = zone.rotate
            ? `rotate(${zone.rotate} ${zone.cx} ${zone.cy})`
            : undefined;
          return (
            <ellipse
              key={`glow-${zone.id}`}
              cx={zone.cx}
              cy={zone.cy}
              rx={zone.rx * (isActive ? 1.48 : 1.2)}
              ry={zone.ry * (isActive ? 1.45 : 1.18)}
              transform={transform}
              fill={`url(#${uid}-${isActive ? 'active-glow' : 'hover-glow'})`}
              filter={`url(#${uid}-blur)`}
            />
          );
        })}
      </g>

      {/* Crisp Refined Silhouette Outline */}
      <path
        d={silhouettePath}
        fill="none"
        stroke={isDark ? '#A1A1AA' : '#475569'}
        strokeWidth="1.65"
        strokeLinejoin="round"
        strokeLinecap="round"
        className="pointer-events-none"
      />

      {/* Active Zone Luminous Focal Lights (clickable in Patient mode to open side bubble) */}
      <g>
        {coords.map((zone) => {
          const detail = detailByZoneId.get(zone.id);
          if (!detail) return null;
          const detailKey = getZoneDetailKey(detail.zoneId, detail.aspect);
          const isSelected = selectedDetailKey === detailKey;
          const ringR = Math.min(zone.rx, zone.ry, 11.5);
          const label = formatPatientBubbleLabel(detail);

          if (mode === 'patient' && onSelectDetail) {
            const leaderX1 =
              calloutSide === 'right'
                ? zone.cx + ringR + 2
                : calloutSide === 'left'
                  ? zone.cx - ringR - 2
                  : zone.cx;
            const leaderX2 = calloutSide === 'right' ? 214 : calloutSide === 'left' ? 6 : zone.cx;

            return (
              <g
                key={`pin-${zone.id}`}
                role="button"
                tabIndex={0}
                data-testid={`patient-zone-light-${zone.id}`}
                aria-label={`Ver detalle de ${label}`}
                aria-expanded={isSelected}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectDetail(detail, zone);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    onSelectDetail(detail, zone);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                <title>{label}</title>
                {/* Generous invisible tap target */}
                <circle cx={zone.cx} cy={zone.cy} r={Math.max(ringR + 9, 18)} fill="transparent" />
                {/* Sleek horizontal leader line pointing right to the side bubble */}
                {isSelected && calloutSide && (
                  <line
                    x1={leaderX1}
                    y1={zone.cy}
                    x2={leaderX2}
                    y2={zone.cy}
                    stroke="#5EEAD4"
                    strokeOpacity="0.85"
                    strokeWidth="1.6"
                    strokeDasharray="3 2.5"
                    strokeLinecap="round"
                    className="pointer-events-none"
                  />
                )}
                {isSelected && (
                  <circle
                    cx={zone.cx}
                    cy={zone.cy}
                    r={ringR + 4.5}
                    fill="none"
                    stroke="#5EEAD4"
                    strokeOpacity="0.65"
                    strokeWidth="1.5"
                  />
                )}
                <circle
                  cx={zone.cx}
                  cy={zone.cy}
                  r={ringR}
                  fill={isSelected ? 'rgba(94, 234, 212, 0.34)' : 'rgba(45, 212, 191, 0.22)'}
                  stroke="#5EEAD4"
                  strokeWidth={isSelected ? '2' : '1.6'}
                />
                <circle cx={zone.cx} cy={zone.cy} r="3.6" fill="#CCFBF1" />
              </g>
            );
          }

          return (
            <g key={`pin-${zone.id}`} className="pointer-events-none">
              {isSelected && (
                <circle
                  cx={zone.cx}
                  cy={zone.cy}
                  r={ringR + 4}
                  fill="none"
                  stroke={isDark ? '#5EEAD4' : '#0F766E'}
                  strokeOpacity="0.55"
                  strokeWidth="1.5"
                />
              )}
              <circle
                cx={zone.cx}
                cy={zone.cy}
                r={ringR}
                fill={isDark ? 'rgba(45, 212, 191, 0.2)' : 'rgba(15, 118, 110, 0.16)'}
                stroke={isDark ? '#5EEAD4' : '#0F766E'}
                strokeWidth={isSelected ? '2' : '1.5'}
              />
              <circle
                cx={zone.cx}
                cy={zone.cy}
                r="3.2"
                fill={isDark ? '#CCFBF1' : '#0F766E'}
              />
            </g>
          );
        })}
      </g>

      {/* Interactive Click Hit Targets (Kinesiologist Mode) */}
      {mode === 'kinesiologist' && onSelectZoneInView && (
        <g>
          {coords.map((zone) => {
            const label = getSelectableZoneLabel(zone.id);
            const isActive = detailByZoneId.has(zone.id);
            const transform = zone.rotate
              ? `rotate(${zone.rotate} ${zone.cx} ${zone.cy})`
              : undefined;
            return (
              <ellipse
                key={`hit-${zone.id}`}
                cx={zone.cx}
                cy={zone.cy}
                rx={Math.max(zone.rx, 10)}
                ry={Math.max(zone.ry, 10)}
                transform={transform}
                fill="transparent"
                role="button"
                tabIndex={0}
                aria-label={`${isActive ? 'Editar' : 'Marcar'} ${label} (${getViewLabel(view)})`}
                aria-pressed={isActive}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectZoneInView(zone.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    onSelectZoneInView(zone.id);
                  }
                }}
                onMouseEnter={() => handleEnter(zone.id)}
                onMouseLeave={handleLeave}
                onFocus={() => handleEnter(zone.id)}
                onBlur={handleLeave}
                className="cursor-pointer focus:outline-none"
              >
                <title>{label}</title>
              </ellipse>
            );
          })}
        </g>
      )}
    </svg>
  );
}

// ============================================================================
// Patient App Silhouette Hero Card (Anterior & Posterior + Side Bubble)
// ============================================================================

interface BodySilhouetteCardProps {
  firstName: string;
  sex: PatientSex;
  zoneIds: SelectableZoneId[];
  zoneDetails?: TreatmentZoneDetail[];
  medicalDiagnosis?: string;
  kinesicDiagnosis: string;
  todayCheckIn?: DailyCheckIn | null;
  waterGoalMl?: number;
  latestInternalLoad?: SessionInternalLoadSummary | null;
  phase?: RehabPhase;
  status?: PatientStatus;
  heightCm?: number;
  weightKg?: number;
  bodyFatPercent?: number;
  proteinPercent?: number;
  weeklyInternalLoad?: WeeklyInternalLoadSummary | null;
}

export function BodySilhouetteCard({
  firstName,
  sex,
  zoneIds,
  zoneDetails,
  medicalDiagnosis,
  kinesicDiagnosis,
  todayCheckIn = null,
  waterGoalMl = DEFAULT_WATER_GOAL_ML,
  latestInternalLoad = null,
  phase = 'Subaguda',
  status = 'Activo',
  heightCm,
  weightKg,
  bodyFatPercent,
  proteinPercent,
  weeklyInternalLoad = null,
}: BodySilhouetteCardProps) {
  const resolvedDetails = useMemo<TreatmentZoneDetail[]>(() => {
    if (Array.isArray(zoneDetails) && zoneDetails.length > 0) {
      return zoneDetails;
    }
    return zoneIds.map((zoneId) => ({
      zoneId,
      aspect: getDefaultAspectForZone(zoneId),
    }));
  }, [zoneDetails, zoneIds]);

  const primaryView = useMemo<SilhouetteView>(() => {
    const first = resolvedDetails[0];
    return first ? getViewForZoneDetail(first) : 'anterior';
  }, [resolvedDetails]);

  const detailSignature = useMemo(
    () => resolvedDetails.map((d) => getZoneDetailKey(d.zoneId, d.aspect)).join('|'),
    [resolvedDetails],
  );

  const [activeView, setActiveView] = useState<SilhouetteView>(primaryView);
  const [openBubble, setOpenBubble] = useState<{
    detail: TreatmentZoneDetail;
    side: 'left' | 'right';
    topPercent: number;
  } | null>(null);

  useEffect(() => {
    setActiveView(primaryView);
    setOpenBubble(null);
  }, [primaryView, detailSignature]);

  const viewHasDetails = useMemo<Record<SilhouetteView, boolean>>(
    () => ({
      anterior: resolvedDetails.some((d) => doesDetailAppearInView(d, 'anterior')),
      posterior: resolvedDetails.some((d) => doesDetailAppearInView(d, 'posterior')),
    }),
    [resolvedDetails],
  );

  const activeViewDetails = useMemo(
    () => resolvedDetails.filter((d) => doesDetailAppearInView(d, activeView)),
    [resolvedDetails, activeView],
  );

  const openBubbleKey = openBubble
    ? getZoneDetailKey(openBubble.detail.zoneId, openBubble.detail.aspect)
    : null;

  const handleSelectLight = (detail: TreatmentZoneDetail, coord: ZoneCoord) => {
    const key = getZoneDetailKey(detail.zoneId, detail.aspect);
    if (openBubbleKey === key) {
      setOpenBubble(null);
      return;
    }
    // Position the bubble directly beside the glowing light at its exact vertical height
    const side: 'left' | 'right' = coord.cx > 110 ? 'left' : 'right';
    const rawPercent = (coord.cy / 420) * 100;
    const topPercent = Math.max(15, Math.min(84, rawPercent));
    setOpenBubble({ detail, side, topPercent });
  };

  const cleanMedical = medicalDiagnosis?.trim() ?? '';
  const cleanKinesic = kinesicDiagnosis.trim();

  const wellnessTotal = todayCheckIn?.wellnessTotal;
  const wellnessStatus =
    typeof wellnessTotal === 'number' ? describeWellnessStatus(wellnessTotal) : null;
  const rpeValue = todayCheckIn?.rpe;
  const rpeMeta = typeof rpeValue === 'number' ? describeRpeLevel(rpeValue) : null;

  const waterMl = todayCheckIn?.waterMl ?? 0;
  const effectiveGoalMl = todayCheckIn?.waterGoalMl ?? waterGoalMl;
  const hydration = describeHydrationStatus(waterMl, effectiveGoalMl);

  const wellnessColorClass =
    wellnessStatus?.tone === 'emerald'
      ? 'text-emerald-300'
      : wellnessStatus?.tone === 'amber'
        ? 'text-amber-300'
        : 'text-rose-300';

  const rpeColorClass =
    rpeMeta?.tone === 'sky'
      ? 'text-sky-300'
      : rpeMeta?.tone === 'teal'
        ? 'text-teal-300'
        : rpeMeta?.tone === 'amber'
          ? 'text-amber-300'
          : 'text-rose-300';

  const hydrationSignalText =
    hydration.tone === 'emerald'
      ? 'text-emerald-300'
      : hydration.tone === 'sky'
        ? 'text-sky-300'
        : 'text-amber-300';

  const hydrationDotClass =
    hydration.tone === 'emerald'
      ? 'bg-emerald-400'
      : hydration.tone === 'sky'
        ? 'bg-sky-400'
        : 'bg-amber-400';

  const hydrationBarClass =
    hydration.tone === 'emerald'
      ? 'bg-emerald-400'
      : hydration.tone === 'sky'
        ? 'bg-sky-400'
        : 'bg-amber-400';

  const bubbleLabel = openBubble ? formatPatientBubbleLabel(openBubble.detail) : '';

  const rehabStage = useMemo(() => describePatientRehabStage(phase, status), [phase, status]);
  const stageTone = getTrafficToneClasses(rehabStage.tone);
  const weightStatus = useMemo(
    () => evaluateWeightStatus(weightKg, heightCm),
    [weightKg, heightCm],
  );
  const bodyFatStatus = useMemo(
    () => evaluateBodyFatPercent(bodyFatPercent, sex),
    [bodyFatPercent, sex],
  );
  const proteinStatus = useMemo(
    () => evaluateProteinPercent(proteinPercent, sex),
    [proteinPercent, sex],
  );
  const weeklyLoadTone = weeklyInternalLoad
    ? getTrafficToneClasses(weeklyInternalLoad.status.tone)
    : getTrafficToneClasses('neutral');
  const weightTone = weightStatus ? getTrafficToneClasses(weightStatus.tone) : null;
  const bodyFatTone = bodyFatStatus ? getTrafficToneClasses(bodyFatStatus.tone) : null;
  const proteinTone = proteinStatus ? getTrafficToneClasses(proteinStatus.tone) : null;

  const silhouetteShiftClass = openBubble
    ? openBubble.side === 'right'
      ? '-translate-x-10 sm:-translate-x-12'
      : 'translate-x-10 sm:translate-x-12'
    : 'translate-x-0';

  return (
    <div
      data-testid="patient-silhouette-hero"
      data-sex={sex}
      data-zones={zoneIds.join(',')}
      className="bg-[#18181B] text-white rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 h-full"
    >
      {/* Clean Greeting + Subtle Brand Crest */}
      <div className="flex items-center justify-between gap-2.5">
        <h1 className="font-display text-xl font-bold tracking-tight text-white">
          Hola, {firstName}
        </h1>
        <BrandLogo variant="dark" size="xs" showWordmark={false} className="opacity-75" />
      </div>

      {/* 2-View 2D Anatomical Silhouette (Anterior / Posterior) + Side Callout Bubble on Light Click */}
      <div className="relative flex flex-col items-center justify-between gap-2 rounded-xl bg-white/[0.03] border border-white/10 p-2.5 overflow-hidden">
        <SilhouetteViewTabs
          activeView={activeView}
          onChangeView={(nextView) => {
            setActiveView(nextView);
            setOpenBubble(null);
          }}
          viewHasDetails={viewHasDetails}
          theme="dark"
        />

        <div
          className="relative w-full flex items-center justify-center py-0.5"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setOpenBubble(null);
            }
          }}
        >
          <div className={`transition-transform duration-200 ease-out ${silhouetteShiftClass}`}>
            <AnatomicalSilhouetteSvg
              sex={sex}
              view={activeView}
              viewDetails={activeViewDetails}
              theme="dark"
              mode="patient"
              selectedDetailKey={openBubbleKey}
              calloutSide={openBubble?.side ?? null}
              onSelectDetail={handleSelectLight}
              onBackgroundClick={() => setOpenBubble(null)}
              className="h-[228px] sm:h-[244px] w-auto"
            />
          </div>

          {/* Floating clinical callout bubble anchored directly beside the glowing affected zone */}
          {openBubble && (
            <div
              role="dialog"
              aria-label="Detalle de zona afectada"
              data-testid="patient-zone-bubble"
              style={{ top: `${openBubble.topPercent}%` }}
              className={`absolute z-20 -translate-y-1/2 w-[150px] sm:w-[162px] max-w-[54%] rounded-xl bg-[#111114]/95 backdrop-blur-md border border-teal-400/50 shadow-lg shadow-black/60 px-2.5 py-2 text-left ${
                openBubble.side === 'right' ? 'right-1' : 'left-1'
              }`}
            >
              {/* Directional speech-bubble pointer facing the illuminated zone */}
              <span
                aria-hidden="true"
                className={`absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 bg-[#111114] border-teal-400/50 ${
                  openBubble.side === 'right'
                    ? '-left-[5.5px] border-l border-b'
                    : '-right-[5.5px] border-r border-t'
                }`}
              />

              <div className="relative flex items-center justify-between gap-1.5">
                <div className="min-w-0 flex items-start gap-1.5">
                  <span
                    className="w-1.5 h-1.5 mt-1 rounded-full bg-teal-300 shadow-[0_0_8px_rgba(94,234,212,0.9)] shrink-0"
                    aria-hidden="true"
                  />
                  <p className="text-[11.5px] font-semibold text-white leading-snug break-words">
                    {bubbleLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenBubble(null)}
                  aria-label="Cerrar detalle de zona"
                  className="p-0.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Formal Clinical Biometrics, Stage & Weekly Load Panel */}
        <div
          data-testid="silhouette-clinical-metrics"
          className="w-full pt-2.5 mt-0.5 border-t border-white/10 space-y-2.5"
        >
          {/* Clinical Stage Progress: Recuperación · Readaptación · Al 100% */}
          <div className="space-y-1.5" data-testid="silhouette-rehab-stage">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[9.5px] font-medium uppercase tracking-wider text-slate-400">
                Estado clínico
              </span>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${stageTone.text}`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${stageTone.dot}`}
                  aria-hidden="true"
                />
                {rehabStage.label}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['Recuperación', 'Readaptación', 'Al 100%'] as const).map((label, idx) => {
                const stepNum = (idx + 1) as 1 | 2 | 3;
                const filled = stepNum <= rehabStage.step;
                const isCurrent = stepNum === rehabStage.step;
                return (
                  <div key={label} className="space-y-1">
                    <div
                      className={`h-1 rounded-full transition-colors ${
                        filled ? stageTone.bar : 'bg-white/10'
                      }`}
                    />
                    <p
                      className={`text-[8.5px] leading-none text-center truncate ${
                        isCurrent ? 'text-slate-200 font-semibold' : 'text-slate-500'
                      }`}
                    >
                      {label}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Anthropometrics & Weekly Training Load */}
          <div className="grid grid-cols-3 divide-x divide-white/10 pt-2 border-t border-white/10">
            <div className="pr-2 min-w-0">
              <p className="text-[9px] font-medium uppercase tracking-wider text-slate-400 truncate">
                Estatura
              </p>
              <p
                data-testid="silhouette-metric-height"
                className="font-mono tabular-nums text-xs font-semibold text-white mt-0.5 truncate"
              >
                {heightCm !== undefined ? `${Math.round(heightCm)} cm` : '—'}
              </p>
            </div>

            <div className="px-2 min-w-0">
              <p className="text-[9px] font-medium uppercase tracking-wider text-slate-400 truncate">
                Peso
              </p>
              <p
                data-testid="silhouette-metric-weight"
                className={`font-mono tabular-nums text-xs font-semibold mt-0.5 truncate ${
                  weightTone ? weightTone.text : 'text-white'
                }`}
              >
                {weightKg !== undefined ? `${formatDecimalEs(weightKg)} kg` : '—'}
              </p>
              {weightStatus && weightTone && (
                <p
                  className={`inline-flex items-center gap-1 text-[9.5px] font-medium mt-0.5 ${weightTone.text}`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${weightTone.dot}`}
                    aria-hidden="true"
                  />
                  {weightStatus.label}
                </p>
              )}
            </div>

            <div className="pl-2 min-w-0">
              <p className="text-[9px] font-medium uppercase tracking-wider text-slate-400 truncate">
                Carga sem.
              </p>
              <p
                data-testid="silhouette-metric-weekly-load"
                className={`font-mono tabular-nums text-xs font-semibold mt-0.5 truncate ${
                  weeklyInternalLoad && weeklyInternalLoad.totalLoadAu > 0
                    ? weeklyLoadTone.text
                    : 'text-slate-300'
                }`}
              >
                {weeklyInternalLoad && weeklyInternalLoad.totalLoadAu > 0
                  ? `${weeklyInternalLoad.totalLoadAu} UA`
                  : '0 UA'}
              </p>
              {weeklyInternalLoad && weeklyInternalLoad.totalLoadAu > 0 && (
                <p
                  className={`inline-flex items-center gap-1 text-[9.5px] font-medium mt-0.5 ${weeklyLoadTone.text}`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${weeklyLoadTone.dot}`}
                    aria-hidden="true"
                  />
                  {weeklyInternalLoad.status.label}
                </p>
              )}
            </div>
          </div>

          {/* Body Composition: % Grasa & % Proteínas */}
          <div className="grid grid-cols-2 divide-x divide-white/10 pt-2 border-t border-white/10">
            <div className="pr-2.5 flex items-end justify-between gap-1.5 min-w-0">
              <div className="min-w-0">
                <p className="text-[9px] font-medium uppercase tracking-wider text-slate-400 truncate">
                  % Grasa
                </p>
                <p
                  data-testid="silhouette-metric-fat"
                  className={`font-mono tabular-nums text-xs font-semibold mt-0.5 ${
                    bodyFatTone ? bodyFatTone.text : 'text-slate-300'
                  }`}
                >
                  {bodyFatPercent !== undefined ? `${formatDecimalEs(bodyFatPercent)}%` : '—'}
                </p>
              </div>
              {bodyFatStatus && bodyFatTone && (
                <span
                  className={`inline-flex items-center gap-1 text-[9.5px] font-semibold shrink-0 ${bodyFatTone.text}`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${bodyFatTone.dot}`}
                    aria-hidden="true"
                  />
                  {bodyFatStatus.label}
                </span>
              )}
            </div>

            <div className="pl-2.5 flex items-end justify-between gap-1.5 min-w-0">
              <div className="min-w-0">
                <p className="text-[9px] font-medium uppercase tracking-wider text-slate-400 truncate">
                  % Proteínas
                </p>
                <p
                  data-testid="silhouette-metric-protein"
                  className={`font-mono tabular-nums text-xs font-semibold mt-0.5 ${
                    proteinTone ? proteinTone.text : 'text-slate-300'
                  }`}
                >
                  {proteinPercent !== undefined ? `${formatDecimalEs(proteinPercent)}%` : '—'}
                </p>
              </div>
              {proteinStatus && proteinTone && (
                <span
                  className={`inline-flex items-center gap-1 text-[9.5px] font-semibold shrink-0 ${proteinTone.text}`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${proteinTone.dot}`}
                    aria-hidden="true"
                  />
                  {proteinStatus.label}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Daily Parameters Row: Test Wellness + Esfuerzo RPE */}
      <div data-testid="hero-daily-parameters" className="grid grid-cols-2 gap-2">
        <div
          data-testid="hero-wellness-param"
          className="rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2 min-w-0"
        >
          <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
            Test Wellness
          </p>
          {typeof wellnessTotal === 'number' && wellnessStatus ? (
            <div className="mt-1">
              <p className="font-mono tabular-nums text-base font-bold text-white leading-tight">
                {wellnessTotal}
                <span className="text-[11px] font-normal text-slate-400">/25</span>
              </p>
              <p className={`text-[11px] font-semibold mt-0.5 truncate ${wellnessColorClass}`}>
                {wellnessStatus.label}
              </p>
            </div>
          ) : (
            <div className="mt-1">
              <p className="text-xs font-semibold text-slate-300">Pendiente</p>
              <p className="text-[10.5px] text-slate-400 mt-0.5">En Mi Rutina</p>
            </div>
          )}
        </div>

        <div
          data-testid="hero-rpe-param"
          className="rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2 min-w-0"
        >
          <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
            Esfuerzo RPE
          </p>
          {typeof rpeValue === 'number' && rpeMeta ? (
            <div className="mt-1">
              <p className="font-mono tabular-nums text-base font-bold text-white leading-tight">
                {rpeValue}
                <span className="text-[11px] font-normal text-slate-400">/10</span>
              </p>
              <p className={`text-[11px] font-semibold mt-0.5 truncate ${rpeColorClass}`}>
                {rpeMeta.label}
              </p>
            </div>
          ) : (
            <div className="mt-1">
              <p className="text-xs font-semibold text-slate-300">Pendiente</p>
              <p className="text-[10.5px] text-slate-400 mt-0.5">En Mi Rutina</p>
            </div>
          )}
          {latestInternalLoad && (
            <p
              data-testid="hero-internal-load"
              className="mt-1 pt-1 border-t border-white/10 inline-flex items-center gap-1 font-mono tabular-nums text-[10px] font-semibold text-amber-300 truncate max-w-full"
              title={`Carga interna = RPE ${latestInternalLoad.rpe}/10 × ${latestInternalLoad.workDurationMinutes} min`}
            >
              <Flame className="w-3 h-3 shrink-0" />
              <span>{latestInternalLoad.loadAu} UA</span>
              <span className="text-slate-400 font-normal">
                ({latestInternalLoad.workDurationMinutes}m)
              </span>
            </p>
          )}
        </div>
      </div>

      {/* Compact Daily Hydration Bar + Signal */}
      <div
        data-testid="hero-hydration-param"
        className="rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2 space-y-1.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-200">
            <Droplets className="w-3.5 h-3.5 text-sky-300 shrink-0" />
            Hidratación hoy
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <span
              data-testid="hero-hydration-amount"
              className="font-mono tabular-nums text-[11px] text-white font-semibold"
            >
              {formatLitersEs(waterMl)}
              <span className="text-slate-400 font-normal">
                /{formatLitersEs(effectiveGoalMl)}
              </span>
            </span>
            <span
              data-testid="hero-hydration-signal"
              className={`inline-flex items-center gap-1 text-[11px] font-semibold ${hydrationSignalText}`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${hydrationDotClass}`}
                aria-hidden="true"
              />
              {hydration.label}
            </span>
          </div>
        </div>

        <div
          className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden"
          role="progressbar"
          aria-label="Hidratación acumulada hoy"
          aria-valuenow={hydration.percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${hydrationBarClass}`}
            style={{ width: `${hydration.percent}%` }}
          />
        </div>
      </div>

      {/* Compact Medical & Kinesic Diagnoses Section */}
      {(cleanMedical.length > 0 || cleanKinesic.length > 0) && (
        <div className="pt-2.5 border-t border-white/10 space-y-1.5">
          {cleanMedical.length > 0 && (
            <div>
              <p className="text-[9.5px] font-medium uppercase tracking-wide text-slate-400">
                Diagnóstico médico
              </p>
              <p
                data-testid="patient-medical-diagnosis"
                className="text-xs text-slate-100 leading-snug mt-0.5"
              >
                {cleanMedical}
              </p>
            </div>
          )}

          {cleanKinesic.length > 0 && (
            <div>
              <p className="text-[9.5px] font-medium uppercase tracking-wide text-teal-300/90">
                Diagnóstico kinésico
              </p>
              <p
                data-testid="patient-kinesic-diagnosis"
                className="text-xs text-white font-medium leading-snug mt-0.5"
              >
                {cleanKinesic}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// Kinesiologist Interactive 2-View Silhouette Card (Anterior & Posterior)
// ============================================================================

interface InteractiveBodySilhouetteCardProps {
  sex: PatientSex;
  zoneDetails: TreatmentZoneDetail[];
  onChangeSex: (sex: PatientSex) => void;
  onChangeZoneDetails: (nextDetails: TreatmentZoneDetail[]) => void;
  title?: string;
}

export function InteractiveBodySilhouetteCard({
  sex,
  zoneDetails,
  onChangeSex,
  onChangeZoneDetails,
  title = 'Silueta y zonas a tratar',
}: InteractiveBodySilhouetteCardProps) {
  const initialView = useMemo<SilhouetteView>(() => {
    const first = zoneDetails[0];
    return first ? getViewForZoneDetail(first) : 'anterior';
  }, [zoneDetails]);

  const [activeView, setActiveView] = useState<SilhouetteView>(initialView);
  const [hoveredZone, setHoveredZone] = useState<SelectableZoneId | null>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draftStructures, setDraftStructures] = useState<string>('');

  const editingDetail = useMemo(
    () =>
      editingKey
        ? zoneDetails.find((d) => getZoneDetailKey(d.zoneId, d.aspect) === editingKey) ?? null
        : null,
    [zoneDetails, editingKey],
  );

  useEffect(() => {
    setDraftStructures(editingDetail?.structures ?? '');
  }, [editingKey, editingDetail?.structures]);

  const viewHasDetails = useMemo<Record<SilhouetteView, boolean>>(
    () => ({
      anterior: zoneDetails.some((d) => doesDetailAppearInView(d, 'anterior')),
      posterior: zoneDetails.some((d) => doesDetailAppearInView(d, 'posterior')),
    }),
    [zoneDetails],
  );

  const activeViewDetails = useMemo(
    () => zoneDetails.filter((d) => doesDetailAppearInView(d, activeView)),
    [zoneDetails, activeView],
  );

  const commitDraftIfDirty = (targetDetail: TreatmentZoneDetail | null, sourceList = zoneDetails) => {
    if (!targetDetail) return sourceList;
    const trimmed = draftStructures.trim().slice(0, MAX_ZONE_STRUCTURES_LENGTH);
    const existing = targetDetail.structures?.trim() ?? '';
    if (trimmed === existing) return sourceList;
    const updated = upsertTreatmentZoneDetail(sourceList, {
      ...targetDetail,
      structures: trimmed || undefined,
    });
    onChangeZoneDetails(updated);
    return updated;
  };

  const handleSelectZoneInView = (zoneId: SelectableZoneId) => {
    const baseList = commitDraftIfDirty(editingDetail);
    const aspect = getAspectForView(activeView);
    const existing = baseList.find(
      (d) => d.zoneId === zoneId && doesDetailAppearInView(d, activeView),
    );

    if (existing) {
      const existingKey = getZoneDetailKey(existing.zoneId, existing.aspect);
      setEditingKey(existingKey);
      return;
    }

    const nextDetail: TreatmentZoneDetail = { zoneId, aspect };
    const nextList = upsertTreatmentZoneDetail(baseList, nextDetail);
    onChangeZoneDetails(nextList);
    setEditingKey(getZoneDetailKey(zoneId, aspect));
  };

  const handleChangeStructureType = (structureType: AffectedStructureType) => {
    if (!editingDetail) return;
    const trimmed = draftStructures.trim().slice(0, MAX_ZONE_STRUCTURES_LENGTH);
    const nextType = editingDetail.structureType === structureType ? undefined : structureType;
    const nextList = upsertTreatmentZoneDetail(zoneDetails, {
      ...editingDetail,
      structureType: nextType,
      structures: trimmed || undefined,
    });
    onChangeZoneDetails(nextList);
  };

  const handleSaveDraft = () => {
    commitDraftIfDirty(editingDetail);
  };

  const handleRemoveDetail = (detail: TreatmentZoneDetail) => {
    const key = getZoneDetailKey(detail.zoneId, detail.aspect);
    const nextList = removeTreatmentZoneDetail(zoneDetails, detail.zoneId, detail.aspect);
    onChangeZoneDetails(nextList);
    if (editingKey === key) {
      setEditingKey(null);
    }
  };

  const handleFocusDetailChip = (detail: TreatmentZoneDetail) => {
    commitDraftIfDirty(editingDetail);
    setActiveView(getViewForZoneDetail(detail));
    setEditingKey(getZoneDetailKey(detail.zoneId, detail.aspect));
  };

  const handleClearAll = () => {
    setEditingKey(null);
    onChangeZoneDetails([]);
  };

  return (
    <div
      data-testid="interactive-body-silhouette"
      className="bg-slate-50/80 border border-slate-200 rounded-xl p-3.5 flex flex-col gap-3"
    >
      {/* Header: Title + Sex Toggle */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#18181B]">{title}</p>
          <p className="text-[11px] text-slate-500">
            Elige vista anterior o posterior y toca la zona
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shrink-0">
          {(['Mujer', 'Hombre'] as PatientSex[]).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => onChangeSex(option)}
              className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                sex === option
                  ? 'bg-[#0F766E] text-white'
                  : 'text-slate-600 hover:text-[#18181B]'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive 2-View 2D Silhouette Stage */}
      <div className="relative flex flex-col items-center gap-2 rounded-xl border border-slate-200/90 bg-white p-2.5">
        <SilhouetteViewTabs
          activeView={activeView}
          onChangeView={(nextView) => {
            commitDraftIfDirty(editingDetail);
            setActiveView(nextView);
          }}
          viewHasDetails={viewHasDetails}
          theme="light"
        />

        <div className="relative w-full flex items-center justify-center py-0.5">
          {hoveredZone && (
            <span className="pointer-events-none absolute top-0 left-0 z-10 rounded-md bg-teal-50 border border-teal-200 px-2 py-0.5 text-[10.5px] font-semibold text-[#0F766E]">
              {getSelectableZoneLabel(hoveredZone)}
            </span>
          )}
          <AnatomicalSilhouetteSvg
            sex={sex}
            view={activeView}
            viewDetails={activeViewDetails}
            theme="light"
            mode="kinesiologist"
            selectedDetailKey={editingKey}
            onSelectZoneInView={handleSelectZoneInView}
            onHoverZone={setHoveredZone}
            className="h-[224px] w-auto"
          />
        </div>
      </div>

      {/* Compact Inline Editor for the Selected Zone */}
      {editingDetail && (
        <div
          data-testid="zone-detail-editor"
          className="rounded-xl border border-teal-200 bg-white p-3 space-y-2.5 shadow-2xs"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#18181B] leading-tight">
                {getSelectableZoneLabel(editingDetail.zoneId)}
              </p>
              <p className="text-[10.5px] text-[#0F766E] font-medium mt-0.5">
                {formatDetailViewTag(editingDetail)}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => handleRemoveDetail(editingDetail)}
                aria-label="Quitar zona marcada"
                title="Quitar zona"
                className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  commitDraftIfDirty(editingDetail);
                  setEditingKey(null);
                }}
                aria-label="Cerrar editor de zona"
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1">
            {AFFECTED_STRUCTURE_TYPES.map((typeOption) => {
              const selected = editingDetail.structureType === typeOption;
              return (
                <button
                  key={typeOption}
                  type="button"
                  onClick={() => handleChangeStructureType(typeOption)}
                  className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#0F766E] border-[#0F766E] text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {typeOption}
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="zone-structures-input"
              className="block text-[11px] font-medium text-slate-600"
            >
              Músculo, articulación o estructura afectada
            </label>
            <textarea
              id="zone-structures-input"
              rows={2}
              maxLength={MAX_ZONE_STRUCTURES_LENGTH}
              value={draftStructures}
              onChange={(e) => setDraftStructures(e.target.value)}
              onBlur={handleSaveDraft}
              placeholder="Ej. Gastrocnemio medial y sóleo, ligamento lateral, manguito rotador..."
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50/70 border border-slate-200 rounded-lg text-[#18181B] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E] resize-none"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-slate-400">
                Visible al tocar la luz en la app del paciente
              </span>
              <button
                type="button"
                onClick={() => {
                  handleSaveDraft();
                  setEditingKey(null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0F766E] text-white text-[11px] font-semibold hover:bg-[#115E59] transition-colors cursor-pointer"
              >
                <Check className="w-3 h-3" />
                Listo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Marked Zones Summary List + Clear Action */}
      {zoneDetails.length > 0 ? (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {zoneDetails.map((detail) => {
              const key = getZoneDetailKey(detail.zoneId, detail.aspect);
              const isSelected = editingKey === key;
              const zoneName = getSelectableZoneLabel(detail.zoneId);
              const viewTag = formatDetailViewTag(detail);
              return (
                <div
                  key={key}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] transition-colors ${
                    isSelected
                      ? 'border-[#0F766E] bg-teal-100/80 text-[#0F766E] font-semibold'
                      : 'border-teal-200 bg-teal-50 text-[#0F766E] font-medium hover:bg-teal-100/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleFocusDetailChip(detail)}
                    className="text-left leading-tight cursor-pointer"
                    title={
                      detail.structures
                        ? `${zoneName} (${viewTag}): ${detail.structures}`
                        : `${zoneName} (${viewTag})`
                    }
                  >
                    <span>{zoneName}</span>
                    <span className="text-teal-700/70"> · {viewTag}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveDetail(detail)}
                    aria-label={`Quitar ${zoneName} (${viewTag})`}
                    className="rounded hover:bg-teal-200/70 p-0.5 text-teal-700 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>
              {zoneDetails.length} {zoneDetails.length === 1 ? 'zona activa' : 'zonas activas'}
            </span>
            <button
              type="button"
              onClick={handleClearAll}
              className="font-medium text-slate-500 hover:text-rose-600 transition-colors cursor-pointer"
            >
              Limpiar selección
            </button>
          </div>
        </div>
      ) : (
        <p className="text-[11px] text-slate-500 text-center">
          Sin zonas marcadas. Toca cualquier zona en vista anterior o posterior para iluminarla y describir la estructura afectada.
        </p>
      )}
    </div>
  );
}
