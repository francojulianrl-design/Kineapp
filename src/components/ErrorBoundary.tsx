import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isQuotaError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || 'Ocurrió un error inesperado.';
    let friendly = raw;
    let isQuotaError = false;

    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('quota')) {
          isQuotaError = true;
          friendly =
            'Se alcanzó el límite diario gratuito de Firebase Firestore. La cuota se restablece a medianoche (hora del Pacífico).';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          friendly = `Permisos insuficientes al intentar (${parsed.operationType}) en ${parsed.path ?? 'la base de datos'}. Verifica que tu cuenta esté verificada y tenga acceso al registro.`;
        } else {
          friendly = parsed.error;
        }
      }
    } catch {
      if (raw.toLowerCase().includes('quota')) {
        isQuotaError = true;
      }
    }

    return { hasError: true, message: friendly, isQuotaError };
  }

  componentDidCatch(error: Error) {
    console.error('KineAxis ErrorBoundary caught:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl p-8">
          <div className="w-11 h-11 rounded-xl bg-red-50 text-[#B91C1C] flex items-center justify-center mb-5">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-bold text-[#18181B] mb-2">
            {this.state.isQuotaError ? 'Límite de cuota alcanzado' : 'Ocurrió un problema de sincronización'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#18181B] text-white text-sm font-medium hover:bg-slate-800 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Recargar aplicación
          </button>
        </div>
      </div>
    );
  }
}
