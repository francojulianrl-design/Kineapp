import { useState } from 'react';
import { CalendarCheck2, Dumbbell, LineChart, Stethoscope, User } from 'lucide-react';
import { useClinicalStore } from '../../context/ClinicalStoreContext';
import { BrandLogo } from '../BrandLogo';
import { PatientTodayView } from './PatientTodayView';
import { PatientRoutineView } from './PatientRoutineView';
import { PatientProgressView } from './PatientProgressView';
import { PatientProfileView } from './PatientProfileView';

type PatientTab = 'today' | 'routine' | 'progress' | 'profile';

export function PatientApp() {
  const {
    patients,
    selectedPatientId,
    setSelectedPatientId,
    setRole,
    mode,
    exitToGateway,
    signOutUser,
  } = useClinicalStore();

  const [tab, setTab] = useState<PatientTab>('today');

  const handleSelectTab = (nextTab: PatientTab) => {
    setTab(nextTab);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const currentPatient =
    patients.find((p) => p.id === selectedPatientId) ?? patients[0] ?? null;

  const navTabs: Array<{ id: PatientTab; label: string; icon: typeof CalendarCheck2 }> = [
    { id: 'today', label: 'Hoy', icon: CalendarCheck2 },
    { id: 'routine', label: 'Mi Rutina', icon: Dumbbell },
    { id: 'progress', label: 'Progreso', icon: LineChart },
    { id: 'profile', label: 'Mi Ficha', icon: User },
  ];

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#18181B] flex flex-col pb-20 md:pb-8">
      {/* Clean 3-Zone Top Bar (Compact 52px on mobile to honor <=15% sticky height cap) */}
      <header className="sticky top-0 z-30 h-[52px] md:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-full flex items-center justify-between gap-8">
          <BrandLogo variant="light" size="sm" />

          {/* Desktop 4 clean single-line text nav links */}
          <nav aria-label="Navegación app paciente" className="hidden md:flex items-center gap-7 text-sm font-medium">
            {navTabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => handleSelectTab(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#0F766E] text-[#18181B] font-semibold'
                      : 'border-transparent text-slate-500 hover:text-[#18181B]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* 1 Primary Action: Switch back to connected Kinesiologist version */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setRole('kinesiologist')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#18181B] text-white text-xs font-medium hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Stethoscope className="w-3.5 h-3.5" />
              Versión Kinesiólogo
            </button>
          </div>
        </div>
      </header>

      {/* Workspace sub-bar (Patient Selector in Demo/Multi-Patient Preview + Sync Indicator) */}
      <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-3.5 flex items-center justify-between gap-3">
        {patients.length > 1 ? (
          <div className="flex items-center gap-2 min-w-0 flex-1 max-w-xs sm:max-w-sm">
            <label htmlFor="patient-switcher" className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
              Paciente:
            </label>
            <select
              id="patient-switcher"
              value={currentPatient?.id ?? ''}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              className="w-full min-w-0 truncate px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-[#18181B]"
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName} ({p.accessCode})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <p className="text-xs text-slate-500 truncate">
            Conectado con tu kinesiólogo · {mode === 'cloud' ? 'Sincronización Nube' : 'Demo en vivo'}
          </p>
        )}

        <button
          type="button"
          onClick={() => (mode === 'cloud' ? void signOutUser() : exitToGateway())}
          className="text-xs font-medium text-slate-500 hover:text-[#18181B] transition-colors whitespace-nowrap shrink-0"
        >
          {mode === 'cloud' ? 'Cerrar sesión' : 'Cambiar modo'}
        </button>
      </div>

      {/* Main Patient Viewport */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-7">
        {!currentPatient ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center max-w-lg mx-auto mt-8">
            <h1 className="font-display text-xl font-bold text-[#18181B] mb-2">
              Aún no hay una ficha vinculada
            </h1>
            <p className="text-sm text-slate-600 mb-6">
              Pide a tu kinesiólogo (Franco R López) que registre tu correo electrónico para sincronizar tu plan de ejercicios y seguimiento clínico.
            </p>
            <button
              type="button"
              onClick={() => setRole('kinesiologist')}
              className="px-4 py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-medium hover:bg-[#115E59]"
            >
              Ir al Portal Kinesiólogo
            </button>
          </div>
        ) : tab === 'today' ? (
          <PatientTodayView patient={currentPatient} />
        ) : tab === 'routine' ? (
          <PatientRoutineView patient={currentPatient} />
        ) : tab === 'progress' ? (
          <PatientProgressView patient={currentPatient} />
        ) : (
          <PatientProfileView patient={currentPatient} />
        )}
      </main>

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar (64px height; 52+64=116px <= 14% of 844px viewport) */}
      <nav
        aria-label="Menú inferior paciente"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 items-center"
      >
        {navTabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => handleSelectTab(item.id)}
              className={`h-full flex flex-col items-center justify-center gap-1 transition-colors px-1 ${
                active ? 'text-[#0F766E]' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-medium tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
