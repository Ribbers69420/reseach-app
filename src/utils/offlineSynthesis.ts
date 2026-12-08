import { MASTER_CITATIONS } from '../data/citations';
import {
  ACTIVE_CONFLICTS,
  MODEL_REGISTRY,
  RESEARCH_QUESTIONS,
  TOKENIZER_STUDIES,
  VERDICT_DELTAS,
} from '../data/evidenceTables';
import { SEEDED_REPORTS } from '../data/reports';
import type {
  CatalogArea,
  ReportSection,
  ResearchReport,
  ResearchTraceStep,
} from '../types/catalog';

export interface OfflineSynthesisRequest {
  prompt: string;
  titleOverride?: string;
  area: CatalogArea;
  anchors: string[];
  reportId: string;
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'that',
  'this',
  'what',
  'which',
  'where',
  'when',
  'does',
  'have',
  'into',
  'about',
  'across',
  'between',
  'under',
  'over',
  'more',
  'than',
  'their',
  'these',
  'those',
  'using',
  'based',
  'report',
  'audit',
  'check',
  'analysis',
  'compare',
  'verify',
  'primary',
  'sources',
  'claims',
]);

function extractSearchTerms(prompt: string, anchors: string[]): string[] {
  const words = prompt
    .toLowerCase()
    .replace(/[^a-z0-9.\-:/\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));

  const anchorTokens = anchors.flatMap((a) => {
    const clean = a.toLowerCase();
    const short = clean.replace(/^ufec:/, '');
    return [clean, short];
  });

  return Array.from(new Set([...anchorTokens, ...words]));
}

function scoreTextMatch(haystack: string, terms: string[]): number {
  const lower = haystack.toLowerCase();
  let score = 0;
  for (const term of terms) {
    if (lower.includes(term)) {
      // Exact anchor or arXiv-like token gets higher weight
      score += term.startsWith('ufec:') || /\d{4}\.\d{4}/.test(term) ? 4 : 2;
    }
  }
  return score;
}

/**
 * Generates a structured, fully cited catalog dossier entirely offline by
 * cross-referencing the bundled Uncharted Fields Rev 1.1 & Research Plan v0.1 dataset
 * (92 citations, 33 verdict deltas, 7 conflicts, 17 models, 4 tokenizer studies, 14 RQs).
 */
