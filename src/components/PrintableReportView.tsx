import { ArrowLeft, Download, Printer } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { CITATION_MAP } from '../data/citations';
import type { CitationRecord, ResearchReport } from '../types/catalog';
import {
  buildPrintableReportHtml,
  DEFAULT_PRINT_OPTIONS,
  type PrintExportOptions,
} from '../utils/printExport';

interface PrintableReportViewProps {
  report: ResearchReport;
  onBack: () => void;
}

function PrintableCitedMarkdown({ markdown }: { markdown: string }) {
  const renderWithSup = (node: React.ReactNode): React.ReactNode => {
    if (typeof node === 'string') {
      const parts = node.split(/(\[\d+\])/g);
      return parts.map((part, idx) => {
        if (/^\[\d+\]$/.test(part)) {
          return (
            <sup key={idx} className="font-mono text-[10px] font-semibold text-[#1E3A8A] ml-0.5">
              {part}
            </sup>
          );
        }
        return <Fragment key={idx}>{part}</Fragment>;
      });
    }
    if (Array.isArray(node)) {
      return node.map((child, idx) => <Fragment key={idx}>{renderWithSup(child)}</Fragment>);
    }
    return node;
  };

  return (
    <div className="report-prose printable-prose">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => <p>{renderWithSup(children)}</p>,
          li: ({ children }) => <li>{renderWithSup(children)}</li>,
          td: ({ children }) => <td>{renderWithSup(children)}</td>,
          strong: ({ children }) => <strong>{renderWithSup(children)}</strong>,
          em: ({ children }) => <em>{renderWithSup(children)}</em>,
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#1E3A8A] underline decoration-stone-300 underline-offset-2"
            >
              {children}
            </a>
          ),
        }}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
}

