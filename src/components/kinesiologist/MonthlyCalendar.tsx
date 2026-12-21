import React, { useMemo, useState } from 'react';
import {
  Building2,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Home,
  Plus,
  Trash2,
  UserRound,
  Video,
  X,
} from 'lucide-react';
import { useClinicalStore } from '../../context/ClinicalStoreContext';
import { BrandLogo } from '../BrandLogo';
import type {
  Appointment,
  AppointmentModality,
  AppointmentSessionType,
  AppointmentStatus,
} from '../../types/clinical';
import {
  buildMonthlyCalendarGrid,
  formatClinicalSaveError,
  formatFullDateEs,
  formatIsoDate,
  formatMonthYearEs,
  validateAppointmentInput,
} from '../../utils/clinicalMath';

interface MonthlyCalendarProps {
  onOpenPatient: (patientId: string) => void;
}

const WEEKDAY_HEADERS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;

const SESSION_TYPES: AppointmentSessionType[] = [
  'Sesión Kinésica',
  'Evaluación',
  'Reevaluación',
  'Control',
];

const MODALITIES: AppointmentModality[] = ['Consulta', 'Domicilio', 'Online'];

const STATUS_OPTIONS: AppointmentStatus[] = [
  'Confirmada',
  'Pendiente',
  'Realizada',
  'Cancelada',
];

type ModalityFilter = 'Todas' | AppointmentModality;

function formatCalendarPatientName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 2) return fullName.trim();
  return `${parts[0]} ${parts[1]}`;
}

function statusTextClass(status: AppointmentStatus): string {
  switch (status) {
    case 'Confirmada':
      return 'text-[#0F766E]';
    case 'Pendiente':
      return 'text-[#B45309]';
    case 'Realizada':
      return 'text-[#15803D]';
    case 'Cancelada':
      return 'text-slate-400';
  }
}

function modalityStyles(modality: AppointmentModality) {
  switch (modality) {
    case 'Domicilio':
      return {
        label: 'Domicilio',
        longLabel: 'A domicilio',
        cellBg: 'bg-amber-50/95 border-amber-200/90',
        cardBg: 'bg-amber-50/45 border-amber-200/80',
        accentText: 'text-[#B45309]',
        mobileBar: 'bg-[#D97706]',
        Icon: Home,
      };
    case 'Online':
      return {
        label: 'Online',
        longLabel: 'Online',
        cellBg: 'bg-slate-100/90 border-slate-200',
        cardBg: 'bg-slate-50/80 border-slate-200',
        accentText: 'text-slate-600',
        mobileBar: 'bg-slate-500',
        Icon: Video,
      };
    case 'Consulta':
    default:
      return {
        label: 'Consulta',
        longLabel: 'En consulta',
        cellBg: 'bg-teal-50/85 border-teal-200/80',
        cardBg: 'bg-teal-50/35 border-teal-200/75',
        accentText: 'text-[#0F766E]',
        mobileBar: 'bg-[#0F766E]',
        Icon: Building2,
      };
  }
}

