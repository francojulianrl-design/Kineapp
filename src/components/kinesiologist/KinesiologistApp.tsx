import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Smartphone,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useClinicalStore } from '../../context/ClinicalStoreContext';
import { BrandLogo, BrandWatermark } from '../BrandLogo';
import { PWAInstallButton } from '../shared/PWAInstallButton';
import { MonthlyCalendar } from './MonthlyCalendar';
import { ClinicalOverview } from './ClinicalOverview';
import { PatientDatabase } from './PatientDatabase';
import { PatientDossier } from './PatientDossier';
import { ExerciseLibrary } from './ExerciseLibrary';

type KineSection = 'calendar' | 'overview' | 'patients' | 'dossier' | 'library';

export function KinesiologistApp() {
  const {
    user,
    patients,
    appointments,
    selectedPatientId,
    setSelectedPatientId,
    setRole,
    signOutUser,
    wipeCloudDatabase,
    isLoadingCloud,
  } = useClinicalStore();

  const [section, setSection] = useState<KineSection>('calendar');
  const [showCreatePatientModal, setShowCreatePatientModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Full Cloud Database Wipe Modal State
  const [showWipeModal, setShowWipeModal] = useState(false);
  const [wipeConfirmText, setWipeConfirmText] = useState('');
  const [isWiping, setIsWiping] = useState(false);
  const [wipeFeedback, setWipeFeedback] = useState<string | null>(null);
  const [wipeError, setWipeError] = useState<string | null>(null);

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

  const handleConfirmWipe = async () => {
    if (wipeConfirmText.trim().toUpperCase() !== 'LIMPIAR') return;
    setIsWiping(true);
    setWipeError(null);
    try {
      const result = await wipeCloudDatabase();
      setShowWipeModal(false);
      setWipeConfirmText('');
      setSection('patients');
      setWipeFeedback(
        `Base de datos limpia en 0 (${result.deletedPatients} pacientes y ${result.deletedAppointments} citas eliminadas).`,
      );
      window.setTimeout(() => setWipeFeedback(null), 8000);
    } catch {
      setWipeError(
        'No se pudo completar la limpieza en la nube. Verifica tu conexión e intenta nuevamente.',
      );
    } finally {
      setIsWiping(false);
    }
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
    <div className="relative flex flex-col h-full bg-[#18181B] text-white overflow-hidden">
      <BrandWatermark
        variant="dark"
        className="w-40 h-40 opacity-[0.04] absolute -right-10 bottom-24"
      />
      <div className="relative z-10 px-6 h-16 flex items-center justify-between border-b border-white/10">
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

      <div className="relative z-10 px-4 py-5 flex-1 space-y-1 overflow-y-auto">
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
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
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

        <div className="pt-6 mt-6 border-t border-white/10 space-y-2">
          <p className="px-3 text-[11px] font-medium text-slate-400">App Conectada</p>
          <button
            type="button"
            disabled={patients.length === 0}
            onClick={() => openPatientAppPreview(selectedPatient?.id)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-teal-300 hover:bg-teal-500/10 transition-colors disabled:opacity-40 whitespace-nowrap cursor-pointer"
          >
            <Smartphone className="w-4 h-4 shrink-0" />
            Ver App Paciente
          </button>
          <PWAInstallButton variant="sidebar" />
        </div>
      </div>

      {/* Account & Database Maintenance Footer */}
      <div className="relative z-10 p-4 border-t border-white/10 space-y-2.5">
        <div className="px-2">
          <p className="text-xs font-medium text-white truncate">
            {user?.displayName || 'Klgo. Franco R López'}
          </p>
          <p className="text-[11px] text-slate-400 truncate mt-0.5">{user?.email ?? ''}</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            data-testid="open-wipe-db-modal-btn"
            onClick={() => {
              setWipeConfirmText('');
              setWipeError(null);
              setShowWipeModal(true);
              setMobileMenuOpen(false);
            }}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs text-red-300 hover:text-red-200 hover:bg-red-500/15 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            Limpiar base de datos en 0
          </button>

          <button
            type="button"
            onClick={() => void signOutUser()}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            Cerrar sesión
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F766E] text-white text-xs sm:text-sm font-medium hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
          {wipeFeedback && (
            <div
              role="status"
              data-testid="wipe-db-success-banner"
              className="mb-6 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-medium text-[#15803D] flex items-center justify-between gap-3"
            >
              <span>{wipeFeedback}</span>
              <button
                type="button"
                onClick={() => setWipeFeedback(null)}
                aria-label="Cerrar notificación"
                className="text-emerald-700 hover:text-emerald-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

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

      {/* Confirmation Modal: Limpiar Base de Datos en 0 */}
      {showWipeModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="wipe-db-modal-title"
          data-testid="wipe-db-modal"
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-50 text-[#B91C1C] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h2
                    id="wipe-db-modal-title"
                    className="font-display text-base font-bold text-[#18181B]"
                  >
                    Limpiar base de datos en 0
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Acción irreversible sobre tu base de datos en la nube
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isWiping}
                onClick={() => setShowWipeModal(false)}
                aria-label="Cerrar confirmación"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-700 space-y-1.5 leading-relaxed">
              <p>
                Se eliminarán permanentemente{' '}
                <strong className="text-[#18181B]">{patients.length} pacientes</strong>,{' '}
                <strong className="text-[#18181B]">{appointments.length} citas agendadas</strong>,
                todas sus evaluaciones, sesiones, ejercicios, saltos, videos locales y accesos sin correo.
              </p>
              <p className="text-slate-500">
                Tu cuenta de kinesiólogo seguirá activa con la base lista para empezar desde cero.
              </p>
            </div>

            <div className="mt-4">
              <label
                htmlFor="wipe-confirm-input"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Escribe <span className="font-mono font-bold text-[#B91C1C]">LIMPIAR</span> para
                confirmar
              </label>
              <input
                id="wipe-confirm-input"
                type="text"
                value={wipeConfirmText}
                onChange={(e) => setWipeConfirmText(e.target.value)}
                placeholder="LIMPIAR"
                disabled={isWiping}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono uppercase focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-500"
              />
            </div>

            {wipeError && (
              <p role="alert" className="mt-3 text-xs text-[#B91C1C]">
                {wipeError}
              </p>
            )}

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isWiping}
                onClick={() => setShowWipeModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                data-testid="confirm-wipe-db-btn"
                disabled={isWiping || wipeConfirmText.trim().toUpperCase() !== 'LIMPIAR'}
                onClick={() => void handleConfirmWipe()}
                className="px-4 py-2 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold hover:bg-red-800 disabled:opacity-45 transition-colors cursor-pointer"
              >
                {isWiping ? 'Limpiando base...' : 'Eliminar todo y dejar en 0'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
