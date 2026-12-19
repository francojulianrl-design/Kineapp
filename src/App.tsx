import { ErrorBoundary } from './components/ErrorBoundary';
import { ClinicalStoreProvider, useClinicalStore } from './context/ClinicalStoreContext';
import { RoleGateway } from './components/RoleGateway';
import { KinesiologistApp } from './components/kinesiologist/KinesiologistApp';
import { PatientApp } from './components/patient/PatientApp';

function AppRouter() {
  const { mode, role } = useClinicalStore();

  if (mode === 'gateway') {
    return <RoleGateway />;
  }

  return role === 'kinesiologist' ? <KinesiologistApp /> : <PatientApp />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ClinicalStoreProvider>
        <AppRouter />
      </ClinicalStoreProvider>
    </ErrorBoundary>
  );
}
