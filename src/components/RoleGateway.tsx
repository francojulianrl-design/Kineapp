import { useClinicalStore } from '../context/ClinicalStoreContext';
import { BrandLogo } from './BrandLogo';

export function RoleGateway() {
  const { enterDemoMode, signInWithGoogle, authError, patients } = useClinicalStore();

  return (
    <main className="min-h-screen bg-white text-[#18181B] flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-[320px] flex flex-col items-center text-center">
        <BrandLogo variant="light" size="xl" showWordmark={false} />

        <h1 className="font-display text-2xl font-semibold tracking-tight text-[#18181B] mt-6">
          Franco R López
        </h1>
        <p className="text-sm text-slate-500 mt-1">Kinesiología</p>

        <div className="w-full mt-10 space-y-3">
          <button
            type="button"
            onClick={() => void signInWithGoogle('kinesiologist')}
            className="w-full py-2.5 px-4 rounded-xl bg-[#18181B] text-white text-sm font-medium hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            Ingresar con Google
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => enterDemoMode('kinesiologist')}
              className="py-2.5 px-3 rounded-xl bg-white border border-slate-200 text-[#18181B] text-sm font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Kinesiólogo
            </button>
            <button
              type="button"
              onClick={() => enterDemoMode('patient', patients[0]?.id)}
              className="py-2.5 px-3 rounded-xl bg-white border border-slate-200 text-[#0F766E] text-sm font-medium hover:bg-teal-50/40 transition-colors whitespace-nowrap"
            >
              Paciente
            </button>
          </div>
        </div>

        {authError && (
          <p role="alert" className="mt-5 text-xs text-[#B91C1C] leading-relaxed">
            {authError}
          </p>
        )}
      </div>
    </main>
  );
}
