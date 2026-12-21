import React, { useId, useState } from 'react';
import { Droplets, Flame } from 'lucide-react';
import type { DailyCheckIn, PatientSex, SelectableZoneId } from '../../types/clinical';
import {
  DEFAULT_WATER_GOAL_ML,
  SELECTABLE_ZONES,
  describeHydrationStatus,
  describeRpeLevel,
  describeWellnessStatus,
  formatLitersEs,
  getSelectableZoneLabel,
  type SessionInternalLoadSummary,
} from '../../utils/clinicalMath';
import { BrandLogo } from '../BrandLogo';

interface HighlightSpot {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  hitRx: number;
  hitRy: number;
  rotateDeg?: number;
  dotR?: number;
}

const MALE_BODY_PATH = [
  // Neck & Left Shoulder (Patient's Right — anatomical front view)
  'M 82 46',
  'L 81 56',
  'C 72 59, 60 62, 51 68',
  'C 46 72, 44 80, 42 96',
  'C 40 112, 37 126, 35 138',
  'C 33 152, 29 166, 28 176',
  'C 25 184, 24 192, 28 196',
  'C 31 198, 35 194, 37 184',
  'C 40 170, 44 152, 48 134',
  'C 51 120, 54 106, 58 94',
  // Left Torso, Waist & Hip
  'C 59 112, 62 128, 64 144',
  'C 64 154, 61 164, 60 176',
  // Left Leg (Patient's Right)
  'C 59 196, 61 218, 65 242',
  'C 63 262, 62 282, 67 306',
  'C 66 314, 59 320, 60 324',
  'C 62 327, 74 326, 77 321',
  'C 78 314, 77 308, 78 302',
  'C 80 282, 81 262, 80 242',
  'C 83 220, 86 198, 90 182',
  // Right Leg (Patient's Left — mirrored across x = 90)
  'C 94 198, 97 220, 100 242',
  'C 99 262, 100 282, 102 302',
  'C 103 308, 102 314, 103 321',
  'C 106 326, 118 327, 120 324',
  'C 121 320, 114 314, 113 306',
  'C 118 282, 117 262, 115 242',
  'C 119 218, 121 196, 120 176',
  // Right Hip, Waist & Torso
  'C 119 164, 116 154, 116 144',
  'C 118 128, 121 112, 122 94',
  // Right Arm (Patient's Left)
  'C 126 106, 129 120, 132 134',
  'C 136 152, 140 170, 143 184',
  'C 145 194, 149 198, 152 196',
  'C 156 192, 155 184, 152 176',
  'C 151 166, 147 152, 145 138',
  'C 143 126, 140 112, 138 96',
  'C 136 80, 134 72, 129 68',
  'C 120 62, 108 59, 99 56',
  'L 98 46',
  'Z',
].join(' ');

const FEMALE_BODY_PATH = [
  // Neck & Left Shoulder (Patient's Right — anatomical front view)
  'M 84 46',
  'L 83 57',
  'C 75 60, 64 64, 58 70',
  'C 53 75, 51 84, 49 98',
  'C 47 112, 44 125, 42 137',
  'C 40 150, 37 164, 36 174',
  'C 33 182, 33 190, 36 193',
  'C 39 195, 43 191, 44 182',
  'C 47 168, 51 151, 54 134',
  'C 57 120, 60 107, 63 95',
  // Contoured Bust, Waist & Natural Hip Curve
  'C 64 109, 69 124, 69 139',
  'C 69 149, 59 160, 58 175',
  // Left Leg (Patient's Right)
  'C 57 195, 61 218, 66 242',
  'C 65 262, 65 282, 69 306',
  'C 68 314, 62 320, 63 324',
  'C 65 327, 75 326, 78 321',
  'C 79 314, 78 308, 79 302',
  'C 81 282, 81 262, 80 242',
  'C 83 220, 86 199, 90 185',
  // Right Leg (Patient's Left — mirrored across x = 90)
  'C 94 199, 97 220, 100 242',
  'C 99 262, 99 282, 101 302',
  'C 102 308, 101 314, 102 321',
  'C 105 326, 115 327, 117 324',
  'C 118 320, 112 314, 111 306',
  'C 115 282, 115 262, 114 242',
  'C 119 218, 123 195, 122 175',
  // Right Hip, Contoured Waist & Bust
  'C 121 160, 111 149, 111 139',
  'C 111 124, 116 109, 117 95',
  // Right Arm (Patient's Left)
  'C 120 107, 123 120, 126 134',
  'C 129 151, 133 168, 136 182',
  'C 137 191, 141 195, 144 193',
  'C 147 190, 147 182, 144 174',
  'C 143 164, 140 150, 138 137',
  'C 136 125, 133 112, 131 98',
  'C 129 84, 127 75, 122 70',
  'C 116 64, 105 60, 97 57',
  'L 96 46',
  'Z',
].join(' ');

