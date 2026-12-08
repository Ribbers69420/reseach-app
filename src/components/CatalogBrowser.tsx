import { ArrowRight, Printer, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CatalogArea, ResearchReport } from '../types/catalog';
import { filterReports } from '../utils/catalogEngine';

interface CatalogBrowserProps {
  reports: ResearchReport[];
  onSelectReport: (reportId: string) => void;
  onPrintReport: (reportId: string) => void;
  onDeleteGeneratedReport: (reportId: string) => void;
  onOpenGenerator: () => void;
}

const AREA_FILTERS: Array<CatalogArea | 'All'> = [
  'All',
  'Safety & Capability',
  'Interpretability & Introspection',
  'Attractors & Honesty',
  'Open-Weight Models & Tokenizers',
  'Consciousness & Formal Tools',
  'Custom Deep Research',
];

export function CatalogBrowser({
  reports,
  onSelectReport,
  onPrintReport,
  onDeleteGeneratedReport,
  onOpenGenerator,
}: CatalogBrowserProps) {
  const [query, setQuery] = useState('');
  const [selectedArea, setSelectedArea] = useState<CatalogArea | 'All'>('All');
  const [selectedAnchor, setSelectedAnchor] = useState<string>('All');

  const allAnchors = useMemo(() => {
    const set = new Set<string>();
    for (const r of reports) {
      for (const a of r.anchors) set.add(a);
    }
    return Array.from(set).sort();
  }, [reports]);

  const filteredReports = useMemo(
    () =>
      filterReports(reports, {
        query,
        area: selectedArea,
        anchor: selectedAnchor,
      }),
    [reports, query, selectedArea, selectedAnchor]
  );

  const isDefaultUnfiltered =
    !query.trim() && selectedArea === 'All' && selectedAnchor === 'All';

  const leadReport = isDefaultUnfiltered ? filteredReports[0] : null;
  const catalogList = leadReport ? filteredReports.slice(1) : filteredReports;

  return (
    <main className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-9">
      {/* Institutional Archival Masthead */}
      <section className="pb-6 border-b border-stone-200">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5">
          <div className="max-w-3xl">
            <p className="text-xs font-mono tracking-wider text-stone-500 mb-2">
              ARCHIVAL RESEARCH CATALOG · REVISION 1.1 &amp; SESSIONS 1–4 RUN LOG
            </p>
            <h1 className="font-editorial text-3xl sm:text-[42px] font-medium tracking-tight text-[#141413] leading-[1.1]">
              Uncharted Fields Evidence Catalog
            </h1>
            <p className="mt-3 text-base text-stone-600 leading-relaxed max-w-2xl">
              Structured, provenance-tagged research dossiers indexing frontier capability
              measurements, safety evaluations, mechanistic introspection, open-weight lineages,
              and autonomous deep research reports.
            </p>
          </div>

          <div className="shrink-0 flex flex-col sm:items-end gap-1 text-xs font-mono text-stone-600 tabular-nums">
            <div>3,097 sources · 673 claims · 2,950 measurements</div>
            <div className="text-stone-500">
              245 anchors · 111 open gaps · 787 / 2,000 credits logged
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Search & Domain Filter Bar */}
      <section aria-label="Catalog filters" className="py-5 border-b border-stone-200 space-y-3.5">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative flex-1">
            <label htmlFor="catalog-search" className="sr-only">
              Search dossiers, models, arXiv IDs, or claims
            </label>
            <Search
              className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="catalog-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search dossiers by topic, model, arXiv ID, or anchor (e.g. ARC-AGI-3, METR, 2601.01828, Qwen3.5)..."
              className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-stone-200 rounded-md text-[#141413] placeholder:text-stone-400 focus:outline-none focus:border-[#1E3A8A] focus:ring-1 focus:ring-[#1E3A8A]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="anchor-select" className="text-xs font-medium text-stone-600 whitespace-nowrap">
              Anchor
            </label>
            <select
              id="anchor-select"
              value={selectedAnchor}
              onChange={(e) => setSelectedAnchor(e.target.value)}
              className="py-2.5 pl-3 pr-8 text-sm bg-white border border-stone-200 rounded-md text-[#141413] font-mono focus:outline-none focus:border-[#1E3A8A]"
            >
              <option value="All">All Anchors ({allAnchors.length})</option>
              {allAnchors.map((anchor) => (
                <option key={anchor} value={anchor}>
                  {anchor}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div
          role="group"
          aria-label="Filter reports by research area"
          className="flex flex-wrap items-center gap-1.5"
        >
          {AREA_FILTERS.map((area) => {
            const isSelected = selectedArea === area;
            const count =
              area === 'All'
                ? reports.length
                : reports.filter((r) => r.area === area).length;
            if (area === 'Custom Deep Research' && count === 0) return null;
            return (
              <button
                key={area}
                type="button"
                onClick={() => setSelectedArea(area)}
                aria-pressed={isSelected}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] ${
                  isSelected
                    ? 'bg-[#141413] text-white'
                    : 'bg-[#F1EFEA] text-stone-700 hover:bg-stone-200/80 hover:text-[#141413]'
                }`}
              >
                {area} <span className="font-mono opacity-75 ml-1 tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Tier 1: Lead Featured Dossier (when unfiltered) */}
      {leadReport && (
        <section aria-label="Featured lead dossier" className="py-7 border-b border-stone-200">
          <div className="bg-white border border-stone-200 rounded-lg p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-stone-500 mb-3">
              <span>
                LEAD DOSSIER · {leadReport.id} · {leadReport.trackLabel} ·{' '}
                {leadReport.publishedDate}
              </span>
              <span>
                {leadReport.verificationLabel} · {leadReport.citationIds.length} citations ·{' '}
                {leadReport.readMinutes} min read
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              <div className="lg:col-span-7">
                <h2 className="font-editorial text-2xl sm:text-3xl font-medium text-[#141413] leading-tight">
                  <button
                    type="button"
                    onClick={() => onSelectReport(leadReport.id)}
                    className="text-left hover:text-[#1E3A8A] transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A]"
                  >
                    {leadReport.title}
                  </button>
                </h2>
                <p className="mt-3 text-sm sm:text-[15.5px] text-stone-600 leading-relaxed">
                  {leadReport.executiveSummary}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-mono text-stone-500">
                  <span>Anchors: {leadReport.anchors.join(' · ')}</span>
                  <span aria-hidden="true">/</span>
                  <span>{leadReport.sections.length} structured sections</span>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onSelectReport(leadReport.id)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#172D6B] rounded-md transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
                  >
                    <span>Read Full Cited Dossier</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onPrintReport(leadReport.id)}
                    aria-label={`Open printable PDF view for ${leadReport.id}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-stone-700 bg-white border border-stone-200 hover:border-stone-300 rounded-md transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
                  >
                    <Printer className="w-4 h-4" aria-hidden="true" />
                    <span>Print / PDF</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-stone-200 pt-5 lg:pt-0 lg:pl-7 space-y-3">
                <p className="text-xs font-mono text-stone-500">KEY MEASUREMENTS</p>
                <dl className="grid grid-cols-2 gap-x-5 gap-y-4">
                  {leadReport.keyMetrics.map((metric) => (
                    <div key={metric.label} className="pb-3 border-b border-stone-100">
                      <dt className="text-xs text-stone-500">{metric.label}</dt>
                      <dd className="mt-0.5 font-mono text-lg sm:text-xl font-semibold text-[#141413] tabular-nums">
                        {metric.value}
                      </dd>
                      <dd className="text-[11px] text-stone-500 mt-0.5 leading-snug">
                        {metric.context}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Tier 2: Catalog Dossier Index Grid */}
      <section aria-label="Research catalog dossiers" className="pt-10">
        <div className="flex items-baseline justify-between mb-6">
          <h2 className="font-editorial text-xl sm:text-2xl font-medium text-[#141413]">
            {isDefaultUnfiltered ? 'Catalog Dossiers' : `Matching Dossiers (${filteredReports.length})`}
          </h2>
          <span className="text-xs font-mono text-stone-500 tabular-nums">
            Showing {filteredReports.length} of {reports.length} reports
          </span>
        </div>

        {filteredReports.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-lg p-12 text-center">
            <h3 className="font-editorial text-xl font-medium text-[#141413]">
              No matching dossiers in the catalog
            </h3>
            <p className="mt-2 text-sm text-stone-600 max-w-md mx-auto">
              Clear your search filter or launch an autonomous Deep Research run to synthesize a
              new cited dossier on this topic.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSelectedArea('All');
                  setSelectedAnchor('All');
                }}
                className="px-4 py-2 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-md transition-colors"
              >
                Reset Filters
              </button>
              <button
                type="button"
                onClick={onOpenGenerator}
                className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#172D6B] rounded-md transition-colors"
              >
                Generate New Report
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {catalogList.map((report) => {
              const totalCitations =
                report.citationIds.length + (report.customCitations?.length ?? 0);
              return (
                <article
                  key={report.id}
                  className="bg-white border border-stone-200 rounded-lg p-6 flex flex-col justify-between hover:border-stone-300 transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs font-mono text-stone-500 mb-3">
                      <span className="truncate">
                        {report.id} · {report.area}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {totalCitations} {totalCitations === 1 ? 'cite' : 'cites'}
                      </span>
                    </div>

                    <h3 className="font-editorial text-xl font-medium text-[#141413] leading-snug">
                      <button
                        type="button"
                        onClick={() => onSelectReport(report.id)}
                        className="text-left hover:text-[#1E3A8A] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
                      >
                        {report.title}
                      </button>
                    </h3>

                    <p className="mt-2.5 text-sm text-stone-600 leading-relaxed line-clamp-3">
                      {report.executiveSummary}
                    </p>

                    {report.keyMetrics.length > 0 && (
                      <div className="mt-5 pt-4 border-t border-stone-100 grid grid-cols-2 gap-3">
                        {report.keyMetrics.slice(0, 2).map((m) => (
                          <div key={m.label}>
                            <div className="text-[11px] text-stone-500 truncate">{m.label}</div>
                            <div className="font-mono text-sm font-semibold text-[#141413] tabular-nums mt-0.5">
                              {m.value}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-6 pt-4 border-t border-stone-200 flex items-center justify-between gap-3">
                    <div className="text-xs font-mono text-stone-500 truncate">
                      {report.publishedDate} · {report.verificationLabel}
                      {report.isGenerated && ' · Live run'}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {report.isGenerated && (
                        <button
                          type="button"
                          onClick={() => onDeleteGeneratedReport(report.id)}
                          aria-label={`Delete generated report ${report.id}`}
                          className="p-1.5 text-stone-400 hover:text-red-700 transition-colors rounded"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onPrintReport(report.id)}
                        aria-label={`Print or export PDF for ${report.id}: ${report.title}`}
                        className="p-1.5 text-stone-500 hover:text-[#1E3A8A] transition-colors rounded focus-visible:outline-2 focus-visible:outline-[#1E3A8A]"
                      >
                        <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectReport(report.id)}
                        aria-label={`Open dossier ${report.id}: ${report.title}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] hover:underline whitespace-nowrap"
                      >
                        <span>Open</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
