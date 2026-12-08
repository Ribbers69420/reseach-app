import { AlertTriangle, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { MODEL_REGISTRY, TOKENIZER_STUDIES } from '../data/evidenceTables';
import type { ModelRegistryEntry } from '../types/catalog';
import { filterModels } from '../utils/catalogEngine';

interface ModelRegistryViewProps {
  onOpenReport: (reportId: string) => void;
}

const FAMILIES: Array<ModelRegistryEntry['family'] | 'All'> = [
  'All',
  'Qwen',
  'Llama',
  'Zephyr',
  'Dolphin / Mixtral',
  'BAGEL',
];

export function ModelRegistryView({ onOpenReport }: ModelRegistryViewProps) {
  const [query, setQuery] = useState('');
  const [family, setFamily] = useState<ModelRegistryEntry['family'] | 'All'>('All');
  const [conflictsOnly, setConflictsOnly] = useState(false);

  const filteredModels = useMemo(
    () => filterModels(MODEL_REGISTRY, { query, family, conflictsOnly }),
    [query, family, conflictsOnly]
  );

  return (
    <main className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-12">
      <header className="pb-8 border-b border-stone-200 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div>
          <p className="text-xs font-mono tracking-wider text-stone-500 mb-3">
            AREA 3 · TRACK 6 LOCAL OPEN-WEIGHT REGISTRY
          </p>
          <h1 className="font-editorial text-3xl sm:text-4xl font-medium text-[#141413]">
            Open-Weight Model &amp; Tokenizer Registry
          </h1>
          <p className="mt-3 text-base text-stone-600 max-w-3xl leading-relaxed">
            Canonical parameter counts, context bounds, licences, and padded config{' '}
            <code className="font-mono text-sm bg-stone-200/70 px-1.5 py-0.5 rounded">
              vocab_size
            </code>{' '}
            values gathered from Hugging Face Hub and Ollama manifests, flagging every metadata
            conflict and gated card.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenReport('UF-R06')}
          className="text-sm font-medium text-[#1E3A8A] hover:underline whitespace-nowrap shrink-0 self-start lg:self-end"
        >
          Read D2 &amp; Lineage Dossier (UF-R06) →
        </button>
      </header>

      {/* Filter Bar */}
      <section aria-label="Model registry filters" className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative flex-1">
            <label htmlFor="model-search" className="sr-only">
              Search open-weight models
            </label>
            <Search
              className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="model-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by model name, repo, vocab size (248,320), arXiv ID, or license..."
              className="w-full pl-10 pr-9 py-2.5 text-sm bg-white border border-stone-200 rounded-md focus:outline-none focus:border-[#1E3A8A]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear model search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-stone-700 bg-white border border-stone-200 px-3.5 py-2.5 rounded-md cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={conflictsOnly}
              onChange={(e) => setConflictsOnly(e.target.checked)}
              className="rounded border-stone-300 text-[#1E3A8A] focus:ring-[#1E3A8A]"
            />
            <span>Flagged conflicts &amp; caveats only</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Filter models by family"
            className="flex flex-wrap items-center gap-1.5"
          >
            {FAMILIES.map((f) => {
              const active = family === f;
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFamily(f)}
                  aria-pressed={active}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#141413] text-white'
                      : 'bg-[#F1EFEA] text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  {f}
                </button>
              );
            })}
          </div>
          <span className="text-xs font-mono text-stone-500 tabular-nums">
            Showing {filteredModels.length} of {MODEL_REGISTRY.length} entries
          </span>
        </div>
      </section>

      {/* Model Table */}
      <section aria-label="Open-weight model specifications">
        <div className="bg-white border border-stone-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-stone-200 bg-[#F7F5F0] text-xs font-mono text-stone-600">
                  <th className="py-3 px-4 font-semibold">#</th>
                  <th className="py-3 px-4 font-semibold">Model &amp; Repository</th>
                  <th className="py-3 px-4 font-semibold">Total / Active Params</th>
                  <th className="py-3 px-4 font-semibold">Context</th>
                  <th className="py-3 px-4 font-semibold">Vocab (Config)</th>
                  <th className="py-3 px-4 font-semibold">Licence</th>
                  <th className="py-3 px-4 font-semibold">Release &amp; Audit Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {filteredModels.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 px-4 text-center text-stone-500">
                      No model entries match the active filters.
                    </td>
                  </tr>
                ) : (
                  filteredModels.map((entry) => (
                    <tr key={entry.leadNum} className="hover:bg-[#FBF9F5] align-top">
                      <td className="py-3.5 px-4 font-mono text-xs text-stone-500 tabular-nums whitespace-nowrap">
                        {entry.leadNum}
                      </td>
                      <td className="py-3.5 px-4 min-w-[220px]">
                        <div className="font-semibold text-[#141413]">{entry.model}</div>
                        <div className="font-mono text-[11px] text-stone-500 mt-0.5 break-all">
                          {entry.repo}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-stone-800 tabular-nums">
                        {entry.params}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-stone-700 tabular-nums">
                        {entry.context}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-stone-700 tabular-nums whitespace-nowrap">
                        {entry.vocabConfig}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-stone-700 whitespace-nowrap">
                        {entry.license}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-stone-700 leading-relaxed min-w-[260px]">
                        <div className="font-mono text-[11px] text-stone-500 mb-1">
                          {entry.releaseOrReport}
                        </div>
                        <p>{entry.notes}</p>
                        {entry.conflictFlag && (
                          <div className="mt-2 flex items-start gap-1.5 text-amber-900 bg-amber-50/70 border border-amber-200/80 rounded px-2.5 py-1.5">
                            <AlertTriangle
                              className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700"
                              aria-hidden="true"
                            />
                            <span>{entry.conflictFlag}</span>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Tokenizer Fertility Studies */}
      <section aria-label="Tokenizer comparison studies" className="space-y-5 pt-4">
        <div>
          <h2 className="font-editorial text-2xl font-medium text-[#141413]">
            Tokenizer-Comparison &amp; Fertility Studies (3.18–3.21)
          </h2>
          <p className="text-sm text-stone-600 mt-1">
            Primary empirical literature supporting Experiment 5 Unicode cost modeling and the O16
            Qwen2.5 vs. Qwen3.5–3.8 vocabulary expansion caveat.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {TOKENIZER_STUDIES.map((study) => (
            <article
              key={study.leadNum}
              className="bg-white border border-stone-200 rounded-lg p-6 space-y-2.5"
            >
              <div className="flex items-center justify-between text-xs font-mono text-stone-500">
                <span>
                  Lead {study.leadNum} · {study.arxivId}
                </span>
                <span>{study.date}</span>
              </div>
              <h3 className="font-editorial text-lg font-medium text-[#141413] leading-snug">
                {study.title}
              </h3>
              <p className="text-xs font-mono text-stone-500">{study.authors}</p>
              <p className="text-sm text-stone-700 leading-relaxed pt-1">{study.finding}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
