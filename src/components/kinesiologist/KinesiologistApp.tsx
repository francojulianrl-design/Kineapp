import { useState } from 'react';
import {
  BookOpen,
  Calendar,
  Cloud,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  RotateCcw,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import { useClinicalStore } from '../../context/ClinicalStoreContext';
import { BrandLogo } from '../BrandLogo';
import { MonthlyCalendar } from './MonthlyCalendar';
import { ClinicalOverview } from './ClinicalOverview';
import { PatientDatabase } from './PatientDatabase';
import { PatientDossier } from './PatientDossier';
import { ExerciseLibrary } from './ExerciseLibrary';

type KineSection = 'calendar' | 'overview' | 'patients' | 'dossier' | 'library';

export function KinesiologistApp() {
  const {
    mode,
    user,
    patients,
    selectedPatientId,
    setSelectedPatientId,
    setRole,
    signOutUser,
    signInWithGoogle,
    exitToGateway,
    resetDemoData,
    isLoadingCloud,
  } = useClinicalStore();

  const [section, setSection] = useState<KineSection>('calendar');
  const [showCreatePatientModal, setShowCreatePatientModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const selectedPatient = patients.find((p) => p.id === selectedPatientId) ?? patients[0] ?? null;

  const openPatientDossier = (patientId: string) => {
    setSelectedPatientId(patientId);
    setSection('dossier');
    setMobileMenuOpen(false);
  };

  const openPatientAppPreview = (patientId?: string) => {
    if (patientId) {
      setSelectedPatientId(patientId);
    } else if (!selectedPatientId && patients[0]) {
      setSelectedPatientId(patients[0].id);
    }
    setRole('patient');
  };

  const breadcrumbTitle =
    section === 'calendar'
      ? 'Agenda Mensual'
      : section === 'overview'
      ? 'Resumen Clínico'
      : section === 'patients'
      ? 'Base de Pacientes'
      : section === 'library'
      ? 'Biblioteca de Ejercicios'
      : selectedPatient
      ? `Pacientes / ${selectedPatient.fullName}`
      : 'Ficha Clínica';

  const navItems: Array<{ id: KineSection; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'calendar', label: 'Agenda Mensual', icon: Calendar },
    { id: 'overview', label: 'Resumen Clínico', icon: LayoutDashboard },
    { id: 'patients', label: 'Pacientes', icon: Users },
    { id: 'library', label: 'Biblioteca Ejercicios', icon: BookOpen },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#18181B] text-white">
      <div className="px-6 h-16 flex items-center justify-between border-b border-white/10">
        <BrandLogo variant="dark" size="sm" />
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Cerrar menú lateral"
          className="lg:hidden p-1.5 text-slate-400 hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-4 py-5 flex-1 space-y-1">
        <p className="px-3 text-[11px] font-medium text-slate-400 mb-2">Portal Kinesiólogo</p>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            section === item.id || (section === 'dossier' && item.id === 'patients');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSection(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-white/12 text-white'
                  : 'text-slate-300 hover:text-white hover:bg-white/6'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {item.label}
            </button>
          );
        })}

        <div className="pt-6 mt-6 border-t border-white/10">
          <p className="px-3 text-[11px] font-medium text-slate-400 mb-2">App Conectada</p>
          <button
            type="button"
            disabled={patients.length === 0}
            onClick={() => openPatientAppPreview(selectedPatient?.id)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-teal-300 hover:bg-teal-500/10 transition-colors disabled:opacity-40 whitespace-nowrap"
          >
            <Smartphone className="w-4 h-4 shrink-0" />
            Cambiar a App Paciente
          </button>
        </div>
      </div>

      {/* Account & Mode Footer */}
      <div className="p-4 border-t border-white/10 space-y-2.5">
        <div className="px-2">
          <p className="text-xs font-medium text-white truncate">
            {mode === 'cloud' ? user?.displayName || 'Klgo. Franco R López' : 'Klgo. Franco R López'}
          </p>
          <p className="text-[11px] text-slate-400 truncate mt-0.5">
            {mode === 'cloud'
              ? `Firebase Nube · ${user?.email ?? ''}`
              : 'Modo Demo Conectado'}
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          {mode === 'demo' && (
            <>
              <button
                type="button"
                onClick={() => void signInWithGoogle('kinesiologist')}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-medium hover:bg-[#115E59] transition-colors"
              >
                <Cloud className="w-3.5 h-3.5" />
                Conectar Google / Nube
              </button>
              <button
                type="button"
                onClick={resetDemoData}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:text-white hover:bg-white/8 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restablecer demo
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => (mode === 'cloud' ? void signOutUser() : exitToGateway())}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-white/8 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            {mode === 'cloud' ? 'Cerrar sesión' : 'Volver al inicio'}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex">
      {/* Desktop Sidebar (260px) */}
      <aside className="hidden lg:block w-[260px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[270px] h-full shadow-xl">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Cerrar fondo de menú"
            onClick={() => setMobileMenuOpen(false)}
            className="flex-1 bg-black/50"
          />
        </div>
      )}

      {/* Main Clinical Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú de navegación"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <p className="font-display text-sm sm:text-base font-semibold text-[#18181B] truncate">
              {breadcrumbTitle}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSection('patients');
                setShowCreatePatientModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F766E] text-white text-xs sm:text-sm font-medium hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Nuevo Paciente
            </button>
          </div>
        </header>

        <main
          className={`flex-1 w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 ${
            section === 'calendar' ? 'max-w-[1440px]' : 'max-w-7xl'
          }`}
        >
          {isLoadingCloud ? (
            <div className="space-y-4">
              <div className="h-24 rounded-xl bg-slate-200/70 animate-pulse" />
              <div className="h-64 rounded-xl bg-slate-200/70 animate-pulse" />
            </div>
          ) : section === 'calendar' ? (
            <MonthlyCalendar onOpenPatient={openPatientDossier} />
          ) : section === 'overview' ? (
            <ClinicalOverview
              onOpenPatient={openPatientDossier}
              onCreatePatient={() => {
                setSection('patients');
                setShowCreatePatientModal(true);
              }}
            />
          ) : section === 'patients' ? (
            <PatientDatabase
              onSelectPatient={openPatientDossier}
              onPreviewPatientApp={openPatientAppPreview}
              showCreateModal={showCreatePatientModal}
              onOpenCreateModal={() => setShowCreatePatientModal(true)}
              onCloseCreateModal={() => setShowCreatePatientModal(false)}
            />
          ) : section === 'library' ? (
            <ExerciseLibrary />
          ) : selectedPatient ? (
            <PatientDossier
              patient={selectedPatient}
              onBack={() => setSection('patients')}
              onOpenPatientApp={openPatientAppPreview}
            />
          ) : (
            <PatientDatabase
              onSelectPatient={openPatientDossier}
              onPreviewPatientApp={openPatientAppPreview}
              showCreateModal={showCreatePatientModal}
              onOpenCreateModal={() => setShowCreatePatientModal(true)}
              onCloseCreateModal={() => setShowCreatePatientModal(false)}
            />
          )}
        </main>
      </div>
    </div>
  );
}
