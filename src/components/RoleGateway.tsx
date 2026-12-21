import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Copy, ExternalLink, KeyRound, Lock, Mail } from 'lucide-react';
import { useClinicalStore } from '../context/ClinicalStoreContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { buildAndroidChromeIntentUrl } from '../utils/pwaInstallStore';
import { BrandLogo, BrandWatermark } from './BrandLogo';
import { PWAInstallButton } from './shared/PWAInstallButton';

type LoginTab = 'google' | 'code';

export function RoleGateway() {
  const { signInWithGoogle, signInWithAccessCode, authError, clearAuthError } = useClinicalStore();
  const { isInAppBrowser, inAppBrowserName, isInIframe, isIOS, isAndroid } = usePWAInstall();

  const [initialParams] = useState(() => {
    if (typeof window === 'undefined') return { rut: '', codigo: '' };
    const params = new URLSearchParams(window.location.search);
    return {
      rut: (params.get('rut') ?? '').trim(),
      codigo: (params.get('codigo') ?? '').trim().toUpperCase(),
    };
  });

  // Immediately clear sensitive ?rut=&codigo= params from the address bar so credentials
  // do not persist in browser history or leak via Referer headers.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.location.search) return;
    const params = new URLSearchParams(window.location.search);
    if (params.has('rut') || params.has('codigo')) {
      params.delete('rut');
      params.delete('codigo');
      const remaining = params.toString();
      const cleanUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash}`;
      window.history.replaceState({}, document.title, cleanUrl);
    }
  }, []);

  const [activeTab, setActiveTab] = useState<LoginTab>(
    initialParams.rut || initialParams.codigo ? 'code' : 'google',
  );
  const [rutInput, setRutInput] = useState(initialParams.rut);
  const [codeInput, setCodeInput] = useState(initialParams.codigo);
  const [submitting, setSubmitting] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
  const androidChromeUrl = isAndroid && currentUrl ? buildAndroidChromeIntentUrl(currentUrl) : '';

  const handleSelectTab = (nextTab: LoginTab) => {
    if (nextTab !== activeTab) {
      clearAuthError();
      setActiveTab(nextTab);
    }
  };

  const handleCopyUrl = async () => {
    if (!currentUrl) return;
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      const input = document.createElement('input');
      input.value = currentUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
    }
  };

  const handleGoogleSignIn = async () => {
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } finally {
      setSubmitting(false);
    }
  };

  const handleAccessCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await signInWithAccessCode(rutInput, codeInput);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="relative min-h-screen bg-white text-[#18181B] flex items-center justify-center px-5 py-10 overflow-hidden">
      {/* Subtle monochrome institutional watermark */}
      <BrandWatermark
        variant="monochrome"
        className="w-[380px] h-[380px] sm:w-[480px] sm:h-[480px] opacity-[0.03] absolute -bottom-24 -right-24"
      />

      <div className="relative z-10 w-full max-w-[380px] flex flex-col items-center text-center">
        <BrandLogo variant="light" size="xl" showWordmark={false} label="MyKine" />

        <h1 className="font-display text-2xl font-bold tracking-tight text-[#18181B] mt-4">
          MyKine
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Franco R López · Kinesiología &amp; Rehabilitación
        </p>

        {/* Access Method Switcher */}
        <div
          role="tablist"
          aria-label="Método de acceso"
          className="w-full mt-7 p-1 rounded-xl bg-slate-100 grid grid-cols-2 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'google'}
            data-testid="login-tab-google"
            onClick={() => handleSelectTab('google')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'google'
                ? 'bg-white text-[#18181B] shadow-xs'
                : 'text-slate-600 hover:text-[#18181B]'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            Con Google
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'code'}
            data-testid="login-tab-code"
            onClick={() => handleSelectTab('code')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'code'
                ? 'bg-white text-[#0F766E] shadow-xs'
                : 'text-slate-600 hover:text-[#18181B]'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            Sin correo (RUT)
          </button>
        </div>

        {/* Auth Card Body */}
        <div className="w-full mt-5 text-left">
          {activeTab === 'google' ? (
            <div className="space-y-3 text-center">
              {isInAppBrowser && (
                <div
                  data-testid="inapp-browser-warning"
                  className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-left space-y-2.5"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <p className="text-xs text-amber-950 leading-relaxed">
                      Abriste este enlace dentro de <strong>{inAppBrowserName}</strong>. Google no permite iniciar sesión en navegadores integrados: ábrelo en{' '}
                      <strong>{isIOS ? 'Safari' : 'Google Chrome'}</strong>.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {isAndroid && androidChromeUrl && (
                      <a
                        href={androidChromeUrl}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Abrir en Chrome
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopyUrl()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-950 text-xs font-semibold hover:bg-amber-100/60 transition-colors cursor-pointer"
                    >
                      {copiedUrl ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#0F766E]" />
                          Enlace copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copiar enlace
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={submitting}
                data-testid="google-signin-btn"
                onClick={() => void handleGoogleSignIn()}
                className="w-full py-2.5 px-4 rounded-xl bg-[#18181B] text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
              >
                {submitting ? 'Conectando...' : 'Ingresar con Google'}
              </button>

              <p className="text-xs text-slate-500 leading-relaxed px-2">
                Para kinesiólogo y pacientes con correo registrado. Tu perfil se abre automáticamente.
              </p>
            </div>
          ) : (
            <form
              onSubmit={handleAccessCodeSubmit}
              noValidate
              data-testid="access-code-form"
              className="space-y-3.5"
            >
              <div>
                <label
                  htmlFor="patient-login-rut"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  RUT del paciente
                </label>
                <input
                  id="patient-login-rut"
                  type="text"
                  autoComplete="username"
                  value={rutInput}
                  onChange={(e) => setRutInput(e.target.value)}
                  placeholder="Ej. 18.456.321-9"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                />
              </div>

              <div>
                <label
                  htmlFor="patient-login-code"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Código de acceso
                </label>
                <input
                  id="patient-login-code"
                  type="text"
                  autoCapitalize="characters"
                  autoComplete="one-time-code"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  placeholder="Ej. SOF-4821"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl font-mono uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                data-testid="code-signin-submit-btn"
                className="w-full py-2.5 px-4 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#115E59] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? 'Verificando acceso...' : 'Entrar a mi ficha'}
              </button>

              <p className="text-[11px] text-slate-500 text-center leading-relaxed px-1">
                ¿No tienes correo electrónico? Pide tu código de acceso o enlace directo a tu kinesiólogo.
              </p>
            </form>
          )}
        </div>

        {authError && (
          <div
            role="alert"
            data-testid="auth-error-banner"
            className="mt-4 w-full rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-[#B91C1C] leading-relaxed text-left space-y-2"
          >
            <p>{authError}</p>
            {(isInIframe || isInAppBrowser) && currentUrl && (
              <div className="flex flex-wrap gap-2 pt-0.5">
                {isAndroid && isInAppBrowser && androidChromeUrl ? (
                  <a
                    href={androidChromeUrl}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#18181B] text-white text-[11px] font-semibold hover:bg-slate-800 transition-colors"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Abrir en Chrome
                  </a>
                ) : (
                  <a
                    href={currentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#18181B] text-white text-[11px] font-semibold hover:bg-slate-800 transition-colors"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Abrir en pestaña nueva
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-red-200 text-[#B91C1C] text-[11px] font-semibold hover:bg-red-100/50 transition-colors cursor-pointer"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="w-3 h-3" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      Copiar enlace
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Always-open session reassurance */}
        <p className="mt-5 inline-flex items-center gap-1.5 text-[11px] text-slate-500">
          <Lock className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
          <span>Tu sesión quedará abierta automáticamente en este dispositivo</span>
        </p>

        {/* Mobile PWA Install CTA */}
        <div className="w-full mt-5 pt-5 border-t border-slate-100">
          <PWAInstallButton variant="gateway" />
        </div>
      </div>
    </main>
  );
}
