import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Network,
  Printer,
  Sparkles,
} from 'lucide-react';
import { Fragment, useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { CITATION_MAP } from '../data/citations';
import type { CitationRecord, ResearchReport } from '../types/catalog';
import { buildReportMarkdownExport } from '../utils/catalogEngine';

interface ReportReaderProps {
  report: ResearchReport;
  onBack: () => void;
  onOpenPrintView: () => void;
  onOpenInNetwork: (reportId: string) => void;
}

/**
 * Renders markdown prose cleanly while upgrading inline numeric citations like [16]
 * into accessible interactive superscript buttons linked to the Margin Inspector.
 */
function CitedMarkdown({
  markdown,
  onSelectCitation,
  citationLookup,
}: {
  markdown: string;
  onSelectCitation: (id: number) => void;
  citationLookup: Map<number, CitationRecord>;
}) {
  const renderWithInlineCitations = (node: React.ReactNode): React.ReactNode => {
    if (typeof node === 'string') {
      const parts = node.split(/(\[\d+\])/g);
      return parts.map((part, idx) => {
        const match = part.match(/^\[(\d+)\]$/);
        if (match) {
          const id = Number(match[1]);
          if (citationLookup.has(id)) {
            return (
              <sup key={`${id}-${idx}`} className="mx-0.5">
                <button
                  type="button"
                  onClick={() => onSelectCitation(id)}
                  aria-label={`Inspect citation ${id}`}
                  className="font-mono text-[11px] font-semibold text-[#1E3A8A] hover:text-[#141413] hover:underline px-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1E3A8A]"
                >
                  [{id}]
                </button>
              </sup>
            );
          }
        }
        return <Fragment key={idx}>{part}</Fragment>;
      });
    }
    if (Array.isArray(node)) {
      return node.map((child, idx) => (
        <Fragment key={idx}>{renderWithInlineCitations(child)}</Fragment>
      ));
    }
    return node;
  };

  return (
    <div className="report-prose text-[15.5px]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => <p>{renderWithInlineCitations(children)}</p>,
          li: ({ children }) => <li>{renderWithInlineCitations(children)}</li>,
          td: ({ children }) => <td>{renderWithInlineCitations(children)}</td>,
          strong: ({ children }) => <strong>{renderWithInlineCitations(children)}</strong>,
          em: ({ children }) => <em>{renderWithInlineCitations(children)}</em>,
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#1E3A8A] underline decoration-blue-300 hover:decoration-[#1E3A8A] underline-offset-2"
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

export function ReportReader({
  report,
  onBack,
  onOpenPrintView,
  onOpenInNetwork,
}: ReportReaderProps) {
  const reportCitations = useMemo(() => {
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
    return map;
  }, [report]);

  const orderedCitations = useMemo(
    () => Array.from(reportCitations.values()).sort((a, b) => a.id - b.id),
    [reportCitations]
  );

  const [selectedCitationId, setSelectedCitationId] = useState<number | null>(
    orderedCitations[0]?.id ?? null
  );
  const [copiedState, setCopiedState] = useState<'idle' | 'copied'>('idle');
  const [showProofOfWork, setShowProofOfWork] = useState(false);

  useEffect(() => {
    setSelectedCitationId(orderedCitations[0]?.id ?? null);
    setShowProofOfWork(false);
    setCopiedState('idle');
  }, [report.id, orderedCitations]);

  const activeCitation =
    selectedCitationId !== null ? reportCitations.get(selectedCitationId) ?? null : null;

  const handleCopyMarkdown = async () => {
    const md = buildReportMarkdownExport(report, reportCitations);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedState('copied');
      setTimeout(() => setCopiedState('idle'), 2000);
    } catch {
      // Fallback download if clipboard blocked in sandbox
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${report.id.toLowerCase()}.md`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const handleDownloadJson = () => {
    const payload = {
      ...report,
      resolvedCitations: orderedCitations,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.id.toLowerCase()}-dossier.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
      {/* Contextual Return & Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-stone-200">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-stone-600 hover:text-[#141413] transition-colors focus-visible:outline-2 focus-visible:outline-[#1E3A8A]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Catalog</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenInNetwork(report.id)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 hover:border-stone-300 rounded-md transition-colors whitespace-nowrap"
          >
            <Network className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Citation Graph</span>
          </button>
          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 hover:border-stone-300 rounded-md transition-colors whitespace-nowrap"
          >
            {copiedState === 'copied' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Copied Markdown</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copy Markdown</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 hover:border-stone-300 rounded-md transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={onOpenPrintView}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#1E3A8A] hover:bg-[#172D6B] rounded-md transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print / PDF View</span>
          </button>
        </div>
      </div>

      {/* Editorial Dossier Header */}
      <header className="py-8 border-b border-stone-200">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-stone-500 mb-3">
          <span className="font-semibold text-[#141413]">{report.id}</span>
          <span aria-hidden="true">·</span>
          <span>{report.area}</span>
          <span aria-hidden="true">·</span>
          <span>{report.trackLabel}</span>
          <span aria-hidden="true">·</span>
          <span>Updated {report.publishedDate}</span>
          <span aria-hidden="true">·</span>
          <span>
            {report.verificationLabel} ({report.tier} tier)
          </span>
        </div>

        <h1 className="font-editorial text-3xl sm:text-4xl lg:text-[42px] font-medium text-[#141413] leading-[1.15] max-w-4xl">
          {report.title}
        </h1>
        <p className="mt-3 text-base sm:text-lg text-stone-600 max-w-3xl leading-relaxed">
          {report.subtitle}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-stone-500">
          <span>Anchors: {report.anchors.join(' · ')}</span>
          <span aria-hidden="true">/</span>
          <span className="tabular-nums">{orderedCitations.length} indexed citations</span>
          <span aria-hidden="true">/</span>
          <span className="tabular-nums">{report.readMinutes} min read</span>
        </div>

        {/* Full-width 4-Column Quantitative Strip */}
        {report.keyMetrics.length > 0 && (
          <dl className="mt-8 pt-6 border-t border-stone-200 grid grid-cols-2 lg:grid-cols-4 gap-6">
            {report.keyMetrics.map((metric) => (
              <div key={metric.label}>
                <dt className="text-xs text-stone-500">{metric.label}</dt>
                <dd className="mt-1 font-mono text-2xl font-semibold text-[#141413] tabular-nums">
                  {metric.value}
                </dd>
                <dd className="mt-0.5 text-xs text-stone-500">{metric.context}</dd>
              </div>
            ))}
          </dl>
        )}
      </header>

      {/* 3-Column Asymmetric Editorial Reading Canvas */}
      <div className="pt-10 grid grid-cols-1 lg:grid-cols-[210px_minmax(0,1fr)_330px] gap-8 lg:gap-10 items-start">
        {/* Left Sticky Table of Contents Rail */}
        <aside aria-label="Report contents" className="hidden lg:block sticky top-24 space-y-6">
          <div>
            <h2 className="font-sans text-xs font-semibold tracking-wider uppercase text-stone-500 mb-3">
              Contents
            </h2>
            <nav className="space-y-2 text-sm">
              <a
                href="#executive-summary"
                className="block text-stone-600 hover:text-[#1E3A8A] transition-colors"
              >
                Executive Summary
              </a>
              {report.sections.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="block text-stone-600 hover:text-[#1E3A8A] transition-colors leading-snug"
                >
                  {section.heading}
                </a>
              ))}
              {report.caveats.length > 0 && (
                <a
                  href="#caveats"
                  className="block text-stone-600 hover:text-[#1E3A8A] transition-colors"
                >
                  Caveats &amp; Boundaries
                </a>
              )}
              <a
                href="#sources-ledger"
                className="block text-stone-600 hover:text-[#1E3A8A] transition-colors"
              >
                Sources ({orderedCitations.length})
              </a>
            </nav>
          </div>

          {report.proofOfWorkSteps && report.proofOfWorkSteps.length > 0 && (
            <div className="pt-5 border-t border-stone-200">
              <button
                type="button"
                onClick={() => setShowProofOfWork((v) => !v)}
                className="w-full text-left text-xs font-medium text-[#1E3A8A] hover:underline flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {showProofOfWork ? 'Hide' : 'View'} Research Trace ({report.proofOfWorkSteps.length})
                </span>
              </button>
            </div>
          )}
        </aside>

        {/* Center 65-75ch Editorial Reading Column */}
        <article className="bg-white border border-stone-200 rounded-lg p-6 sm:p-10 min-w-0">
          {showProofOfWork && report.proofOfWorkSteps && report.proofOfWorkSteps.length > 0 && (
            <div className="mb-8 p-5 bg-[#F9F8F6] border border-stone-200 rounded-md">
              <h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-stone-600 mb-3">
                Research Trace (
                {report.generationMode === 'deep-research'
                  ? 'Deep Research Agent'
                  : report.generationMode === 'offline-archive'
                  ? 'Offline Local Archive Synthesis'
                  : 'Grounded Synthesis'}
                )
              </h2>
              <ol className="space-y-2.5 text-xs text-stone-700">
                {report.proofOfWorkSteps.map((step, i) => (
                  <li key={step.id} className="pb-2 border-b border-stone-200/70 last:border-b-0 last:pb-0">
                    <span className="font-mono text-stone-500 mr-2 tabular-nums">
                      {String(i + 1).padStart(2, '0')}.
                    </span>
                    <span className="font-semibold text-[#141413] mr-2">{step.title}:</span>
                    <span>{step.detail}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Executive Summary */}
          <section id="executive-summary" className="pb-8 border-b border-stone-200">
            <p className="text-xs font-mono text-stone-500 mb-2">EXECUTIVE SUMMARY</p>
            <p className="text-base sm:text-[17px] leading-[1.75] text-[#141413]">
              {report.executiveSummary}
            </p>
          </section>

          {/* Main Report Sections */}
          <div className="divide-y divide-stone-200">
            {report.sections.map((section) => (
              <section key={section.id} id={section.id} className="py-8 scroll-mt-24">
                <h2 className="font-editorial text-xl sm:text-2xl font-medium text-[#141413] mb-4">
                  {section.heading}
                </h2>
                <CitedMarkdown
                  markdown={section.bodyMarkdown}
                  onSelectCitation={setSelectedCitationId}
                  citationLookup={reportCitations}
                />

                {section.callout && (
                  <div className="mt-6 p-5 bg-[#F7F5F0] border border-stone-200 rounded-md">
                    <div className="flex items-center gap-2 text-xs font-mono font-semibold text-[#141413] mb-1.5">
                      <AlertTriangle
                        className={`w-3.5 h-3.5 shrink-0 ${
                          section.callout.kind === 'conflict'
                            ? 'text-amber-700'
                            : section.callout.kind === 'caveat'
                            ? 'text-red-700'
                            : 'text-[#1E3A8A]'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{section.callout.title}</span>
                    </div>
                    <p className="text-sm text-stone-700 leading-relaxed">{section.callout.body}</p>
                  </div>
                )}
              </section>
            ))}
          </div>

          {/* Caveats & Verification Boundaries */}
          {report.caveats.length > 0 && (
            <section id="caveats" className="pt-8 border-t border-stone-200 scroll-mt-24">
              <h2 className="font-editorial text-xl font-medium text-[#141413] mb-3">
                Caveats &amp; Verification Boundaries
              </h2>
              <ul className="space-y-2.5 text-sm text-stone-700 list-disc pl-5">
                {report.caveats.map((caveat, index) => (
                  <li key={index} className="leading-relaxed">
                    {caveat}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Complete In-Page Sources Footnote Block */}
          <section id="sources-ledger" className="mt-10 pt-8 border-t border-stone-200 scroll-mt-24">
            <h2 className="font-editorial text-xl font-medium text-[#141413] mb-4">
              Cited Sources &amp; Provenance ({orderedCitations.length})
            </h2>
            <ol className="space-y-3 text-sm">
              {orderedCitations.map((citation) => {
                const isSelected = citation.id === selectedCitationId;
                return (
                  <li
                    key={citation.id}
                    className={`p-3 rounded-md border transition-colors ${
                      isSelected
                        ? 'bg-blue-50/50 border-[#1E3A8A]/40'
                        : 'bg-[#F9F8F6] border-stone-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => setSelectedCitationId(citation.id)}
                          className="text-left font-medium text-[#141413] hover:text-[#1E3A8A] transition-colors"
                        >
                          <span className="font-mono text-xs text-[#1E3A8A] mr-2 tabular-nums">
                            [{citation.id}]
                          </span>
                          {citation.title}
                        </button>
                        <div className="mt-1 text-xs font-mono text-stone-500">
                          {citation.orgOrAuthors ? `${citation.orgOrAuthors} · ` : ''}
                          {citation.date ? `${citation.date} · ` : ''}
                          {citation.type} · {citation.opened} · {citation.label}
                        </div>
                      </div>
                      <a
                        href={citation.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open external source ${citation.id}: ${citation.title}`}
                        className="shrink-0 p-1.5 text-stone-500 hover:text-[#1E3A8A]"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        </article>

        {/* Right Sticky Margin Notes & Citation Inspector */}
        <aside
          aria-label="Citation inspector"
          className="lg:sticky lg:top-24 space-y-5"
        >
          <div className="bg-white border border-stone-200 rounded-lg p-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-200">
              <div className="flex items-center gap-1.5 text-xs font-mono font-semibold text-stone-600">
                <BookOpen className="w-3.5 h-3.5 text-[#1E3A8A]" aria-hidden="true" />
                <span>CITATION INSPECTOR</span>
              </div>
              {activeCitation && (
                <span className="font-mono text-xs text-[#1E3A8A] font-semibold tabular-nums">
                  Source [{activeCitation.id}]
                </span>
              )}
            </div>

            {activeCitation ? (
              <div className="pt-4 space-y-3">
                <h3 className="font-editorial text-base font-medium text-[#141413] leading-snug">
                  {activeCitation.title}
                </h3>

                <dl className="space-y-2 text-xs border-t border-stone-100 pt-3">
                  {activeCitation.orgOrAuthors && (
                    <div>
                      <dt className="text-stone-400 font-mono">AUTHORS / ORG</dt>
                      <dd className="text-stone-800 mt-0.5">{activeCitation.orgOrAuthors}</dd>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <dt className="text-stone-400 font-mono">SOURCE TYPE</dt>
                      <dd className="text-stone-800 mt-0.5">{activeCitation.type}</dd>
                    </div>
                    <div>
                      <dt className="text-stone-400 font-mono">ACCESS DEPTH</dt>
                      <dd className="text-stone-800 mt-0.5">{activeCitation.opened}</dd>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <dt className="text-stone-400 font-mono">EVIDENCE LABEL</dt>
                      <dd className="text-stone-800 font-medium mt-0.5">{activeCitation.label}</dd>
                    </div>
                    {activeCitation.date && (
                      <div>
                        <dt className="text-stone-400 font-mono">DATE</dt>
                        <dd className="text-stone-800 mt-0.5">{activeCitation.date}</dd>
                      </div>
                    )}
                  </div>
                  {activeCitation.identifier && (
                    <div>
                      <dt className="text-stone-400 font-mono">IDENTIFIER</dt>
                      <dd className="text-stone-800 font-mono mt-0.5 break-all">
                        {activeCitation.identifier}
                      </dd>
                    </div>
                  )}
                </dl>

                {activeCitation.note && (
                  <div className="pt-3 border-t border-stone-100">
                    <div className="text-[11px] font-mono text-stone-400 mb-1">PROVENANCE NOTE</div>
                    <p className="text-xs text-stone-700 leading-relaxed">{activeCitation.note}</p>
                  </div>
                )}

                <div className="pt-3 border-t border-stone-100">
                  <a
                    href={activeCitation.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E3A8A] hover:underline"
                  >
                    <span>Visit Primary Source</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            ) : (
              <p className="pt-4 text-xs text-stone-500">
                Click any inline superscript citation (e.g. [16]) in the report text to inspect its
                provenance record, access depth, and verifier caveats.
              </p>
            )}
          </div>

          {/* Quick Citation Switcher List */}
          {orderedCitations.length > 0 && (
            <div className="bg-[#F5F3EF] border border-stone-200 rounded-lg p-4">
              <div className="flex items-center gap-1.5 text-xs font-mono text-stone-600 mb-3">
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>QUICK FOOTNOTE INDEX</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {orderedCitations.map((c) => {
                  const active = c.id === selectedCitationId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCitationId(c.id)}
                      aria-label={`Select citation ${c.id}`}
                      aria-pressed={active}
                      className={`px-2 py-1 font-mono text-xs rounded transition-colors tabular-nums ${
                        active
                          ? 'bg-[#1E3A8A] text-white font-semibold'
                          : 'bg-white border border-stone-200 text-stone-700 hover:border-stone-400'
                      }`}
                    >
                      [{c.id}]
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