export function synthesizeOfflineArchiveReport(
  request: OfflineSynthesisRequest
): ResearchReport {
  const terms = extractSearchTerms(request.prompt, request.anchors);
  const traceSteps: ResearchTraceStep[] = [];

  traceSteps.push({
    id: 'offline-1',
    type: 'thought',
    title: 'Local archive query indexing',
    detail: `Extracted ${terms.length} lexical & anchor query terms (${terms.slice(0, 8).join(', ') || 'domain-wide sweep'}) across the offline Uncharted Fields dataset.`,
  });

  // 1. Match verdict deltas
  const scoredDeltas = VERDICT_DELTAS.map((d) => ({
    item: d,
    score:
      scoreTextMatch(`${d.anchor} ${d.checkId} ${d.finding} ${d.session}`, terms) +
      (request.anchors.some((a) => d.anchor.includes(a.replace('UFEC:', ''))) ? 3 : 0),
  }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map((x) => x.item);

  const matchedDeltas =
    scoredDeltas.length > 0
      ? scoredDeltas
      : VERDICT_DELTAS.filter((d) => {
          const linkedReport = SEEDED_REPORTS.find((r) => r.id === d.relatedReportId);
          return linkedReport?.area === request.area;
        }).slice(0, 6);

  // 2. Match active conflicts
  const matchedConflicts = ACTIVE_CONFLICTS.map((c) => ({
    item: c,
    score:
      scoreTextMatch(`${c.id} ${c.title} ${c.sideA} ${c.sideB} ${c.reconciliation}`, terms) +
      (c.area === request.area ? 2 : 0),
  }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.item);

  // 3. Match open-weight models & tokenizers
  const matchedModels = MODEL_REGISTRY.map((m) => ({
    item: m,
    score: scoreTextMatch(
      `${m.model} ${m.family} ${m.params} ${m.vocabConfig} ${m.repo} ${m.notes} ${m.conflictFlag ?? ''}`,
      terms
    ),
  }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((x) => x.item);

  const matchedTokenizers = TOKENIZER_STUDIES.filter(
    (t) =>
      scoreTextMatch(`${t.title} ${t.authors} ${t.arxivId} ${t.finding}`, terms) > 0 ||
      request.area === 'Open-Weight Models & Tokenizers'
  );

  // 4. Match research questions & existing seeded dossiers
  const matchedRqs = RESEARCH_QUESTIONS.map((rq) => ({
    item: rq,
    score: scoreTextMatch(`${rq.id} ${rq.question} ${rq.origin} ${rq.track}`, terms),
  }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((x) => x.item);

  const matchedCitations = MASTER_CITATIONS.map((c) => ({
    item: c,
    score: scoreTextMatch(
      `${c.title} ${c.orgOrAuthors ?? ''} ${c.identifier ?? ''} ${c.note ?? ''}`,
      terms
    ),
  }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map((x) => x.item);

  // Aggregate unique master citation IDs referenced across matched records
  const citationIdSet = new Set<number>();
  for (const d of matchedDeltas) d.citationIds.forEach((id) => citationIdSet.add(id));
  for (const c of matchedConflicts) c.citationIds.forEach((id) => citationIdSet.add(id));
  for (const m of matchedModels) m.citationIds.forEach((id) => citationIdSet.add(id));
  for (const t of matchedTokenizers) t.citationIds.forEach((id) => citationIdSet.add(id));
  for (const c of matchedCitations) citationIdSet.add(c.id);

  // Fallback if query had very unusual keywords
  if (citationIdSet.size === 0) {
    const areaReports = SEEDED_REPORTS.filter(
      (r) => r.area === request.area || request.area === 'Custom Deep Research'
    );
    for (const r of areaReports.slice(0, 2)) {
      r.citationIds.slice(0, 4).forEach((id) => citationIdSet.add(id));
    }
  }

  const allCitationIds = Array.from(citationIdSet).sort((a, b) => a - b);

  traceSteps.push({
    id: 'offline-2',
    type: 'search',
    title: 'Cross-table evidence retrieval',
    detail: `Matched ${matchedDeltas.length} verdict deltas, ${matchedConflicts.length} active conflicts, ${matchedModels.length} model entries, ${matchedRqs.length} research questions, and ${allCitationIds.length} indexed citations.`,
  });

  const sections: ReportSection[] = [];

  // Section 1: Verdict Deltas Synthesis
  if (matchedDeltas.length > 0) {
    const deltaTableRows = matchedDeltas
      .map((d) => {
        const cites = d.citationIds.map((id) => `[${id}]`).join('');
        return `| **${d.checkId}** | \`${d.anchor}\` | ${d.session} | ${d.effect} | ${d.finding} ${cites} |`;
      })
      .join('\n');

    sections.push({
      id: 'offline-verdict-deltas',
      heading: '1. Matched Evidence & Verdict Deltas (Sessions 1–4)',
      bodyMarkdown: `Cross-checking the local Uncharted Fields archive against your brief surfaced **${matchedDeltas.length} relevant verdict deltas** across Sessions 1–4:\n\n| Check | Anchor | Session | Effect | Key Finding & Citations |\n|---|---|---|---|---|\n${deltaTableRows}`,
      citationIds: Array.from(new Set(matchedDeltas.flatMap((d) => d.citationIds))),
    });
  }

  // Section 2: Active Conflicts & Reconciliation
  if (matchedConflicts.length > 0) {
    const conflictBullets = matchedConflicts
      .map((c) => {
        const cites = c.citationIds.map((id) => `[${id}]`).join('');
        return `- **${c.id} — ${c.title} (${c.status}):** *Side A:* ${c.sideA} *Side B:* ${c.sideB} **Reconciliation:** ${c.reconciliation} ${cites}`;
      })
      .join('\n');

    sections.push({
      id: 'offline-conflicts',
      heading: `${sections.length + 1}. Active Conflicts & Epistemic Boundaries`,
      bodyMarkdown: `The following **${matchedConflicts.length} unresolved or reconciled conflicts** in the Rev 1.1 / Phase 2 archive bear directly on this brief:\n\n${conflictBullets}`,
      citationIds: Array.from(new Set(matchedConflicts.flatMap((c) => c.citationIds))),
      callout: {
        title: `Primary Conflict Flag: ${matchedConflicts[0].id}`,
        body: matchedConflicts[0].reconciliation,
        kind: matchedConflicts[0].status === 'Open conflict' ? 'conflict' : 'caveat',
      },
    });
  }

  // Section 3: Open-Weight Models & Tokenizers (when relevant)
  if (matchedModels.length > 0 || matchedTokenizers.length > 0) {
    const parts: string[] = [];
    if (matchedModels.length > 0) {
      const modelRows = matchedModels
        .map((m) => {
          const cites = m.citationIds.map((id) => `[${id}]`).join('');
          return `| **${m.model}** | ${m.params} | ${m.context} | ${m.vocabConfig} | ${m.license} ${cites} |`;
        })
        .join('\n');
      parts.push(
        `Matched **${matchedModels.length} open-weight registry records** from Area 3 / Track 6:\n\n| Model | Parameters | Context | Vocab Config | License |\n|---|---|---|---|---|\n${modelRows}`
      );
    }
    if (matchedTokenizers.length > 0) {
      const tokList = matchedTokenizers
        .map((t) => {
          const cites = t.citationIds.map((id) => `[${id}]`).join('');
          return `- **${t.title}** (${t.authors}, ${t.date}, \`${t.arxivId}\`): ${t.finding} ${cites}`;
        })
        .join('\n');
      parts.push(`**Relevant Tokenizer Studies:**\n${tokList}`);
    }

    sections.push({
      id: 'offline-models-tokenizers',
      heading: `${sections.length + 1}. Local Open-Weight Models & Tokenizer Constraints`,
      bodyMarkdown: parts.join('\n\n'),
      citationIds: Array.from(
        new Set([
          ...matchedModels.flatMap((m) => m.citationIds),
          ...matchedTokenizers.flatMap((t) => t.citationIds),
        ])
      ),
    });
  }

  // Section 4: Primary Sources & Research Plan Alignment
  const sourceHighlights = allCitationIds
    .slice(0, 8)
    .map((id) => {
      const rec = MASTER_CITATIONS.find((c) => c.id === id);
      if (!rec) return null;
      return `- **${rec.title}** (${rec.orgOrAuthors || rec.type}${rec.date ? `, ${rec.date}` : ''}) [${rec.id}] — *${rec.opened} · ${rec.label}*${rec.note ? `: ${rec.note}` : ''}`;
    })
    .filter(Boolean)
    .join('\n');

  const rqLines =
    matchedRqs.length > 0
      ? `\n\n**Aligned Research Plan Questions:**\n${matchedRqs
          .map((rq) => `- **${rq.id} (${rq.track}):** ${rq.question} *(${rq.status})*`)
          .join('\n')}`
      : '';

  sections.push({
    id: 'offline-primary-ledger',
    heading: `${sections.length + 1}. Primary Source Provenance & Phase 3 Next Steps`,
    bodyMarkdown: `This offline synthesis anchors its claims to **${allCitationIds.length} verified records** in the bundled Uncharted Fields citation registry:\n\n${sourceHighlights}${rqLines}`,
    citationIds: allCitationIds,
  });

  traceSteps.push({
    id: 'offline-3',
    type: 'output',
    title: 'Dossier compiled offline',
    detail: `Generated ${sections.length} navigable sections with ${allCitationIds.length} clickable citations using zero external network requests.`,
  });

  const cleanTitle =
    request.titleOverride?.trim() ||
    request.prompt
      .trim()
      .replace(/[.?!]+$/, '')
      .slice(0, 86);

  const summaryParts = [
    `Offline archive synthesis compiling ${matchedDeltas.length} verdict deltas, ${matchedConflicts.length} tracked conflicts, and ${allCitationIds.length} bundled Uncharted Fields primary citations matching "${request.prompt.trim().slice(0, 96)}${request.prompt.trim().length > 96 ? '…' : ''}".`,
  ];
  if (matchedDeltas[0]) {
    summaryParts.push(`Top matched check (${matchedDeltas[0].checkId}): ${matchedDeltas[0].finding}`);
  }

  return {
    id: request.reportId,
    title: cleanTitle,
    subtitle: 'Local offline archive synthesis cross-referenced against Uncharted Fields Rev 1.1 & Sessions 1–4',
    area: request.area,
    trackLabel: 'Offline Archive Synthesis',
    anchors: request.anchors.length > 0 ? request.anchors : ['UFEC:Archive'],
    publishedDate: new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    verificationLabel: 'Derived',
    tier: 'read',
    readMinutes: Math.max(3, sections.length + 2),
    executiveSummary: summaryParts.join(' '),
    keyMetrics: [
      {
        label: 'Indexed Citations',
        value: String(allCitationIds.length),
        context: 'Matched from bundled Rev 1.1 registry',
      },
      {
        label: 'Verdict Deltas',
        value: String(matchedDeltas.length),
        context: 'Sessions 1–4 checks aligned to brief',
      },
      {
        label: 'Active Conflicts',
        value: String(matchedConflicts.length),
        context: 'Tracked open & reconciled disputes',
      },
      {
        label: 'Execution Mode',
        value: '100% Local',
        context: 'Zero external network or API key needed',
      },
    ],
    sections,
    citationIds: allCitationIds,
    caveats: [
      'Synthesized locally from the bundled Uncharted Fields Rev 1.1 & Research Plan v0.1 dataset without live web retrieval.',
      'For post-28 Nov 2026 primary sources or live leaderboard updates, re-run in Grounded Synthesis or Autonomous Deep Research mode when online.',
    ],
    isGenerated: true,
    generationMode: 'offline-archive',
    proofOfWorkSteps: traceSteps,
  };
}
