import type { CitationRecord, ResearchReport } from '../types/catalog';

export interface PrintExportOptions {
  includeExecutiveSummary: boolean;
  includeKeyMetrics: boolean;
  includeProvenanceNotes: boolean;
  includeResearchTrace: boolean;
  density: 'archival' | 'compact';
}

export const DEFAULT_PRINT_OPTIONS: PrintExportOptions = {
  includeExecutiveSummary: true,
  includeKeyMetrics: true,
  includeProvenanceNotes: true,
  includeResearchTrace: false,
  density: 'archival',
};

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInlineMarkdownToHtml(raw: string): string {
  let html = escapeHtml(raw);
  // Markdown links [label](https://...)
  html = html.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  );
  // Inline code
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  // Bold + italic
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  // Numeric citations [16] -> clean superscripts
  html = html.replace(/\[(\d+)\]/g, '<sup class="cite">[$1]</sup>');
  return html;
}

/**
 * Converts section markdown (paragraphs, bullet/ordered lists, GFM tables)
 * into clean, print-ready semantic HTML without external runtime dependencies.
 */
export function markdownBlockToPrintHtml(markdown: string): string {
  const lines = markdown.trim().split(/\r?\n/);
  const output: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }

    // Markdown table
    if (
      line.startsWith('|') &&
      i + 1 < lines.length &&
      /^\|[\s:|-]+\|?$/.test(lines[i + 1].trim())
    ) {
      const headers = line
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((cell) => cell.trim());
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const rowCells = lines[i]
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.trim());
        rows.push(rowCells);
        i += 1;
      }
      output.push(
        `<table><thead><tr>${headers
          .map((h) => `<th>${formatInlineMarkdownToHtml(h)}</th>`)
          .join('')}</tr></thead><tbody>${rows
          .map(
            (r) =>
              `<tr>${r.map((c) => `<td>${formatInlineMarkdownToHtml(c)}</td>`).join('')}</tr>`
          )
          .join('')}</tbody></table>`
      );
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      output.push(
        `<ul>${items.map((item) => `<li>${formatInlineMarkdownToHtml(item)}</li>`).join('')}</ul>`
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      output.push(
        `<ol>${items.map((item) => `<li>${formatInlineMarkdownToHtml(item)}</li>`).join('')}</ol>`
      );
      continue;
    }

    // Sub-headings (###)
    const subheadMatch = line.match(/^#{3,4}\s+(.+)$/);
    if (subheadMatch) {
      output.push(`<h3>${formatInlineMarkdownToHtml(subheadMatch[1])}</h3>`);
      i += 1;
      continue;
    }

    // Paragraph (gather consecutive non-special lines)
    const paraLines: string[] = [line];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('|') &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^#{1,4}\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    output.push(`<p>${formatInlineMarkdownToHtml(paraLines.join(' '))}</p>`);
  }

  return output.join('\n');
}

/**
 * Generates a complete, self-contained, offline-readable archival HTML document
 * styled for crisp US Letter / A4 PDF printing.
 */
