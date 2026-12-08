import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  GitCompare,
  Search,
  TrendingDown,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  ACTIVE_CONFLICTS,
  ARC_AGI_3_COMPARISON,
  METR_HORIZON_SERIES,
  VERDICT_DELTAS,
} from '../data/evidenceTables';
import type { VerdictDelta, VerdictEffect } from '../types/catalog';
import { filterVerdictDeltas } from '../utils/catalogEngine';

interface EvidenceMatrixViewProps {
  onOpenReport: (reportId: string) => void;
}

const EFFECT_OPTIONS: Array<{ id: VerdictEffect | 'All'; label: string }> = [
  { id: 'All', label: 'All Effects' },
  { id: 'strengthens', label: 'Strengthens' },
  { id: 'caveat', label: 'Caveat' },
  { id: 'weakens', label: 'Weakens' },
  { id: 'changes', label: 'Changes' },
];

const SESSION_OPTIONS: Array<VerdictDelta['session'] | 'All'> = [
  'All',
  'Session 1',
  'Session 2',
  'Session 3',
  'Session 4',
];

function EffectLabel({ effect }: { effect: VerdictEffect }) {
  switch (effect) {
    case 'strengthens':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-emerald-800">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Strengthens</span>
        </span>
      );
    case 'caveat':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-amber-800">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Caveat</span>
        </span>
      );
    case 'weakens':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-red-800">
          <TrendingDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Weakens</span>
        </span>
      );
    case 'changes':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[#1E3A8A]">
          <GitCompare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Changes</span>
        </span>
      );
  }
}