function getSelectableZoneSpot(zoneId: SelectableZoneId, sex: PatientSex): HighlightSpot {
  const isMale = sex === 'Hombre';
  const shoulderX = isMale ? 53 : 60;
  const upperArmX = isMale ? 46 : 53;
  const elbowX = isMale ? 41 : 48;
  const forearmX = isMale ? 36 : 43;
  const wristX = isMale ? 32 : 40;
  const handX = isMale ? 30 : 38;
  const hipX = isMale ? 71 : 70;
  const thighX = 73;
  const kneeX = 72.5;
  const calfX = isMale ? 72 : 73;
  const ankleX = isMale ? 72.5 : 74;
  const footX = isMale ? 69 : 71;

  switch (zoneId) {
    case 'cabeza':
      return { cx: 90, cy: 29, rx: 13.5, ry: 15.5, hitRx: 14, hitRy: 15, dotR: 3.2 };
    case 'cervical':
      return { cx: 90, cy: 53, rx: 13.5, ry: 8.5, hitRx: 14, hitRy: 8, dotR: 2.8 };
    case 'espalda-alta':
      return { cx: 90, cy: 94, rx: 28, ry: 22, hitRx: 25, hitRy: 21, dotR: 3.4 };
    case 'lumbar':
      return { cx: 90, cy: 140, rx: 25, ry: 17, hitRx: 24, hitRy: 16.5, dotR: 3.4 };
    case 'hombro-der':
      return { cx: shoulderX, cy: 75, rx: 13, ry: 12, hitRx: 11.5, hitRy: 11, dotR: 3 };
    case 'hombro-izq':
      return { cx: 180 - shoulderX, cy: 75, rx: 13, ry: 12, hitRx: 11.5, hitRy: 11, dotR: 3 };
    case 'brazo-der':
      return {
        cx: upperArmX,
        cy: 105,
        rx: 9.5,
        ry: 15,
        hitRx: 9.5,
        hitRy: 13.5,
        rotateDeg: 11,
        dotR: 2.8,
      };
    case 'brazo-izq':
      return {
        cx: 180 - upperArmX,
        cy: 105,
        rx: 9.5,
        ry: 15,
        hitRx: 9.5,
        hitRy: 13.5,
        rotateDeg: -11,
        dotR: 2.8,
      };
    case 'codo-der':
      return { cx: elbowX, cy: 132, rx: 9, ry: 9, hitRx: 9.5, hitRy: 8.5, dotR: 2.8 };
    case 'codo-izq':
      return { cx: 180 - elbowX, cy: 132, rx: 9, ry: 9, hitRx: 9.5, hitRy: 8.5, dotR: 2.8 };
    case 'antebrazo-der':
      return {
        cx: forearmX,
        cy: 155,
        rx: 8,
        ry: 12.5,
        hitRx: 9,
        hitRy: 11.5,
        rotateDeg: 13,
        dotR: 2.6,
      };
    case 'antebrazo-izq':
      return {
        cx: 180 - forearmX,
        cy: 155,
        rx: 8,
        ry: 12.5,
        hitRx: 9,
        hitRy: 11.5,
        rotateDeg: -13,
        dotR: 2.6,
      };
    case 'muneca-der':
      return { cx: wristX, cy: 175, rx: 7.5, ry: 6.5, hitRx: 8.5, hitRy: 6.2, dotR: 2.5 };
    case 'muneca-izq':
      return { cx: 180 - wristX, cy: 175, rx: 7.5, ry: 6.5, hitRx: 8.5, hitRy: 6.2, dotR: 2.5 };
    case 'mano-der':
      return { cx: handX, cy: 191, rx: 8, ry: 9.5, hitRx: 9.5, hitRy: 9, dotR: 2.6 };
    case 'mano-izq':
      return { cx: 180 - handX, cy: 191, rx: 8, ry: 9.5, hitRx: 9.5, hitRy: 9, dotR: 2.6 };
    case 'cadera-der':
      return { cx: hipX, cy: 170, rx: 14.5, ry: 13, hitRx: 14, hitRy: 12.5, dotR: 3.2 };
    case 'cadera-izq':
      return { cx: 180 - hipX, cy: 170, rx: 14.5, ry: 13, hitRx: 14, hitRy: 12.5, dotR: 3.2 };
    case 'muslo-der':
      return {
        cx: thighX,
        cy: 208,
        rx: 13.5,
        ry: 21,
        hitRx: 13.5,
        hitRy: 19.5,
        rotateDeg: -4,
        dotR: 3.2,
      };
    case 'muslo-izq':
      return {
        cx: 180 - thighX,
        cy: 208,
        rx: 13.5,
        ry: 21,
        hitRx: 13.5,
        hitRy: 19.5,
        rotateDeg: 4,
        dotR: 3.2,
      };
    case 'rodilla-der':
      return { cx: kneeX, cy: 243, rx: 11.5, ry: 11.5, hitRx: 12, hitRy: 11, dotR: 3 };
    case 'rodilla-izq':
      return { cx: 180 - kneeX, cy: 243, rx: 11.5, ry: 11.5, hitRx: 12, hitRy: 11, dotR: 3 };
    case 'pantorrilla-der':
      return { cx: calfX, cy: 276, rx: 11, ry: 19, hitRx: 11.5, hitRy: 18, dotR: 3 };
    case 'pantorrilla-izq':
      return { cx: 180 - calfX, cy: 276, rx: 11, ry: 19, hitRx: 11.5, hitRy: 18, dotR: 3 };
    case 'tobillo-der':
      return { cx: ankleX, cy: 305, rx: 9, ry: 7.5, hitRx: 10, hitRy: 7.2, dotR: 2.6 };
    case 'tobillo-izq':
      return { cx: 180 - ankleX, cy: 305, rx: 9, ry: 7.5, hitRx: 10, hitRy: 7.2, dotR: 2.6 };
    case 'pie-der':
      return { cx: footX, cy: 322, rx: 12, ry: 7, hitRx: 12.5, hitRy: 8, dotR: 2.6 };
    case 'pie-izq':
      return { cx: 180 - footX, cy: 322, rx: 12, ry: 7, hitRx: 12.5, hitRy: 8, dotR: 2.6 };
  }
}

