import { useState } from 'react';
import { Download, MoreVertical, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'banner' | 'sidebar' | 'gateway';
  className?: string;
}

export function PWAInstallButton({
  variant = 'compact',
  className = '',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Automatically suppress when already running as an installed home-screen PWA
  if (isInstalled) {
    return null;
  }

  const handleTrigger = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  const buttonNode =
    variant === 'sidebar' ? (
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={() => void handleTrigger()}
        className={`w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/10 text-white text-xs font-medium hover:bg-white/15 transition-colors cursor-pointer ${className}`}
      >
        <Smartphone className="w-3.5 h-3.5 text-teal-300 shrink-0" />
        <span>Instalar App en celular</span>
      </button>
    ) : variant === 'gateway' ? (
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={() => void handleTrigger()}
        className={`w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-slate-200 bg-slate-50/80 text-slate-700 hover:bg-slate-100 text-xs font-medium transition-colors cursor-pointer ${className}`}
      >
        <Download className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
        <span>Instalar aplicación en la pantalla de inicio</span>
      </button>
    ) : variant === 'banner' ? (
      <div
        data-testid="pwa-install-banner"
        className={`bg-white border border-teal-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${className}`}
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#18181B] text-white flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4 text-teal-300" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#18181B]">
              Instala la app en tu celular
            </p>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              Agrégala a tu pantalla de inicio para abrir tus ejercicios y progreso en un toque con tu sesión siempre abierta.
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="pwa-install-btn"
          onClick={() => void handleTrigger()}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Instalar App
        </button>
      </div>
    ) : (
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={() => void handleTrigger()}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-200 bg-teal-50/80 text-[#0F766E] hover:bg-teal-100/80 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${className}`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Instalar App</span>
      </button>
    );

  return (
    <>
      {buttonNode}

      {showGuideModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cómo instalar la aplicación en tu celular"
          data-testid="pwa-install-guide-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 shadow-xl text-left">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#18181B] text-white flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4 text-teal-300" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-[#18181B]">
                    Instalar Franco Kine en tu celular
                  </h3>
                  <p className="text-xs text-slate-500">
                    Acceso directo en tu pantalla de inicio
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Cerrar guía de instalación"
                onClick={() => setShowGuideModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              {isIOS ? (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                  <p className="text-xs font-semibold text-[#18181B] uppercase tracking-wide">
                    En iPhone / iPad (Safari)
                  </p>
                  <ol className="space-y-2.5 text-sm text-slate-700">
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#0F766E] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                        1
                      </span>
                      <span>
                        Toca el botón <strong className="inline-flex items-center gap-1"><Share className="w-3.5 h-3.5 inline text-[#0F766E]" /> Compartir</strong> en la barra inferior de Safari.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#0F766E] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <span>
                        Desliza hacia abajo y elige <strong className="inline-flex items-center gap-1"><PlusSquare className="w-3.5 h-3.5 inline text-[#0F766E]" /> Agregar a inicio</strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#0F766E] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <span>
                        Confirma tocando <strong>Agregar</strong>. Tu sesión quedará guardada al abrirla.
                      </span>
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
                    <p className="text-xs font-semibold text-[#18181B] uppercase tracking-wide">
                      En Android (Chrome)
                    </p>
                    <ol className="space-y-2 text-sm text-slate-700">
                      <li className="flex items-start gap-2">
                        <span className="font-bold text-[#0F766E]">1.</span>
                        <span>
                          Toca el menú <strong className="inline-flex items-center gap-0.5"><MoreVertical className="w-3.5 h-3.5 inline" /> (tres puntos)</strong> arriba a la derecha.
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="font-bold text-[#0F766E]">2.</span>
                        <span>
                          Selecciona <strong>Instalar aplicación</strong> o <strong>Agregar a la pantalla principal</strong>.
                        </span>
                      </li>
                    </ol>
                  </div>

                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
                    <p className="text-xs font-semibold text-[#18181B] uppercase tracking-wide">
                      En iPhone / iPad (Safari)
                    </p>
                    <ol className="space-y-2 text-sm text-slate-700">
                      <li className="flex items-start gap-2">
                        <span className="font-bold text-[#0F766E]">1.</span>
                        <span>
                          Toca <strong>Compartir</strong> (<Share className="w-3.5 h-3.5 inline text-[#0F766E]" />) en la barra de Safari.
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="font-bold text-[#0F766E]">2.</span>
                        <span>
                          Elige <strong>Agregar a inicio</strong> y confirma.
                        </span>
                      </li>
                    </ol>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-5 w-full py-2.5 rounded-xl bg-[#18181B] text-white text-sm font-medium hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
}
