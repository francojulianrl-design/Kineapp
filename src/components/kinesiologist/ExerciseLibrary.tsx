import { useMemo, useState } from 'react';
import { Check, Plus, Search } from 'lucide-react';
import { EXERCISE_TEMPLATES } from '../../data/exerciseTemplates';
import { useClinicalStore } from '../../context/ClinicalStoreContext';
import type { ExerciseLocation, ExerciseTemplate } from '../../types/clinical';

export function ExerciseLibrary() {
  const { patients, addExercise } = useClinicalStore();
  const [search, setSearch] = useState('');
  const [locationFilter, setLocationFilter] = useState<'Todos' | ExerciseLocation>('Todos');
  const [targetPatientId, setTargetPatientId] = useState<string>(patients[0]?.id ?? '');
  const [assignedIds, setAssignedIds] = useState<Record<string, boolean>>({});

  const effectivePatientId =
    patients.some((p) => p.id === targetPatientId) ? targetPatientId : patients[0]?.id ?? '';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return EXERCISE_TEMPLATES.filter((t) => {
      const locMatch = locationFilter === 'Todos' || t.location === locationFilter;
      const qMatch =
        q.length === 0 ||
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.tips.toLowerCase().includes(q);
      return locMatch && qMatch;
    });
  }, [search, locationFilter]);

  const handleAssign = async (tpl: ExerciseTemplate) => {
    if (!effectivePatientId) return;
    await addExercise(effectivePatientId, {
      title: tpl.title,
      location: tpl.location,
      category: tpl.category,
      sets: tpl.sets,
      reps: tpl.reps,
      restSeconds: tpl.restSeconds,
      load: tpl.load,
      frequency: tpl.frequency,
      tips: tpl.tips,
      caution: tpl.caution,
      active: true,
    });
    const key = `${tpl.id}-${effectivePatientId}`;
    setAssignedIds((prev) => ({ ...prev, [key]: true }));
    window.setTimeout(() => {
      setAssignedIds((prev) => ({ ...prev, [key]: false }));
    }, 2500);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="lib-search" className="sr-only">
              Buscar ejercicio en la biblioteca
            </label>
            <input
              id="lib-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por zona, ejercicio o tip..."
              className="w-full pl-10 pr-4 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
            />
          </div>

          <div
            role="group"
            aria-label="Filtrar por ubicación"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start"
          >
            {(['Todos', 'Casa', 'Gimnasio', 'Ambos'] as const).map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => setLocationFilter(loc)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  locationFilter === loc
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-slate-600 hover:text-[#18181B]'
                }`}
              >
                {loc}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <label htmlFor="lib-patient-select" className="text-xs font-medium text-slate-600 whitespace-nowrap">
            Asignar a:
          </label>
          <select
            id="lib-patient-select"
            value={effectivePatientId}
            onChange={(e) => setTargetPatientId(e.target.value)}
            disabled={patients.length === 0}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30"
          >
            {patients.length === 0 ? (
              <option value="">Sin pacientes registrados</option>
            ) : (
              patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((tpl) => {
          const isAssigned = Boolean(assignedIds[`${tpl.id}-${effectivePatientId}`]);
          return (
            <article
              key={tpl.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <p className="text-xs text-slate-500">
                  {tpl.category} · {tpl.location} · {tpl.frequency}
                </p>
                <h3 className="font-display text-base font-semibold text-[#18181B] mt-1">
                  {tpl.title}
                </h3>
                <p className="font-mono tabular-nums text-xs text-[#0F766E] font-medium mt-2">
                  {tpl.sets} series × {tpl.reps} · Descanso {tpl.restSeconds}s · {tpl.load}
                </p>
                <p className="text-sm text-slate-600 leading-relaxed mt-3">{tpl.tips}</p>
                <p className="text-xs text-[#B45309] mt-2">Precaución: {tpl.caution}</p>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end">
                <button
                  type="button"
                  disabled={!effectivePatientId}
                  onClick={() => void handleAssign(tpl)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isAssigned
                      ? 'bg-emerald-50 text-[#15803D] border border-emerald-200'
                      : 'bg-[#18181B] text-white hover:bg-slate-800 disabled:opacity-50'
                  }`}
                >
                  {isAssigned ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Enviado a su plan
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      Asignar a paciente
                    </>
                  )}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