interface BodySilhouetteFigureProps {
  sex: PatientSex;
  activeZones: SelectableZoneId[];
  ariaLabel: string;
  interactive?: boolean;
  hoveredZone?: SelectableZoneId | null;
  onToggleZone?: (zoneId: SelectableZoneId) => void;
  onHoverZone?: (zoneId: SelectableZoneId | null) => void;
}

function BodySilhouetteFigure({
  sex,
  activeZones,
  ariaLabel,
  interactive = false,
  hoveredZone = null,
  onToggleZone,
  onHoverZone,
}: BodySilhouetteFigureProps) {
  const uid = useId();
  const clipId = `body-clip-${uid}`;
  const glowId = `zone-glow-${uid}`;
  const isMale = sex === 'Hombre';
  const bodyPath = isMale ? MALE_BODY_PATH : FEMALE_BODY_PATH;
  const activeSet = new Set(activeZones);

  return (
    <svg
      viewBox="0 0 180 340"
      className="w-full h-full overflow-visible select-none"
      role={interactive ? 'group' : 'img'}
      aria-label={ariaLabel}
    >
      <defs>
        <clipPath id={clipId}>
          <ellipse cx="90" cy="29" rx={isMale ? 12.5 : 11.5} ry="15" />
          <path d={bodyPath} />
        </clipPath>
        <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#5EEAD4" stopOpacity="0.95" />
          <stop offset="42%" stopColor="#2DD4BF" stopOpacity="0.62" />
          <stop offset="78%" stopColor="#0F766E" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#0F766E" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Subtle Clinical Axis Reference */}
      <line
        x1="90"
        y1="52"
        x2="90"
        y2="178"
        stroke="rgba(255,255,255,0.08)"
        strokeWidth="1"
        strokeDasharray="2 3"
      />

      {/* Head & Body Base Silhouette */}
      <ellipse
        cx="90"
        cy="29"
        rx={isMale ? 12.5 : 11.5}
        ry="15"
        fill="rgba(255,255,255,0.09)"
        stroke="rgba(255,255,255,0.4)"
        strokeWidth="1.5"
      />
      <path
        d={bodyPath}
        fill="rgba(255,255,255,0.09)"
        stroke="rgba(255,255,255,0.4)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />

      {/* Subtle Anatomical Joint Landmarks */}
      <path
        d={isMale ? 'M 66 70 Q 90 75 114 70' : 'M 70 72 Q 90 77 110 72'}
        fill="none"
        stroke="rgba(255,255,255,0.1)"
        strokeWidth="1"
      />
      <path
        d="M 68 242 Q 73 246 78 242 M 102 242 Q 107 246 112 242"
        fill="none"
        stroke="rgba(255,255,255,0.12)"
        strokeWidth="1"
      />

      {/* Illuminated Treatment Zones Clipped to Anatomy */}
      <g clipPath={`url(#${clipId})`} pointerEvents="none">
        {activeZones.map((zoneId) => {
          const spot = getSelectableZoneSpot(zoneId, sex);
          const transform = spot.rotateDeg
            ? `rotate(${spot.rotateDeg} ${spot.cx} ${spot.cy})`
            : undefined;
          return (
            <ellipse
              key={`glow-${zoneId}`}
              cx={spot.cx}
              cy={spot.cy}
              rx={spot.rx * 1.38}
              ry={spot.ry * 1.38}
              transform={transform}
              fill={`url(#${glowId})`}
            />
          );
        })}

        {/* Hover preview illumination clipped cleanly inside the body contour */}
        {interactive && hoveredZone && !activeSet.has(hoveredZone) && (() => {
          const spot = getSelectableZoneSpot(hoveredZone, sex);
          const transform = spot.rotateDeg
            ? `rotate(${spot.rotateDeg} ${spot.cx} ${spot.cy})`
            : undefined;
          return (
            <ellipse
              cx={spot.cx}
              cy={spot.cy}
              rx={spot.rx * 1.15}
              ry={spot.ry * 1.15}
              transform={transform}
              fill="rgba(94,234,212,0.28)"
            />
          );
        })()}
      </g>

      {/* Read-Only Active Markers (Patient App) */}
      {!interactive &&
        activeZones.map((zoneId) => {
          const spot = getSelectableZoneSpot(zoneId, sex);
          const transform = spot.rotateDeg
            ? `rotate(${spot.rotateDeg} ${spot.cx} ${spot.cy})`
            : undefined;
          return (
            <g key={`marker-${zoneId}`} pointerEvents="none">
              <ellipse
                cx={spot.cx}
                cy={spot.cy}
                rx={spot.rx * 0.78}
                ry={spot.ry * 0.78}
                transform={transform}
                fill="rgba(45,212,191,0.2)"
                stroke="#2DD4BF"
                strokeWidth="1.35"
              />
              <circle
                cx={spot.cx}
                cy={spot.cy}
                r={spot.dotR ?? 3}
                fill="#CCFBF1"
                stroke="#0F766E"
                strokeWidth="1.4"
              />
            </g>
          );
        })}

      {/* Interactive Selectable Full-Body Regions (Kinesiologist Dossier & Registration) */}
      {interactive &&
        SELECTABLE_ZONES.map((zone) => {
          const spot = getSelectableZoneSpot(zone.id, sex);
          const isActive = activeSet.has(zone.id);
          const isHovered = hoveredZone === zone.id;
          const transform = spot.rotateDeg
            ? `rotate(${spot.rotateDeg} ${spot.cx} ${spot.cy})`
            : undefined;

          return (
            <g
              key={`hotspot-${zone.id}`}
              role="button"
              tabIndex={0}
              aria-pressed={isActive}
              aria-label={zone.label}
              data-testid={`silhouette-zone-${zone.id}`}
              data-active={isActive ? 'true' : 'false'}
              onClick={() => onToggleZone?.(zone.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onToggleZone?.(zone.id);
                }
              }}
              onMouseEnter={() => onHoverZone?.(zone.id)}
              onMouseLeave={() => onHoverZone?.(null)}
              onFocus={() => onHoverZone?.(zone.id)}
              onBlur={() => onHoverZone?.(null)}
              className="cursor-pointer focus:outline-none"
            >
              <title>{zone.label}</title>

              {/* Anatomically shaped non-overlapping hit area */}
              <ellipse
                cx={spot.cx}
                cy={spot.cy}
                rx={spot.hitRx}
                ry={spot.hitRy}
                transform={transform}
                fill="transparent"
              />

              {isActive ? (
                <>
                  <ellipse
                    cx={spot.cx}
                    cy={spot.cy}
                    rx={spot.rx * 0.78}
                    ry={spot.ry * 0.78}
                    transform={transform}
                    fill={isHovered ? 'rgba(94,234,212,0.32)' : 'rgba(45,212,191,0.2)'}
                    stroke={isHovered ? '#99F6E4' : '#2DD4BF'}
                    strokeWidth={isHovered ? '1.7' : '1.35'}
                  />
                  <circle
                    cx={spot.cx}
                    cy={spot.cy}
                    r={spot.dotR ?? 3}
                    fill="#CCFBF1"
                    stroke="#0F766E"
                    strokeWidth="1.4"
                  />
                </>
              ) : isHovered ? (
                <>
                  <ellipse
                    cx={spot.cx}
                    cy={spot.cy}
                    rx={spot.rx * 0.76}
                    ry={spot.ry * 0.76}
                    transform={transform}
                    fill="rgba(45,212,191,0.18)"
                    stroke="#5EEAD4"
                    strokeWidth="1.35"
                    strokeDasharray="2.5 2"
                  />
                  <circle cx={spot.cx} cy={spot.cy} r="2.6" fill="#CCFBF1" />
                </>
              ) : (
                <circle
                  cx={spot.cx}
                  cy={spot.cy}
                  r="2.1"
                  fill="rgba(255,255,255,0.42)"
                  stroke="rgba(24,24,27,0.45)"
                  strokeWidth="0.7"
                />
              )}
            </g>
          );
        })}

      {/* Anatomical Orientation Labels (Right / Left) */}
      <text
        x="22"
        y="328"
        fill="rgba(148,163,184,0.65)"
        fontSize="10"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        pointerEvents="none"
      >
        D
      </text>
      <text
        x="151"
        y="328"
        fill="rgba(148,163,184,0.65)"
        fontSize="10"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        pointerEvents="none"
      >
        I
      </text>
    </svg>
  );
}