export function MonthlyCalendar({ onOpenPatient }: MonthlyCalendarProps) {
  const { patients, appointments, addAppointment, updateAppointment, deleteAppointment } =
    useClinicalStore();

  const today = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => formatIsoDate(today), [today]);

  const [viewYear, setViewYear] = useState<number>(() => today.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => today.getMonth());
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [modalityFilter, setModalityFilter] = useState<ModalityFilter>('Todas');

  // Create Appointment Modal state
  const [showModal, setShowModal] = useState(false);
  const [formPatientId, setFormPatientId] = useState<string>('');
  const [formDate, setFormDate] = useState<string>(todayIso);
  const [formTime, setFormTime] = useState<string>('10:00');
  const [formDuration, setFormDuration] = useState<number>(60);
  const [formSessionType, setFormSessionType] = useState<AppointmentSessionType>('Sesión Kinésica');
  const [formModality, setFormModality] = useState<AppointmentModality>('Consulta');
  const [formStatus, setFormStatus] = useState<AppointmentStatus>('Confirmada');
  const [formNotes, setFormNotes] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const cells = useMemo(() => buildMonthlyCalendarGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const filteredAppointments = useMemo(() => {
    if (modalityFilter === 'Todas') return appointments;
    return appointments.filter((a) => a.modality === modalityFilter);
  }, [appointments, modalityFilter]);

  const appointmentsByDate = useMemo(() => {
    const map = new Map<string, Appointment[]>();
    for (const appt of filteredAppointments) {
      const bucket = map.get(appt.date);
      if (bucket) {
        bucket.push(appt);
      } else {
        map.set(appt.date, [appt]);
      }
    }
    for (const [, list] of map) {
      list.sort((a, b) => a.time.localeCompare(b.time));
    }
    return map;
  }, [filteredAppointments]);

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
  const monthActiveAll = useMemo(
    () => appointments.filter((a) => a.date.startsWith(monthPrefix) && a.status !== 'Cancelada'),
    [appointments, monthPrefix],
  );

  const monthConsultaCount = useMemo(
    () => monthActiveAll.filter((a) => a.modality === 'Consulta').length,
    [monthActiveAll],
  );
  const monthDomicilioCount = useMemo(
    () => monthActiveAll.filter((a) => a.modality === 'Domicilio').length,
    [monthActiveAll],
  );
  const monthOnlineCount = useMemo(
    () => monthActiveAll.filter((a) => a.modality === 'Online').length,
    [monthActiveAll],
  );

  const selectedDayAppointments = useMemo(
    () => appointmentsByDate.get(selectedDate) ?? [],
    [appointmentsByDate, selectedDate],
  );

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedDate(todayIso);
  };

  const handleSelectCell = (iso: string, inCurrentMonth: boolean) => {
    setSelectedDate(iso);
    if (!inCurrentMonth) {
      const [y, m] = iso.split('-').map(Number);
      setViewYear(y);
      setViewMonth(m - 1);
    }
  };

  const openScheduleModal = (prefillDate?: string) => {
    setFormPatientId(patients[0]?.id ?? '');
    setFormDate(prefillDate ?? selectedDate);
    setFormTime('10:00');
    setFormDuration(60);
    setFormSessionType('Sesión Kinésica');
    setFormModality(modalityFilter === 'Domicilio' ? 'Domicilio' : modalityFilter === 'Online' ? 'Online' : 'Consulta');
    setFormStatus('Confirmada');
    setFormNotes('');
    setFormError(null);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateAppointmentInput({
      patientId: formPatientId,
      date: formDate,
      time: formTime,
      durationMinutes: Number(formDuration),
      notes: formNotes,
    });
    if (validationError) {
      setFormError(validationError);
      return;
    }

    const patient = patients.find((p) => p.id === formPatientId);
    if (!patient) {
      setFormError('Selecciona un paciente válido.');
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    try {
      await addAppointment({
        patientId: patient.id,
        patientName: patient.fullName,
        patientEmail: patient.patientEmail,
        date: formDate,
        time: formTime,
        durationMinutes: Number(formDuration),
        sessionType: formSessionType,
        modality: formModality,
        status: formStatus,
        notes: formNotes.trim(),
      });

      const [y, m] = formDate.split('-').map(Number);
      setViewYear(y);
      setViewMonth(m - 1);
      setSelectedDate(formDate);
      if (modalityFilter !== 'Todas' && modalityFilter !== formModality) {
        setModalityFilter('Todas');
      }
      setShowModal(false);
    } catch (error) {
      setFormError(
        formatClinicalSaveError(error, 'No se pudo guardar el agendamiento. Intenta nuevamente.'),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Main Monthly Grid + Selected Day Agenda */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_316px] gap-6 items-start">
        {/* Monthly Calendar Card */}
        <section
          aria-label="Calendario mensual de agendamientos"
          className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
        >
          {/* Calendar Toolbar */}
          <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="inline-flex items-center border border-slate-200 rounded-lg bg-white">
                  <button
                    type="button"
                    onClick={goPrevMonth}
                    aria-label="Mes anterior"
                    className="p-2 text-slate-600 hover:text-[#18181B] hover:bg-slate-50 rounded-l-lg transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={goToday}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-[#18181B] hover:bg-slate-50 border-x border-slate-200 transition-colors whitespace-nowrap"
                  >
                    Hoy
                  </button>
                  <button
                    type="button"
                    onClick={goNextMonth}
                    aria-label="Mes siguiente"
                    className="p-2 text-slate-600 hover:text-[#18181B] hover:bg-slate-50 rounded-r-lg transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <h1 className="font-display text-lg sm:text-xl font-bold text-[#18181B] tracking-tight">
                  {formatMonthYearEs(viewYear, viewMonth)}
                </h1>
              </div>

              <button
                type="button"
                onClick={() => openScheduleModal(selectedDate)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F766E] text-white text-xs sm:text-sm font-medium hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Agendar hora
              </button>
            </div>

            {/* Modality Filter & Visual Legend */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div
                role="group"
                aria-label="Filtrar agenda por modalidad"
                className="inline-flex flex-wrap items-center gap-1.5"
              >
                <button
                  type="button"
                  onClick={() => setModalityFilter('Todas')}
                  aria-pressed={modalityFilter === 'Todas'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    modalityFilter === 'Todas'
                      ? 'bg-[#18181B] text-white border-[#18181B]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Todas
                  <span className="font-mono tabular-nums opacity-80">{monthActiveAll.length}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setModalityFilter('Consulta')}
                  aria-pressed={modalityFilter === 'Consulta'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    modalityFilter === 'Consulta'
                      ? 'bg-teal-50 text-[#0F766E] border-[#0F766E]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-teal-50/50'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5 text-[#0F766E]" />
                  Consulta
                  <span className="font-mono tabular-nums text-[#0F766E]">{monthConsultaCount}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setModalityFilter('Domicilio')}
                  aria-pressed={modalityFilter === 'Domicilio'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    modalityFilter === 'Domicilio'
                      ? 'bg-amber-50 text-[#B45309] border-[#B45309]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50/50'
                  }`}
                >
                  <Home className="w-3.5 h-3.5 text-[#B45309]" />
                  Domicilio
                  <span className="font-mono tabular-nums text-[#B45309]">{monthDomicilioCount}</span>
                </button>

                {monthOnlineCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setModalityFilter('Online')}
                    aria-pressed={modalityFilter === 'Online'}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                      modalityFilter === 'Online'
                        ? 'bg-slate-100 text-[#18181B] border-slate-500'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Video className="w-3.5 h-3.5 text-slate-500" />
                    Online
                    <span className="font-mono tabular-nums text-slate-600">{monthOnlineCount}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80">
            {WEEKDAY_HEADERS.map((day) => (
              <div
                key={day}
                className="py-2.5 px-1 sm:px-2.5 text-center sm:text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
            {cells.map((cell) => {
              const dayItems = appointmentsByDate.get(cell.iso) ?? [];
              const activeItems = dayItems.filter((a) => a.status !== 'Cancelada');
              const isToday = cell.iso === todayIso;
              const isSelected = cell.iso === selectedDate;
              const visibleItems = dayItems.slice(0, 3);
              const overflowCount = dayItems.length - visibleItems.length;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => handleSelectCell(cell.iso, cell.inCurrentMonth)}
                  aria-pressed={isSelected}
                  aria-label={`${formatFullDateEs(cell.iso)}, ${activeItems.length} agendamientos`}
                  className={`min-h-[68px] sm:min-h-[126px] p-1.5 sm:p-2 text-left flex flex-col justify-start transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F766E] ${
                    isSelected
                      ? 'bg-teal-50/45 ring-1 ring-inset ring-[#0F766E]'
                      : cell.inCurrentMonth
                      ? 'bg-white hover:bg-slate-50/90'
                      : 'bg-slate-50/40 text-slate-400 hover:bg-slate-50'
                  }`}
                >
                  <div className="w-full flex items-center justify-between gap-1 mb-1 sm:mb-1.5">
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-full font-mono tabular-nums text-xs font-semibold ${
                        isToday
                          ? 'bg-[#18181B] text-white'
                          : isSelected
                          ? 'text-[#0F766E]'
                          : cell.inCurrentMonth
                          ? 'text-[#18181B]'
                          : 'text-slate-400'
                      }`}
                    >
                      {cell.dayNum}
                    </span>

                    {/* Compact mobile appointment count */}
                    {activeItems.length > 0 && (
                      <span className="sm:hidden font-mono tabular-nums text-[10px] font-bold text-[#18181B]">
                        {activeItems.length}
                      </span>
                    )}
                  </div>

                  {/* Desktop two-line legible appointment items differentiated by Consulta / Domicilio */}
                  <div className="hidden sm:flex flex-col gap-1.5 w-full min-w-0">
                    {visibleItems.map((appt) => {
                      const isCanceled = appt.status === 'Cancelada';
                      const style = modalityStyles(appt.modality);
                      const ModIcon = style.Icon;

                      return (
                        <div
                          key={appt.id}
                          title={`${appt.time} · ${appt.patientName} · ${style.longLabel} (${appt.sessionType})`}
                          className={`rounded-md border px-1.5 py-1 transition-colors ${style.cellBg} ${
                            isCanceled ? 'opacity-50 line-through' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`font-mono tabular-nums text-[10px] font-bold leading-none ${style.accentText}`}
                            >
                              {appt.time}
                            </span>
                            <span
                              className={`inline-flex items-center gap-0.5 text-[10px] font-medium leading-none ${style.accentText}`}
                            >
                              <ModIcon className="w-2.5 h-2.5 shrink-0" />
                              <span className="hidden 2xl:inline">{style.label}</span>
                            </span>
                          </div>
                          <p className="text-[11px] font-semibold text-[#18181B] leading-snug mt-0.5 break-words line-clamp-2">
                            {formatCalendarPatientName(appt.patientName)}
                          </p>
                        </div>
                      );
                    })}
                    {overflowCount > 0 && (
                      <span className="text-[11px] font-medium text-slate-500 px-1">
                        +{overflowCount} más
                      </span>
                    )}
                  </div>

                  {/* Mobile color-coded modality bars (teal = Consulta, amber = Domicilio) */}
                  {activeItems.length > 0 && (
                    <div className="sm:hidden mt-auto w-full flex gap-0.5 pt-1" aria-hidden="true">
                      {activeItems.slice(0, 3).map((appt) => {
                        const style = modalityStyles(appt.modality);
                        return (
                          <span
                            key={appt.id}
                            className={`h-1.5 flex-1 rounded-full ${style.mobileBar}`}
                          />
                        );
                      })}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Selected Day Agenda Side Panel */}
        <aside
          aria-label="Agenda del día seleccionado"
          className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col gap-4"
        >
          <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-slate-200">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                {selectedDate === todayIso ? 'Agenda de hoy' : 'Día seleccionado'}
              </p>
              <h2 className="font-display text-base font-bold text-[#18181B] mt-0.5">
                {formatFullDateEs(selectedDate)}
              </h2>
              <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                {selectedDayAppointments.length === 0
                  ? 'Sin horas agendadas'
                  : `${selectedDayAppointments.length} ${
                      selectedDayAppointments.length === 1 ? 'agendamiento' : 'agendamientos'
                    }`}
              </p>
            </div>

            <button
              type="button"
              onClick={() => openScheduleModal(selectedDate)}
              aria-label={`Agendar hora para ${formatFullDateEs(selectedDate)}`}
              className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:text-[#0F766E] hover:border-[#0F766E] transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {selectedDayAppointments.length === 0 ? (
            <div className="py-8 text-center space-y-3">
              <CalendarIcon className="w-8 h-8 text-slate-300 mx-auto" />
              <div>
                <p className="text-sm font-medium text-[#18181B]">
                  {modalityFilter === 'Todas'
                    ? 'Día libre'
                    : `Sin citas en ${modalityFilter.toLowerCase()}`}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  No hay sesiones agendadas para esta fecha.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openScheduleModal(selectedDate)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-[#18181B] hover:bg-slate-50 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Agendar este día
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {selectedDayAppointments.map((appt) => {
                const isCanceled = appt.status === 'Cancelada';
                const style = modalityStyles(appt.modality);
                const ModIcon = style.Icon;

                return (
                  <article
                    key={appt.id}
                    className={`p-3.5 rounded-xl border space-y-2.5 ${style.cardBg} ${
                      isCanceled ? 'opacity-65' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-mono tabular-nums text-xs">
                        <Clock className={`w-3.5 h-3.5 ${style.accentText}`} />
                        <span className="font-bold text-[#18181B]">{appt.time}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500">{appt.durationMinutes} min</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void deleteAppointment(appt.id)}
                        aria-label={`Eliminar cita de ${appt.patientName} a las ${appt.time}`}
                        className="p-1 text-slate-400 hover:text-[#B91C1C] rounded transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div>
                      <p
                        className={`text-sm font-semibold text-[#18181B] leading-snug ${
                          isCanceled ? 'line-through' : ''
                        }`}
                      >
                        {appt.patientName}
                      </p>
                      <p className="text-xs text-slate-600 mt-1 flex items-center gap-1.5 flex-wrap">
                        <span className={`inline-flex items-center gap-1 font-semibold ${style.accentText}`}>
                          <ModIcon className="w-3.5 h-3.5 shrink-0" />
                          {style.longLabel}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span>{appt.sessionType}</span>
                      </p>
                      {appt.notes && (
                        <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                          {appt.notes}
                        </p>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-slate-200/80 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <select
                          aria-label={`Estado de la cita de ${appt.patientName} a las ${appt.time}`}
                          value={appt.status}
                          onChange={(e) =>
                            void updateAppointment(appt.id, {
                              status: e.target.value as AppointmentStatus,
                            })
                          }
                          className={`text-xs font-medium bg-white border border-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-[#0F766E] ${statusTextClass(
                            appt.status,
                          )}`}
                        >
                          {STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st} className="text-[#18181B]">
                              {st}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => onOpenPatient(appt.patientId)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:text-[#115E59] whitespace-nowrap shrink-0"
                        >
                          <UserRound className="w-3.5 h-3.5" />
                          Abrir ficha
                        </button>
                      </div>

                      {!isCanceled && (
                        <button
                          type="button"
                          onClick={() =>
                            void updateAppointment(appt.id, {
                              status: appt.status === 'Realizada' ? 'Confirmada' : 'Realizada',
                            })
                          }
                          className={`w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                            appt.status === 'Realizada'
                              ? 'bg-white border border-emerald-600 text-[#15803D] hover:bg-emerald-50'
                              : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
                          }`}
                        >
                          <BrandLogo
                            variant={appt.status === 'Realizada' ? 'light' : 'dark'}
                            size="btn"
                            showWordmark={false}
                          />
                          {appt.status === 'Realizada' ? 'Sesión completada' : 'Marcar completada'}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </aside>
      </div>

      {/* Schedule Appointment Modal */}
      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="schedule-modal-title"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white w-full max-w-lg rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2
                id="schedule-modal-title"
                className="font-display text-base font-bold text-[#18181B]"
              >
                Nuevo agendamiento
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Cerrar formulario de agendamiento"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#B91C1C]"
                >
                  {formError}
                </div>
              )}

              <div>
                <label
                  htmlFor="appt-patient"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Paciente
                </label>
                {patients.length === 0 ? (
                  <p className="text-xs text-slate-500 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    Primero registra al menos un paciente desde "Nuevo Paciente".
                  </p>
                ) : (
                  <select
                    id="appt-patient"
                    value={formPatientId}
                    onChange={(e) => setFormPatientId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-[#18181B]"
                  >
                    <option value="">Selecciona un paciente...</option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.fullName} · {p.healthInsurance}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="appt-date"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Fecha
                  </label>
                  <input
                    id="appt-date"
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="appt-time"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Hora
                  </label>
                  <input
                    id="appt-time"
                    type="time"
                    value={formTime}
                    onChange={(e) => setFormTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="appt-duration"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Duración
                  </label>
                  <select
                    id="appt-duration"
                    value={formDuration}
                    onChange={(e) => setFormDuration(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono tabular-nums"
                  >
                    <option value={30}>30 min</option>
                    <option value={45}>45 min</option>
                    <option value={60}>60 min</option>
                    <option value={90}>90 min</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="appt-type"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Tipo
                  </label>
                  <select
                    id="appt-type"
                    value={formSessionType}
                    onChange={(e) => setFormSessionType(e.target.value as AppointmentSessionType)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {SESSION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="appt-modality"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Modalidad
                  </label>
                  <select
                    id="appt-modality"
                    value={formModality}
                    onChange={(e) => setFormModality(e.target.value as AppointmentModality)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {MODALITIES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="appt-status"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Estado
                  </label>
                  <select
                    id="appt-status"
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as AppointmentStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Confirmada">Confirmada</option>
                    <option value="Pendiente">Pendiente</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="appt-notes"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Notas clínicas de la cita (opcional)
                </label>
                <textarea
                  id="appt-notes"
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Ej. Evaluar ROM flexión y progresión de carga en gimnasio."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || patients.length === 0}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] transition-colors disabled:opacity-50"
                >
                  <BrandLogo variant="dark" size="btn" showWordmark={false} />
                  {isSubmitting ? 'Guardando...' : 'Guardar agendamiento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
