import { ErrorBoundary } from './components/ErrorBoundary';
import { ClinicalStoreProvider, useClinicalStore } from './context/ClinicalStoreContext';
import { RoleGateway } from './components/RoleGateway';
import { KinesiologistApp } from './components/kinesiologist/KinesiologistApp';
import { PatientApp } from './components/patient/PatientApp';
import { BrandLogo } from './components/BrandLogo';
import { OfflineIndicator } from './components/shared/OfflineIndicator';

function AppRouter() {
  const { authReady, mode, role } = useClinicalStore();

  if (!authReady) {
    return (
      <main className="min-h-screen bg-white text-[#18181B] flex flex-col items-center justify-center px-6">
        <BrandLogo variant="light" size="xl" showWordmark={false} label="MyKine" />
        <p className="mt-5 font-display text-lg font-bold tracking-tight text-[#18181B]">
          MyKine
        </p>
        <p className="mt-1 text-xs text-slate-500">Franco R López · Cargando tu sesión...</p>
        <div className="mt-5 w-28 h-1 rounded-full bg-slate-100 overflow-hidden">
          <div className="h-full w-1/2 bg-[#0F766E] rounded-full animate-pulse" />
        </div>
      </main>
    );
  }

  if (mode === 'gateway') {
    return <RoleGateway />;
  }

  return role === 'kinesiologist' ? <KinesiologistApp /> : <PatientApp />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ClinicalStoreProvider>
        <OfflineIndicator />
        <AppRouter />
      </ClinicalStoreProvider>
    </ErrorBoundary>
  );
}