interface BodySilhouetteCardProps {
  firstName: string;
  sex: PatientSex;
  zoneIds: SelectableZoneId[];
  medicalDiagnosis?: string;
  kinesicDiagnosis: string;
  todayCheckIn?: DailyCheckIn | null;
  waterGoalMl?: number;
  latestInternalLoad?: SessionInternalLoadSummary | null;
}

export function BodySilhouetteCard({
  firstName,
  sex,
  zoneIds,
  medicalDiagnosis,
  kinesicDiagnosis,
  todayCheckIn = null,
  waterGoalMl = DEFAULT_WATER_GOAL_ML,
  latestInternalLoad = null,
}: BodySilhouetteCardProps) {
  const ariaSummary =
    zoneIds.length > 0
      ? `Silueta anatómica con ${zoneIds.length} zona(s) iluminada(s)`
      : 'Silueta anatómica sin zonas iluminadas';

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

  return (
    <div
      data-testid="patient-silhouette-hero"
      data-sex={sex}
      data-zones={zoneIds.join(',')}
      className="bg-[#18181B] text-white rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3 h-full"
    >
      {/* Clean Greeting + Delicate Dark-Surface Brand Crest */}
      <div className="flex items-center justify-between gap-2.5">
        <h1 className="font-display text-xl font-bold tracking-tight text-white">
          Hola, {firstName}
        </h1>
        <BrandLogo
          variant="dark"
          size="xs"
          showWordmark={false}
          className="opacity-75"
        />
      </div>

      {/* Main Middle Split: Stacked Tests on the Left + Larger Anatomical Silhouette on the Right */}
      <div
        data-testid="hero-daily-parameters"
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 flex-1 py-0.5"
      >
        {/* Left: Test Wellness & Perceived Effort (RPE) stacked */}
        <div className="flex flex-col gap-2 min-w-0">
          {/* Test Wellness Parameter */}
          <div
            data-testid="hero-wellness-param"
            className="rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2.5 min-w-0"
          >
            <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
              Test Wellness
            </p>
            {typeof wellnessTotal === 'number' && wellnessStatus ? (
              <div className="mt-1">
                <p className="font-mono tabular-nums text-lg font-bold text-white leading-tight">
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

          {/* Perceived Effort (RPE) + Session Internal Load Parameter */}
          <div
            data-testid="hero-rpe-param"
            className="rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2.5 min-w-0"
          >
            <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
              Esfuerzo RPE
            </p>
            {typeof rpeValue === 'number' && rpeMeta ? (
              <div className="mt-1">
                <p className="font-mono tabular-nums text-lg font-bold text-white leading-tight">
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
                className="mt-1.5 pt-1.5 border-t border-white/10 inline-flex items-center gap-1 font-mono tabular-nums text-[10.5px] font-semibold text-amber-300 truncate max-w-full"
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

        {/* Right: Larger Prominent Anatomical Silhouette */}
        <div className="flex items-center justify-center shrink-0">
          <div className="relative w-[116px] sm:w-[126px] lg:w-[118px] xl:w-[126px] aspect-[180/340] max-h-[214px] sm:max-h-[232px] lg:max-h-[218px] xl:max-h-[232px] flex items-center justify-center">
            <BodySilhouetteFigure
              sex={sex}
              activeZones={zoneIds}
              ariaLabel={ariaSummary}
            />
          </div>
        </div>
      </div>

      {/* Below Tests + Silhouette: Compact Daily Hydration Bar + Signal */}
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
              <span className="text-slate-400 font-normal">/{formatLitersEs(effectiveGoalMl)}</span>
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

interface InteractiveBodySilhouetteCardProps {
  sex: PatientSex;
  activeZones: SelectableZoneId[];
  onChangeSex: (sex: PatientSex) => void;
  onToggleZone: (zoneId: SelectableZoneId) => void;
  onClearZones: () => void;
  title?: string;
  compactHorizontalOnSmall?: boolean;
}

export function InteractiveBodySilhouetteCard({
  sex,
  activeZones,
  onChangeSex,
  onToggleZone,
  onClearZones,
  title = 'Silueta App Paciente',
  compactHorizontalOnSmall = true,
}: InteractiveBodySilhouetteCardProps) {
  const [hoveredZone, setHoveredZone] = useState<SelectableZoneId | null>(null);

  const hoveredLabel = hoveredZone ? getSelectableZoneLabel(hoveredZone) : null;
  const activeLabels = activeZones.map(getSelectableZoneLabel);

  return (
    <div
      data-testid="kine-silhouette-selector"
      data-sex={sex}
      data-zones={activeZones.join(',')}
      className={`bg-[#18181B] text-white rounded-xl p-3.5 flex flex-col gap-2.5 ${
        compactHorizontalOnSmall
          ? 'sm:flex-row sm:items-center sm:gap-5 sm:max-w-[540px] lg:max-w-none lg:flex-col lg:items-stretch lg:gap-2.5'
          : ''
      }`}
    >
      {/* Interactive Full-Body Anatomical Silhouette (28 selectable segments) */}
      <div
        className={`flex flex-col items-center justify-center shrink-0 ${
          compactHorizontalOnSmall ? 'sm:order-1 lg:order-2' : 'order-2'
        }`}
      >
        <div className="relative w-[150px] sm:w-[154px] aspect-[180/340] max-h-[282px] flex items-center justify-center">
          <BodySilhouetteFigure
            sex={sex}
            activeZones={activeZones}
            interactive
            hoveredZone={hoveredZone}
            onToggleZone={onToggleZone}
            onHoverZone={setHoveredZone}
            ariaLabel="Selector interactivo de silueta anatómica de cuerpo completo. Toca cualquier parte del cuerpo para iluminarla."
          />
        </div>

        <p
          data-testid="silhouette-hover-label"
          className={`text-[11px] text-center mt-1 leading-tight min-h-[16px] transition-colors ${
            hoveredLabel ? 'text-teal-300 font-semibold' : 'text-slate-400'
          }`}
        >
          {hoveredLabel ?? 'Toca cualquier parte del cuerpo'}
        </p>
      </div>

      {/* Header + Sex Switcher + Selected Summary & Clear Action */}
      <div
        className={`flex flex-col justify-between gap-2.5 min-w-0 flex-1 ${
          compactHorizontalOnSmall ? 'sm:order-2 lg:contents' : 'contents'
        }`}
      >
        <div
          className={`flex items-start justify-between gap-2 ${
            compactHorizontalOnSmall ? 'lg:order-1' : 'order-1'
          }`}
        >
          <div className="min-w-0">
            <h2 className="font-display text-[13px] font-semibold text-white leading-tight">
              {title}
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
              Cuerpo completo (28 zonas).
            </p>
          </div>

          <div
            role="group"
            aria-label="Seleccionar silueta por sexo"
            className="inline-flex items-center gap-0.5 p-0.5 bg-white/10 rounded-lg shrink-0"
          >
            {(['Mujer', 'Hombre'] as const).map((option) => {
              const selected = sex === option;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onChangeSex(option)}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    selected
                      ? 'bg-teal-400 text-[#18181B] font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {option}
                </button>
              );
            })}
          </div>
        </div>

        {activeZones.length > 0 && (
          <div
            className={`pt-2 border-t border-white/10 space-y-1.5 ${
              compactHorizontalOnSmall ? 'lg:order-3' : 'order-3'
            }`}
          >
            <p
              data-testid="silhouette-selected-summary"
              className="text-[11px] text-slate-200 leading-snug"
            >
              {activeLabels.join(' · ')}
            </p>
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={onClearZones}
                className="text-[11px] font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                Limpiar selección
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
