import React from 'react';
import { Clock, Moon, Sun, Sunrise } from 'lucide-react';
import type { RoutineTimeOfDay } from '../../types/clinical';

interface RoutineTimeOfDayBadgeProps {
  timeOfDay?: RoutineTimeOfDay;
  compact?: boolean;
  showLibre?: boolean;
}

export function getRoutineTimeOfDayMeta(timeOfDay?: RoutineTimeOfDay): {
  label: string;
  shortLabel: string;
  chipClass: string;
  iconClass: string;
} {
  switch (timeOfDay) {
    case 'Mañana':
      return {
        label: 'Mañana',
        shortLabel: 'AM',
        chipClass: 'bg-amber-50 text-[#B45309] border-amber-200/90',
        iconClass: 'text-[#D97706]',
      };
    case 'Tarde':
      return {
        label: 'Tarde',
        shortLabel: 'PM',
        chipClass: 'bg-sky-50 text-[#0369A1] border-sky-200/90',
        iconClass: 'text-[#0284C7]',
      };
    case 'Noche':
      return {
        label: 'Noche',
        shortLabel: 'Noche',
        chipClass: 'bg-indigo-50 text-[#3730A3] border-indigo-200/90',
        iconClass: 'text-[#4F46E5]',
      };
    default:
      return {
        label: 'Cualquier hora',
        shortLabel: 'Libre',
        chipClass: 'bg-slate-100 text-slate-600 border-slate-200',
        iconClass: 'text-slate-500',
      };
  }
}

export function RoutineTimeOfDayIcon({
  timeOfDay,
  className = 'w-3 h-3',
}: {
  timeOfDay?: RoutineTimeOfDay;
  className?: string;
}) {
  switch (timeOfDay) {
    case 'Mañana':
      return <Sunrise className={className} />;
    case 'Tarde':
      return <Sun className={className} />;
    case 'Noche':
      return <Moon className={className} />;
    default:
      return <Clock className={className} />;
  }
}

export function RoutineTimeOfDayBadge({
  timeOfDay,
  compact = false,
  showLibre = false,
}: RoutineTimeOfDayBadgeProps) {
  if (!timeOfDay || (timeOfDay === 'Libre' && !showLibre)) {
    return null;
  }

  const meta = getRoutineTimeOfDayMeta(timeOfDay);

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border font-semibold ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      } ${meta.chipClass}`}
    >
      <RoutineTimeOfDayIcon
        timeOfDay={timeOfDay}
        className={compact ? 'w-2.5 h-2.5 shrink-0' : 'w-3 h-3 shrink-0'}
      />
      <span>{meta.label}</span>
    </span>
  );
}