export function EvidenceMatrixView({ onOpenReport }: EvidenceMatrixViewProps) {
  const [query, setQuery] = useState('');
  const [effectFilter, setEffectFilter] = useState<VerdictEffect | 'All'>('All');
  const [sessionFilter, setSessionFilter] = useState<VerdictDelta['session'] | 'All'>('All');

  const filteredDeltas = useMemo(
    () =>
      filterVerdictDeltas(VERDICT_DELTAS, {
        query,
        effect: effectFilter,
        session: sessionFilter,
      }),
    [query, effectFilter, sessionFilter]
  );

  return (
    <main className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-12">
      {/* Section Header */}
      <header className="pb-8 border-b border-stone-200">
        <p className="text-xs font-mono tracking-wider text-stone-500 mb-3">
          EVIDENCE MATRIX · VERDICT DELTAS &amp; CONFLICT RECONCILIATION
        </p>
        <h1 className="font-editorial text-3xl sm:text-4xl font-medium text-[#141413]">
          Verdict Deltas &amp; Active Conflicts
        </h1>
        <p className="mt-3 text-base text-stone-600 max-w-3xl leading-relaxed">
          Every anchor movement recorded across Sessions 1–4 (read tier, queued for Phase 3
          independent verification), paired with quantitative visualizations of METR time-horizon
          fragmentation and ARC-AGI-3 harness divergence.
        </p>
      </header>

      {/* Side-by-Side Quantitative Charts */}
      <section aria-label="Capability benchmark visualizations" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* METR Doubling Rate Chart */}
        <div className="bg-white border border-stone-200 rounded-lg p-6">
          <div className="flex items-baseline justify-between gap-2 pb-4 border-b border-stone-100">
            <div>
              <h2 className="font-editorial text-lg font-medium text-[#141413]">
                METR Time-Horizon Doubling Rates by Suite
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Months per 2× effective 50%-reliability task horizon (lower = faster acceleration)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenReport('UF-R01')}
              className="text-xs font-mono text-[#1E3A8A] hover:underline whitespace-nowrap shrink-0"
            >
              UF-R01 →
            </button>
          </div>

          <div className="mt-5 space-y-4">
            {METR_HORIZON_SERIES.map((item) => {
              const widthPct = Math.min(100, (item.rateMonths / 7.5) * 100);
              const isCurrent = item.status === 'Active';
              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className={isCurrent ? 'font-semibold text-[#141413]' : 'text-stone-700'}>
                      {item.label}
                    </span>
                    <span className="font-mono text-stone-600 tabular-nums shrink-0">
                      {item.rateMonths.toFixed(1)} mo · {item.status}
                    </span>
                  </div>
                  <div className="h-2.5 bg-stone-100 rounded-sm overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        isCurrent ? 'bg-[#1E3A8A]' : 'bg-stone-400'
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-stone-500">{item.note}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* ARC-AGI-3 Standard vs Provider Adapter Chart */}
        <div className="bg-white border border-stone-200 rounded-lg p-6">
          <div className="flex items-baseline justify-between gap-2 pb-4 border-b border-stone-100">
            <div>
              <h2 className="font-editorial text-lg font-medium text-[#141413]">
                ARC-AGI-3 Harness Split (Standard vs. Adapter)
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Percent solved across 2026 milestones; illustrates why harness must always be cited
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenReport('UF-R02')}
              className="text-xs font-mono text-[#1E3A8A] hover:underline whitespace-nowrap shrink-0"
            >
              UF-R02 →
            </button>
          </div>

          <div className="mt-4 flex items-center gap-5 text-xs text-stone-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2.5 bg-[#1E3A8A] inline-block rounded-[1px]" aria-hidden="true" />
              Standard Harness
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2.5 bg-amber-600 inline-block rounded-[1px]" aria-hidden="true" />
              Provider Adapter
            </span>
          </div>

          <div className="mt-4 space-y-3.5">
            {ARC_AGI_3_COMPARISON.map((row) => (
              <div key={row.model} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-[#141413]">
                    {row.model}{' '}
                    <span className="text-stone-400 font-normal">· {row.date}</span>
                  </span>
                  <span className="font-mono text-stone-700 tabular-nums shrink-0">
                    Std {row.standard}%{row.adapter !== null ? ` · Adp ${row.adapter}%` : ''}
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="h-2 bg-stone-100 rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-[#1E3A8A]"
                      style={{ width: `${Math.max(1.5, row.standard)}%` }}
                    />
                  </div>
                  {row.adapter !== null && (
                    <div className="h-2 bg-stone-100 rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-amber-600"
                        style={{ width: `${row.adapter}%` }}
                      />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Filterable Verdict Deltas Ledger */}
      <section aria-label="Verdict deltas ledger" className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl font-medium text-[#141413]">
              Revision 1.1 Verdict Deltas ({filteredDeltas.length})
            </h2>
            <p className="text-sm text-stone-600 mt-1">
              All anchor verdicts strengthened, weakened, changed, or qualified across Sessions 1–4.
            </p>
          </div>
          <span className="text-xs font-mono text-stone-500 tabular-nums">
            Showing {filteredDeltas.length} of {VERDICT_DELTAS.length} checks
          </span>
        </div>

        {/* Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1">
            <label htmlFor="verdict-search" className="sr-only">
              Search verdict deltas
            </label>
            <Search
              className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="verdict-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by anchor (A7, D2, C1), check ID (T4-02), or finding..."
              className="w-full pl-10 pr-9 py-2 text-sm bg-white border border-stone-200 rounded-md focus:outline-none focus:border-[#1E3A8A]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear verdict filter"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Filter verdict deltas by effect"
            className="flex flex-wrap items-center gap-1 bg-[#F1EFEA] p-1 rounded-md"
          >
            {EFFECT_OPTIONS.map((opt) => {
              const active = effectFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setEffectFilter(opt.id)}
                  aria-pressed={active}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#141413] shadow-xs'
                      : 'text-stone-600 hover:text-[#141413]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="shrink-0">
            <label htmlFor="session-select" className="sr-only">
              Filter by session
            </label>
            <select
              id="session-select"
              value={sessionFilter}
              onChange={(e) => setSessionFilter(e.target.value as VerdictDelta['session'] | 'All')}
              className="py-2 pl-3 pr-8 text-xs font-mono bg-white border border-stone-200 rounded-md text-[#141413]"
            >
              {SESSION_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s === 'All' ? 'All Sessions' : s}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* High-density tabular ledger */}
        <div className="bg-white border border-stone-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-stone-200 bg-[#F7F5F0] text-xs font-mono text-stone-600">
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">Anchor</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">Check</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">Effect</th>
                  <th className="py-3 px-4 font-semibold">Finding &amp; Evidence Basis</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">Session</th>
                  <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">Dossier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {filteredDeltas.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 px-4 text-center text-sm text-stone-500">
                      No verdict deltas match the active filters.
                    </td>
                  </tr>
                ) : (
                  filteredDeltas.map((delta) => (
                    <tr key={delta.id} className="hover:bg-[#FBF9F5] transition-colors">
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#141413] whitespace-nowrap">
                        {delta.anchor}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-stone-600 whitespace-nowrap tabular-nums">
                        {delta.checkId}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <EffectLabel effect={delta.effect} />
                      </td>
                      <td className="py-3.5 px-4 text-stone-800 leading-relaxed max-w-2xl">
                        {delta.finding}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-stone-500 whitespace-nowrap">
                        {delta.session}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenReport(delta.relatedReportId)}
                          aria-label={`Open dossier ${delta.relatedReportId} for ${delta.checkId}`}
                          className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[#1E3A8A] hover:underline"
                        >
                          <span>{delta.relatedReportId}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Active Conflicts & Reconciliations */}
      <section aria-label="Active conflicts and caveats" className="space-y-5">
        <div>
          <h2 className="font-editorial text-2xl font-medium text-[#141413]">
            Flagged Evidence Conflicts &amp; Reconciliations ({ACTIVE_CONFLICTS.length})
          </h2>
          <p className="text-sm text-stone-600 mt-1">
            Per Quality Control Rule 4, conflicts remain visible with both sides preserved until
            settled by a primary record or mechanical verification.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {ACTIVE_CONFLICTS.map((conflict) => (
            <article
              key={conflict.id}
              className="bg-white border border-stone-200 rounded-lg p-6 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-stone-500 mb-2">
                  <span>
                    {conflict.id} · {conflict.area}
                  </span>
                  <span
                    className={
                      conflict.status === 'Resolved'
                        ? 'text-emerald-800 font-semibold'
                        : conflict.status === 'Open conflict'
                        ? 'text-red-800 font-semibold'
                        : 'text-amber-800 font-semibold'
                    }
                  >
                    {conflict.status}
                  </span>
                </div>
                <h3 className="font-editorial text-lg font-medium text-[#141413]">
                  {conflict.title}
                </h3>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs leading-relaxed">
                  <div className="p-3.5 bg-[#F9F8F6] border border-stone-200 rounded">
                    <div className="font-mono text-[11px] text-stone-500 mb-1">SOURCE SIDE A</div>
                    <p className="text-stone-700">{conflict.sideA}</p>
                  </div>
                  <div className="p-3.5 bg-[#F9F8F6] border border-stone-200 rounded">
                    <div className="font-mono text-[11px] text-stone-500 mb-1">SOURCE SIDE B</div>
                    <p className="text-stone-700">{conflict.sideB}</p>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-stone-200 flex items-start justify-between gap-4">
                <p className="text-xs text-stone-700 leading-relaxed">
                  <strong className="text-[#141413]">Reconciliation:</strong>{' '}
                  {conflict.reconciliation}
                </p>
                <button
                  type="button"
                  onClick={() => onOpenReport(conflict.relatedReportId)}
                  className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[#1E3A8A] hover:underline shrink-0"
                >
                  <span>{conflict.relatedReportId}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