export function PrintableReportView({ report, onBack }: PrintableReportViewProps) {
  const [options, setOptions] = useState<PrintExportOptions>(DEFAULT_PRINT_OPTIONS);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const orderedCitations = useMemo(() => {
    const map = new Map<number, CitationRecord>();
    for (const id of report.citationIds) {
      const found = CITATION_MAP.get(id);
      if (found) map.set(id, found);
    }
    if (report.customCitations) {
      for (const custom of report.customCitations) {
        map.set(custom.id, custom);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.id - b.id);
  }, [report]);

  const handlePrintPdf = () => {
    setExportNotice('Opening system Print / Save as PDF dialog…');
    window.print();
    window.setTimeout(() => setExportNotice(null), 3500);
  };

  const handleDownloadPrintableHtml = () => {
    const html = buildPrintableReportHtml(report, orderedCitations, options);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.id.toLowerCase()}-printable-dossier.html`;
    a.click();
    URL.revokeObjectURL(url);
    setExportNotice(`Downloaded ${report.id.toLowerCase()}-printable-dossier.html`);
    window.setTimeout(() => setExportNotice(null), 3500);
  };

  const isCompact = options.density === 'compact';
  const hasTrace = Boolean(report.proofOfWorkSteps && report.proofOfWorkSteps.length > 0);
  const exportedDate = new Date().toISOString().slice(0, 10);

  return (
    <div className="min-h-screen bg-[#ECEAE4] print:bg-white">
      {/* Screen-only Print & Formatting Toolbar */}
      <div className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-stone-200 print:hidden">
        <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-[#141413] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1E3A8A]"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to Reader</span>
            </button>
            <span aria-hidden="true" className="text-stone-300 hidden sm:inline">
              |
            </span>
            <span className="font-mono text-xs text-stone-600 truncate hidden sm:inline">
              Print &amp; PDF Document Preview · {report.id}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPrintableHtml}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 hover:border-stone-300 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download Print HTML</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E3A8A] hover:bg-[#172D6B] rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Print / Save as PDF</span>
            </button>
          </div>
        </div>

        {/* Formatting Controls Bar */}
        <div className="border-t border-stone-100 bg-[#FAF9F6]">
          <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-stone-700">
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={options.includeExecutiveSummary}
                  onChange={(e) =>
                    setOptions((prev) => ({
                      ...prev,
                      includeExecutiveSummary: e.target.checked,
                    }))
                  }
                  className="rounded border-stone-300 text-[#1E3A8A] focus:ring-[#1E3A8A]"
                />
                <span>Executive Summary</span>
              </label>

              {report.keyMetrics.length > 0 && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={options.includeKeyMetrics}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, includeKeyMetrics: e.target.checked }))
                    }
                    className="rounded border-stone-300 text-[#1E3A8A] focus:ring-[#1E3A8A]"
                  />
                  <span>Key Measurements</span>
                </label>
              )}

              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={options.includeProvenanceNotes}
                  onChange={(e) =>
                    setOptions((prev) => ({
                      ...prev,
                      includeProvenanceNotes: e.target.checked,
                    }))
                  }
                  className="rounded border-stone-300 text-[#1E3A8A] focus:ring-[#1E3A8A]"
                />
                <span>Provenance Notes</span>
              </label>

              {hasTrace && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={options.includeResearchTrace}
                    onChange={(e) =>
                      setOptions((prev) => ({
                        ...prev,
                        includeResearchTrace: e.target.checked,
                      }))
                    }
                    className="rounded border-stone-300 text-[#1E3A8A] focus:ring-[#1E3A8A]"
                  />
                  <span>Research Trace</span>
                </label>
              )}
            </div>

            <div className="flex items-center gap-3">
              {exportNotice && (
                <span role="status" className="font-mono text-[11px] text-[#1E3A8A]">
                  {exportNotice}
                </span>
              )}
              <div
                role="group"
                aria-label="Page typography density"
                className="inline-flex items-center p-0.5 bg-stone-200/70 rounded-md"
              >
                <button
                  type="button"
                  onClick={() => setOptions((prev) => ({ ...prev, density: 'archival' }))}
                  aria-pressed={options.density === 'archival'}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors ${
                    options.density === 'archival'
                      ? 'bg-white text-[#141413] shadow-2xs'
                      : 'text-stone-600 hover:text-[#141413]'
                  }`}
                >
                  Archival
                </button>
                <button
                  type="button"
                  onClick={() => setOptions((prev) => ({ ...prev, density: 'compact' }))}
                  aria-pressed={options.density === 'compact'}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors ${
                    options.density === 'compact'
                      ? 'bg-white text-[#141413] shadow-2xs'
                      : 'text-stone-600 hover:text-[#141413]'
                  }`}
                >
                  Compact
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Centered Archival Monograph Paper Sheet */}
      <main className="py-6 sm:py-10 px-3 sm:px-6 print:p-0">
        <article
          id="printable-report-sheet"
          data-density={options.density}
          className={`max-w-[816px] mx-auto bg-white border border-stone-300 shadow-sm print:shadow-none print:border-0 print:max-w-none ${
            isCompact
              ? 'px-6 py-8 sm:px-11 sm:py-10 text-[13.5px]'
              : 'px-6 py-8 sm:px-14 sm:py-12 text-[14.5px]'
          }`}
        >
          {/* Institutional Monograph Header */}
          <header className="pb-5 border-b-2 border-[#141413]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-wider text-stone-500">
              <span>Uncharted Fields Research Catalog · Archival Dossier</span>
              <span className="font-semibold text-[#141413]">
                {report.id} · {report.publishedDate}
              </span>
            </div>

            <h1 className="mt-4 font-editorial text-2xl sm:text-[32px] font-semibold text-[#141413] leading-[1.16]">
              {report.title}
            </h1>

            <p className="mt-2.5 text-sm sm:text-[15.5px] text-stone-600 leading-relaxed">
              {report.subtitle}
            </p>

            <div className="mt-4 pt-3 border-t border-stone-200 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-stone-600">
              <span>{report.area}</span>
              <span aria-hidden="true">·</span>
              <span>{report.trackLabel}</span>
              <span aria-hidden="true">·</span>
              <span>
                {report.verificationLabel} ({report.tier} tier)
              </span>
              <span aria-hidden="true">·</span>
              <span>Anchors: {report.anchors.join(', ')}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{orderedCitations.length} citations</span>
            </div>
          </header>

          {/* Executive Summary */}
          {options.includeExecutiveSummary && (
            <section className="mt-6 p-4 sm:p-5 bg-[#FAF9F6] border border-stone-200 print-keep-together">
              <h2 className="font-mono text-[10.5px] uppercase tracking-widest text-stone-500 mb-1.5">
                Executive Summary
              </h2>
              <p className="text-[#1C1917] leading-[1.68]">{report.executiveSummary}</p>
            </section>
          )}

          {/* Key Quantitative Measurements */}
          {options.includeKeyMetrics && report.keyMetrics.length > 0 && (
            <section className="mt-6 py-4 border-y border-stone-300 print-keep-together">
              <h2 className="font-mono text-[10.5px] uppercase tracking-widest text-stone-500 mb-3">
                Key Quantitative Measurements
              </h2>
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {report.keyMetrics.map((metric) => (
                  <div key={metric.label}>
                    <dt className="text-[11px] text-stone-500">{metric.label}</dt>
                    <dd className="mt-0.5 font-mono text-lg font-bold text-[#141413] tabular-nums">
                      {metric.value}
                    </dd>
                    <dd className="mt-0.5 text-[11px] text-stone-600 leading-snug">
                      {metric.context}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {/* Compact Contents Outline */}
          <section className="mt-5 pb-4 border-b border-stone-200 print-keep-together">
            <div className="font-mono text-[10.5px] uppercase tracking-widest text-stone-500 mb-1.5">
              Contents
            </div>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-stone-700">
              {report.sections.map((section, idx) => (
                <span key={section.id} className="inline-flex items-baseline gap-2">
                  <span className="font-medium">{section.heading}</span>
                  {idx < report.sections.length - 1 && (
                    <span aria-hidden="true" className="text-stone-300">
                      ·
                    </span>
                  )}
                </span>
              ))}
            </div>
          </section>

          {/* Body Sections */}
          <div className={isCompact ? 'mt-5 space-y-6' : 'mt-7 space-y-8'}>
            {report.sections.map((section) => (
              <section key={section.id}>
                <h2 className="font-editorial text-lg sm:text-[21px] font-semibold text-[#141413] pb-1.5 mb-3 border-b border-stone-200 print-keep-after">
                  {section.heading}
                </h2>
                <PrintableCitedMarkdown markdown={section.bodyMarkdown} />

                {section.callout && (
                  <div className="mt-4 p-4 bg-[#FAF9F6] border border-stone-300 print-keep-together">
                    <div className="font-mono text-[11px] font-semibold text-[#141413] mb-1">
                      {section.callout.title}
                    </div>
                    <p className="text-[13px] text-stone-700 leading-relaxed">
                      {section.callout.body}
                    </p>
                  </div>
                )}
              </section>
            ))}
          </div>

          {/* Caveats & Verification Boundaries */}
          {report.caveats.length > 0 && (
            <section className="mt-8 pt-5 border-t border-stone-300 print-keep-together">
              <h2 className="font-editorial text-lg font-semibold text-[#141413] mb-2.5 print-keep-after">
                Caveats &amp; Verification Boundaries
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-[13.5px] text-stone-700">
                {report.caveats.map((caveat, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {caveat}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Optional Research Trace */}
          {options.includeResearchTrace &&
            report.proofOfWorkSteps &&
            report.proofOfWorkSteps.length > 0 && (
              <section className="mt-7 pt-5 border-t border-stone-200 print-keep-together">
                <h2 className="font-editorial text-lg font-semibold text-[#141413] mb-2.5 print-keep-after">
                  Research Provenance Trace
                </h2>
                <ol className="list-decimal pl-5 space-y-1.5 text-xs text-stone-700">
                  {report.proofOfWorkSteps.map((step) => (
                    <li key={step.id} className="leading-relaxed">
                      <strong className="text-[#141413]">{step.title}:</strong> {step.detail}
                    </li>
                  ))}
                </ol>
              </section>
            )}

          {/* Numbered Bibliography & Provenance Ledger */}
          {orderedCitations.length > 0 && (
            <section className="mt-8 pt-6 border-t-2 border-stone-300">
              <h2 className="font-editorial text-lg font-semibold text-[#141413] mb-3 print-keep-after">
                Cited Sources &amp; Provenance ({orderedCitations.length})
              </h2>
              <ol className="divide-y divide-stone-200">
                {orderedCitations.map((citation) => (
                  <li key={citation.id} className="py-2.5 print-keep-together">
                    <div className="text-[13px] leading-snug">
                      <span className="font-mono text-xs font-semibold text-[#1E3A8A] mr-2 tabular-nums">
                        [{citation.id}]
                      </span>
                      <span className="font-semibold text-[#141413]">{citation.title}</span>
                    </div>
                    <div className="mt-1 text-[11px] font-mono text-stone-500">
                      {[
                        citation.orgOrAuthors,
                        citation.date,
                        citation.identifier,
                        citation.type,
                        citation.opened,
                        citation.label,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                    {options.includeProvenanceNotes && citation.note && (
                      <p className="mt-1 text-xs text-stone-600 leading-relaxed">{citation.note}</p>
                    )}
                    <div className="mt-1 font-mono text-[10.5px] text-[#1E3A8A] break-all">
                      {citation.url}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* Archival Colophon */}
          <footer className="mt-8 pt-3 border-t border-[#141413] flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono text-stone-500">
            <span>
              Accession {report.id} · Uncharted Fields Research Catalog (Rev 1.1 &amp; Sessions 1–4)
            </span>
            <span className="tabular-nums">
              Formatted {exportedDate} · {orderedCitations.length} indexed citations
            </span>
          </footer>
        </article>
      </main>
    </div>
  );
}
