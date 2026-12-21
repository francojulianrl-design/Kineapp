import { useState } from 'react';
import { CalendarCheck2, Dumbbell, LineChart, LogOut, Stethoscope, User } from 'lucide-react';
import { useClinicalStore } from '../../context/ClinicalStoreContext';
import { BrandLogo } from '../BrandLogo';
import { PWAInstallButton } from '../shared/PWAInstallButton';
import { PatientTodayView } from './PatientTodayView';
import { PatientRoutineView } from './PatientRoutineView';
import { PatientProgressView } from './PatientProgressView';
import { PatientProfileView } from './PatientProfileView';

type PatientTab = 'today' | 'routine' | 'progress' | 'profile';

const FOOTER_TAGLINE_BY_TAB: Record<PatientTab, string> = {
  today: 'Kinesiología & Rehabilitación',
  routine: 'Intensidad & Alto Rendimiento',
  progress: 'Constancia & Evolución',
  profile: 'Integral & Personal',
};

export function PatientApp() {
  const {
    patients,
    selectedPatientId,
    setSelectedPatientId,
    setRole,
    canSwitchRole,
    isCodeLinkedSession,
    user,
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
      {/* Clean 3-Zone Top Bar (Compact 52px on mobile) */}
      <header className="sticky top-0 z-30 h-[52px] md:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-full flex items-center justify-between gap-3 sm:gap-6">
          <BrandLogo variant="light" size="md" label="MyKine" />

          {/* Desktop 4 clean single-line text nav links */}
          <nav
            aria-label="Navegación app paciente"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {navTabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => handleSelectTab(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

          {/* Header Right Actions: Install PWA + Kinesiologist Toggle or Sign Out */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="compact" />
            {canSwitchRole ? (
              <button
                type="button"
                onClick={() => setRole('kinesiologist')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg bg-[#18181B] text-white text-xs font-medium hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Stethoscope className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Versión Kinesiólogo</span>
                <span className="sm:hidden">Kine</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signOutUser()}
                aria-label="Cerrar sesión"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#18181B] hover:bg-slate-50 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Cerrar sesión</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Workspace sub-bar (Patient Selector when Kinesiologist previews multiple patients) */}
      {(canSwitchRole || patients.length > 1) && (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-3.5 flex items-center justify-between gap-3">
          {patients.length > 1 ? (
            <div className="flex items-center gap-2 min-w-0 flex-1 max-w-xs sm:max-w-sm">
              <label
                htmlFor="patient-switcher"
                className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0"
              >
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
              Vista paciente · Sincronizado con tu consulta
            </p>
          )}

          <button
            type="button"
            onClick={() => void signOutUser()}
            className="text-xs font-medium text-slate-500 hover:text-[#18181B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cerrar sesión
          </button>
        </div>
      )}

      {/* Main Patient Viewport */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-7">
        {!currentPatient ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 text-center max-w-lg mx-auto mt-8 flex flex-col items-center">
            <BrandLogo variant="light" size="lg" showWordmark={false} className="mb-4" />
            <h1 className="font-display text-xl font-bold text-[#18181B] mb-2">
              Aún no hay una ficha vinculada
            </h1>
            <p className="text-sm text-slate-600 mb-4 leading-relaxed">
              Pide a tu kinesiólogo (Franco R López) que registre tu correo electrónico en tu ficha o te entregue tu código de acceso para ingresar con tu RUT.
            </p>
            {user?.email && (
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 mb-6 font-mono">
                {user.email}
              </p>
            )}
            {canSwitchRole ? (
              <button
                type="button"
                onClick={() => setRole('kinesiologist')}
                className="px-4 py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-medium hover:bg-[#115E59] cursor-pointer"
              >
                Ir al Portal Kinesiólogo
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#18181B] text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Cerrar sesión
              </button>
            )}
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

      {/* Delicate Formal Clinical Footer */}
      <footer className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-2 pb-6">
        <div className="border-t border-slate-200/80 pt-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
          <div className="inline-flex items-center gap-2">
            <BrandLogo variant="light" size="xs" showWordmark={false} />
            <span className="text-xs font-medium text-slate-500 tracking-tight">
              {FOOTER_TAGLINE_BY_TAB[tab]}
            </span>
          </div>
          {!canSwitchRole && (
            <span className="text-[11px] text-slate-400 truncate max-w-[260px]">
              {isCodeLinkedSession && currentPatient
                ? `Acceso por RUT · ${currentPatient.documentId}`
                : (user?.email ?? '')}
            </span>
          )}
        </div>
      </footer>

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar */}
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
              className={`h-full flex flex-col items-center justify-center gap-1 transition-colors px-1 cursor-pointer ${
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