export function buildPrintableReportHtml(
  report: ResearchReport,
  orderedCitations: CitationRecord[],
  options: PrintExportOptions = DEFAULT_PRINT_OPTIONS
): string {
  const exportedDate = new Date().toISOString().slice(0, 10);
  const bodyFontSize = options.density === 'compact' ? '10pt' : '10.75pt';
  const bodyLineHeight = options.density === 'compact' ? '1.52' : '1.68';
  const sectionGap = options.density === 'compact' ? '1.1rem' : '1.65rem';

  const metricsHtml =
    options.includeKeyMetrics && report.keyMetrics.length > 0
      ? `<section class="metrics-grid">
          ${report.keyMetrics
            .map(
              (m) => `<div class="metric-cell">
                <div class="metric-label">${escapeHtml(m.label)}</div>
                <div class="metric-value">${escapeHtml(m.value)}</div>
                <div class="metric-context">${escapeHtml(m.context)}</div>
              </div>`
            )
            .join('')}
        </section>`
      : '';

  const summaryHtml = options.includeExecutiveSummary
    ? `<section class="summary-block">
        <div class="kicker">Executive Summary</div>
        <p class="summary-text">${escapeHtml(report.executiveSummary)}</p>
      </section>`
    : '';

  const sectionsHtml = report.sections
    .map((section) => {
      const calloutHtml = section.callout
        ? `<div class="callout">
            <div class="callout-title">${escapeHtml(section.callout.title)}</div>
            <p>${escapeHtml(section.callout.body)}</p>
          </div>`
        : '';
      return `<section class="report-section">
        <h2>${escapeHtml(section.heading)}</h2>
        ${markdownBlockToPrintHtml(section.bodyMarkdown)}
        ${calloutHtml}
      </section>`;
    })
    .join('\n');

  const caveatsHtml =
    report.caveats.length > 0
      ? `<section class="report-section">
          <h2>Caveats &amp; Verification Boundaries</h2>
          <ul>
            ${report.caveats.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}
          </ul>
        </section>`
      : '';

  const traceHtml =
    options.includeResearchTrace && report.proofOfWorkSteps && report.proofOfWorkSteps.length > 0
      ? `<section class="report-section">
          <h2>Research Provenance Trace</h2>
          <ol class="trace-list">
            ${report.proofOfWorkSteps
              .map(
                (step) =>
                  `<li><strong>${escapeHtml(step.title)}:</strong> ${escapeHtml(step.detail)}</li>`
              )
              .join('')}
          </ol>
        </section>`
      : '';

  const citationsHtml =
    orderedCitations.length > 0
      ? `<section class="report-section bibliography">
          <h2>Cited Sources &amp; Provenance (${orderedCitations.length})</h2>
          <ol class="citation-list">
            ${orderedCitations
              .map((c) => {
                const metaParts = [
                  c.orgOrAuthors,
                  c.date,
                  c.identifier,
                  c.type,
                  c.opened,
                  c.label,
                ].filter(Boolean);
                const noteLine =
                  options.includeProvenanceNotes && c.note
                    ? `<div class="citation-note">${escapeHtml(c.note)}</div>`
                    : '';
                return `<li class="citation-item">
                  <div class="citation-head">
                    <span class="citation-num">[${c.id}]</span>
                    <strong>${escapeHtml(c.title)}</strong>
                  </div>
                  <div class="citation-meta">${escapeHtml(metaParts.join(' · '))}</div>
                  ${noteLine}
                  <div class="citation-url">${escapeHtml(c.url)}</div>
                </li>`;
              })
              .join('')}
          </ol>
        </section>`
      : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(report.id)} — ${escapeHtml(report.title)} | Uncharted Fields</title>
  <style>
    @page { size: auto; margin: 16mm 18mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 2rem 1rem;
      background: #F5F3EF;
      color: #141413;
      font-family: Georgia, "Times New Roman", serif;
      font-size: ${bodyFontSize};
      line-height: ${bodyLineHeight};
    }
    .sheet {
      max-width: 816px;
      margin: 0 auto;
      background: #FFFFFF;
      border: 1px solid #D6D3CD;
      padding: 44px 52px;
    }
    .masthead {
      border-bottom: 2px solid #141413;
      padding-bottom: 14px;
      margin-bottom: 22px;
    }
    .masthead-top {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 8.5pt;
      color: #57534E;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    h1 {
      margin: 12px 0 6px;
      font-size: 22pt;
      line-height: 1.18;
      font-weight: 600;
      color: #141413;
    }
    .subtitle {
      margin: 0 0 12px;
      font-size: 11.5pt;
      line-height: 1.45;
      color: #44403C;
    }
    .meta-strip {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 8.5pt;
      color: #57534E;
    }
    .kicker {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 8pt;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #57534E;
      margin-bottom: 6px;
    }
    .summary-block {
      background: #FAF9F6;
      border: 1px solid #E7E5E0;
      padding: 14px 18px;
      margin-bottom: ${sectionGap};
      break-inside: avoid;
    }
    .summary-text { margin: 0; color: #1C1917; }
    .metrics-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
      padding: 12px 0;
      margin-bottom: ${sectionGap};
      border-top: 1px solid #D6D3CD;
      border-bottom: 1px solid #D6D3CD;
      break-inside: avoid;
    }
    .metric-label { font-family: -apple-system, BlinkMacSystemFont, sans-serif; font-size: 8pt; color: #57534E; }
    .metric-value { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13.5pt; font-weight: 700; color: #141413; margin: 2px 0; }
    .metric-context { font-family: -apple-system, BlinkMacSystemFont, sans-serif; font-size: 7.5pt; color: #57534E; line-height: 1.3; }
    .report-section { margin-bottom: ${sectionGap}; }
    h2 {
      font-size: 13.5pt;
      font-weight: 600;
      color: #141413;
      margin: 0 0 10px;
      padding-bottom: 4px;
      border-bottom: 1px solid #E7E5E0;
      break-after: avoid;
    }
    h3 { font-size: 11pt; font-weight: 600; margin: 14px 0 6px; break-after: avoid; }
    p { margin: 0 0 10px; color: #292524; }
    ul, ol { margin: 0 0 10px; padding-left: 20px; color: #292524; }
    li { margin-bottom: 5px; }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.85em;
      background: #F5F3EF;
      padding: 1px 4px;
      border-radius: 2px;
    }
    sup.cite {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 7.5pt;
      color: #1E3A8A;
      font-weight: 600;
      margin-left: 1px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 14px 0;
      font-family: -apple-system, BlinkMacSystemFont, sans-serif;
      font-size: 8.75pt;
      break-inside: avoid;
    }
    th, td {
      text-align: left;
      padding: 6px 8px;
      border-bottom: 1px solid #E7E5E0;
      vertical-align: top;
    }
    th {
      background: #F5F3EF;
      border-bottom: 1px solid #A8A29E;
      font-weight: 600;
      color: #141413;
    }
    .callout {
      margin-top: 12px;
      padding: 10px 14px;
      background: #FAF9F6;
      border: 1px solid #D6D3CD;
      break-inside: avoid;
    }
    .callout-title {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 8.5pt;
      font-weight: 700;
      color: #141413;
      margin-bottom: 4px;
    }
    .callout p { margin: 0; font-size: 9.25pt; }
    .citation-list { list-style: none; padding-left: 0; }
    .citation-item {
      padding: 7px 0;
      border-bottom: 1px solid #E7E5E0;
      break-inside: avoid;
    }
    .citation-num {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: #1E3A8A;
      font-weight: 700;
      margin-right: 6px;
    }
    .citation-meta {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 8pt;
      color: #57534E;
      margin-top: 2px;
    }
    .citation-note {
      font-size: 8.75pt;
      color: #44403C;
      margin-top: 3px;
    }
    .citation-url {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 7.5pt;
      color: #1E3A8A;
      word-break: break-all;
      margin-top: 2px;
    }
    .colophon {
      margin-top: 24px;
      padding-top: 10px;
      border-top: 1px solid #141413;
      display: flex;
      justify-content: space-between;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 8pt;
      color: #57534E;
    }
    @media print {
      body { background: #FFFFFF; padding: 0; }
      .sheet { border: none; padding: 0; max-width: none; }
    }
  </style>
</head>
<body>
  <main class="sheet">
    <header class="masthead">
      <div class="masthead-top">
        <span>Uncharted Fields Research Catalog · Archival Dossier</span>
        <span>${escapeHtml(report.id)} · ${escapeHtml(report.publishedDate)}</span>
      </div>
      <h1>${escapeHtml(report.title)}</h1>
      <p class="subtitle">${escapeHtml(report.subtitle)}</p>
      <div class="meta-strip">
        ${escapeHtml(report.area)} · ${escapeHtml(report.trackLabel)} · ${escapeHtml(
    report.verificationLabel
  )} (${escapeHtml(report.tier)} tier) · Anchors: ${escapeHtml(
    report.anchors.join(', ')
  )} · ${orderedCitations.length} citations
      </div>
    </header>
    ${summaryHtml}
    ${metricsHtml}
    ${sectionsHtml}
    ${caveatsHtml}
    ${traceHtml}
    ${citationsHtml}
    <footer class="colophon">
      <span>Accession ${escapeHtml(report.id)} · Uncharted Fields Evidence Catalog</span>
      <span>Exported ${exportedDate} · ${orderedCitations.length} indexed citations</span>
    </footer>
  </main>
</body>
</html>`;
}
