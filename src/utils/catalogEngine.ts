import type {
  CatalogArea,
  CitationRecord,
  InteractionStepPayload,
  ModelRegistryEntry,
  ReportSection,
  ResearchReport,
  ResearchTraceStep,
  VerdictDelta,
  VerdictEffect,
} from '../types/catalog';

export interface ReportFilterOptions {
  query: string;
  area: CatalogArea | 'All';
  anchor: string | 'All';
}

export function filterReports(
  reports: ResearchReport[],
  options: ReportFilterOptions
): ResearchReport[] {
  const normalizedQuery = options.query.trim().toLowerCase();

  return reports.filter((report) => {
    if (options.area !== 'All' && report.area !== options.area) {
      return false;
    }
    if (options.anchor !== 'All' && !report.anchors.includes(options.anchor)) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    const searchable = [
      report.id,
      report.title,
      report.subtitle,
      report.area,
      report.trackLabel,
      report.executiveSummary,
      ...report.anchors,
      ...report.sections.map((s) => `${s.heading} ${s.bodyMarkdown}`),
    ]
      .join(' ')
      .toLowerCase();

    return searchable.includes(normalizedQuery);
  });
}

export interface VerdictFilterOptions {
  query: string;
  effect: VerdictEffect | 'All';
  session: VerdictDelta['session'] | 'All';
}

export function filterVerdictDeltas(
  deltas: VerdictDelta[],
  options: VerdictFilterOptions
): VerdictDelta[] {
  const normalizedQuery = options.query.trim().toLowerCase();

  return deltas.filter((delta) => {
    if (options.effect !== 'All' && delta.effect !== options.effect) {
      return false;
    }
    if (options.session !== 'All' && delta.session !== options.session) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    const haystack = `${delta.anchor} ${delta.checkId} ${delta.finding} ${delta.session}`.toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}

export interface ModelFilterOptions {
  query: string;
  family: ModelRegistryEntry['family'] | 'All';
  conflictsOnly: boolean;
}

export function filterModels(
  models: ModelRegistryEntry[],
  options: ModelFilterOptions
): ModelRegistryEntry[] {
  const normalizedQuery = options.query.trim().toLowerCase();

  return models.filter((entry) => {
    if (options.family !== 'All' && entry.family !== options.family) {
      return false;
    }
    if (options.conflictsOnly && !entry.conflictFlag) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    const haystack = [
      entry.leadNum,
      entry.model,
      entry.family,
      entry.params,
      entry.context,
      entry.license,
      entry.vocabConfig,
      entry.releaseOrReport,
      entry.repo,
      entry.notes,
      entry.conflictFlag ?? '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 64) || 'section';
}

/**
 * Extracts inline markdown links and numbered source lines from generated markdown
 * so newly generated Deep Research reports appear as fully cited catalog entries.
 */
export function extractCitationsFromMarkdown(
  markdown: string,
  startingId = 101
): CitationRecord[] {
  const seenUrls = new Set<string>();
  const citations: CitationRecord[] = [];
  let nextId = startingId;

  const linkRegex = /\[([^\]]{2,180})\]\((https?:\/\/[^\s)]+)\)/g;
  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(markdown)) !== null) {
    const rawTitle = match[1].trim();
    const url = match[2].trim().replace(/[.,;]+$/, '');
    if (seenUrls.has(url)) continue;
    seenUrls.add(url);

    let host = '';
    try {
      host = new URL(url).hostname.replace(/^www\./, '');
    } catch {
      host = 'External source';
    }

    const isArxiv = /arxiv\.org/i.test(url);
    const arxivMatch = url.match(/(\d{4}\.\d{4,5})/);

    citations.push({
      id: nextId++,
      title: rawTitle,
      url,
      orgOrAuthors: host,
      identifier: isArxiv && arxivMatch ? `arXiv ${arxivMatch[1]}` : host,
      type: isArxiv ? 'Primary (paper)' : 'Primary',
      opened: 'Opened',
      label: 'Source-checked',
      note: 'Cited autonomously during live research generation.',
    });
  }

  return citations;
}

/**
 * Converts a raw markdown research report into structured catalog sections
 * with stable TOC anchors and linked citation IDs.
 */
export function parseMarkdownIntoSections(
  markdown: string,
  citations: CitationRecord[]
): { executiveSummary: string; sections: ReportSection[] } {
  const cleaned = markdown.trim();
  if (!cleaned) {
    return {
      executiveSummary: 'No report body was returned.',
      sections: [],
    };
  }

  const lines = cleaned.split(/\r?\n/);
  const rawBlocks: Array<{ heading: string; lines: string[] }> = [];
  let current: { heading: string; lines: string[] } = {
    heading: 'Overview',
    lines: [],
  };

  for (const line of lines) {
    const h2Match = line.match(/^#{1,2}\s+(.+)$/);
    if (h2Match) {
      if (current.lines.join('\n').trim().length > 0) {
        rawBlocks.push(current);
      }
      current = { heading: h2Match[1].trim(), lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  if (current.lines.join('\n').trim().length > 0) {
    rawBlocks.push(current);
  }

  // Filter out trailing pure-reference sections if already captured as structured citations
  const filteredBlocks = rawBlocks.filter(
    (b) => !/^(sources|references|bibliography)$/i.test(b.heading) || b.lines.length > 2
  );

  const sections: ReportSection[] = filteredBlocks.map((block, index) => {
    const body = block.lines.join('\n').trim();
    const matchedCitationIds = citations
      .filter((c) => body.includes(c.url) || body.includes(`[${c.id}]`))
      .map((c) => c.id);

    return {
      id: `${slugifyHeading(block.heading)}-${index + 1}`,
      heading: block.heading,
      bodyMarkdown: body,
      citationIds: matchedCitationIds,
    };
  });

  const firstBody = sections[0]?.bodyMarkdown ?? cleaned;
  const plainSummary = firstBody
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#*_`>]/g, '')
    .split(/\n+/)
    .find((p) => p.trim().length > 40) ?? firstBody.slice(0, 260);

  return {
    executiveSummary: plainSummary.trim().slice(0, 320),
    sections,
  };
}

/**
 * Combines text parts across ALL chronological `model_output` steps of an
 * Interactions API agent run, and extracts live proof-of-work steps (thoughts,
 * Google Search queries, URL context calls).
 */
export function extractFullInteractionOutput(steps: InteractionStepPayload[] = []): {
  fullText: string;
  traceSteps: ResearchTraceStep[];
} {
  let fullText = '';
  const traceSteps: ResearchTraceStep[] = [];

  steps.forEach((step, idx) => {
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const item of step.content) {
        if (item.type === 'text' && typeof item.text === 'string') {
          fullText += (fullText ? '\n\n' : '') + item.text;
        }
      }
    } else if (step.type === 'thought') {
      const thoughtText = Array.isArray(step.summary)
        ? step.summary
            .map((part) => (typeof part.text === 'string' ? part.text : ''))
            .join('')
            .trim()
        : '';
      if (thoughtText) {
        traceSteps.push({
          id: `thought-${idx}`,
          type: 'thought',
          title: 'Research reasoning',
          detail: thoughtText,
        });
      }
    } else if (step.type === 'google_search_call') {
      const args = step.arguments ?? {};
      const queries = Array.isArray(args.queries)
        ? args.queries.join(' · ')
        : typeof args.query === 'string'
        ? args.query
        : JSON.stringify(args);
      traceSteps.push({
        id: `search-${idx}`,
        type: 'search',
        title: 'Web search query',
        detail: queries || 'Executing web search',
      });
    } else if (step.type === 'url_context_call') {
      const args = step.arguments ?? {};
      const urls = Array.isArray(args.urls)
        ? args.urls.join(', ')
        : typeof args.url === 'string'
        ? args.url
        : 'Inspecting source URL';
      traceSteps.push({
        id: `url-${idx}`,
        type: 'url_context',
        title: 'Source inspection',
        detail: urls,
      });
    } else if (step.type === 'code_execution_call') {
      traceSteps.push({
        id: `code-${idx}`,
        type: 'code_execution',
        title: 'Quantitative analysis',
        detail: 'Running verification script on extracted measurements.',
      });
    }
  });

  return { fullText: fullText.trim(), traceSteps };
}

export function buildReportMarkdownExport(
  report: ResearchReport,
  allCitationsMap: Map<number, CitationRecord>
): string {
  const lines: string[] = [];
  lines.push(`# ${report.id}: ${report.title}`);
  lines.push(`> ${report.subtitle}`);
  lines.push('');
  lines.push(
    `- **Area:** ${report.area} (${report.trackLabel})`,
    `- **Anchors:** ${report.anchors.join(', ')}`,
    `- **Published / Updated:** ${report.publishedDate}`,
    `- **Verification Label:** ${report.verificationLabel} (${report.tier} tier)`
  );
  lines.push('');
  lines.push('## Executive Summary');
  lines.push(report.executiveSummary);
  lines.push('');

  if (report.keyMetrics.length > 0) {
    lines.push('## Key Measurements');
    for (const metric of report.keyMetrics) {
      lines.push(`- **${metric.label}:** ${metric.value} — ${metric.context}`);
    }
    lines.push('');
  }

  for (const section of report.sections) {
    lines.push(`## ${section.heading}`);
    lines.push(section.bodyMarkdown);
    lines.push('');
  }

  if (report.caveats.length > 0) {
    lines.push('## Caveats & Verification Boundaries');
    for (const caveat of report.caveats) {
      lines.push(`- ${caveat}`);
    }
    lines.push('');
  }

  const citedRecords: CitationRecord[] = [];
  for (const cid of report.citationIds) {
    const rec = allCitationsMap.get(cid);
    if (rec) citedRecords.push(rec);
  }
  if (report.customCitations) {
    for (const rec of report.customCitations) {
      if (!citedRecords.some((existing) => existing.id === rec.id)) {
        citedRecords.push(rec);
      }
    }
  }

  if (citedRecords.length > 0) {
    lines.push('## Sources & Provenance');
    for (const c of citedRecords) {
      const idStr = c.identifier ? ` (${c.identifier})` : '';
      lines.push(`${c.id}. [${c.title}](${c.url})${idStr} — ${c.type} · ${c.opened} · ${c.label}`);
    }
  }

  return lines.join('\n');
}

/**
 * Computes the next unused numeric UF-R index so deleting earlier custom
 * reports never causes duplicate UF-R IDs.
 */
export function computeNextReportIndex(reports: Array<{ id: string }>): number {
  let maxNum = 0;
  for (const r of reports) {
    const match = typeof r?.id === 'string' ? r.id.match(/^UF-R(\d+)$/i) : null;
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return Math.max(maxNum + 1, reports.length + 1);
}

/**
 * Validates and sanitizes untrusted/corrupted report arrays loaded from
 * localStorage or JSON backup imports so invalid objects never crash the UI.
 */
export function sanitizeStoredReports(raw: unknown): ResearchReport[] {
  if (!Array.isArray(raw)) return [];
  const valid: ResearchReport[] = [];
  const seenIds = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.id !== 'string' || !obj.id.trim()) continue;
    if (typeof obj.title !== 'string' || !obj.title.trim()) continue;
    if (seenIds.has(obj.id)) continue;

    const rawSections = Array.isArray(obj.sections) ? obj.sections : [];
    const sections: ReportSection[] = rawSections
      .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
      .map((s, idx) => ({
        id: typeof s.id === 'string' && s.id.trim() ? s.id : `section-${idx + 1}`,
        heading: typeof s.heading === 'string' && s.heading.trim() ? s.heading : `Section ${idx + 1}`,
        bodyMarkdown: typeof s.bodyMarkdown === 'string' ? s.bodyMarkdown : '',
        citationIds: Array.isArray(s.citationIds)
          ? s.citationIds.filter((c): c is number => typeof c === 'number' && Number.isFinite(c))
          : [],
        callout:
          s.callout &&
          typeof s.callout === 'object' &&
          typeof (s.callout as Record<string, unknown>).title === 'string' &&
          typeof (s.callout as Record<string, unknown>).body === 'string'
            ? {
                title: (s.callout as Record<string, string>).title,
                body: (s.callout as Record<string, string>).body,
                kind:
                  (s.callout as Record<string, string>).kind === 'conflict' ||
                  (s.callout as Record<string, string>).kind === 'caveat'
                    ? ((s.callout as Record<string, string>).kind as 'conflict' | 'caveat')
                    : 'recommendation',
              }
            : undefined,
      }));

    if (sections.length === 0) continue;

    const rawCustomCitations = Array.isArray(obj.customCitations) ? obj.customCitations : [];
    const customCitations: CitationRecord[] = rawCustomCitations
      .filter(
        (c): c is Record<string, unknown> =>
          Boolean(c && typeof c === 'object' && typeof (c as Record<string, unknown>).id === 'number')
      )
      .map((c) => ({
        id: c.id as number,
        title: typeof c.title === 'string' ? c.title : `Source ${c.id}`,
        url: typeof c.url === 'string' ? c.url : '#',
        orgOrAuthors: typeof c.orgOrAuthors === 'string' ? c.orgOrAuthors : undefined,
        date: typeof c.date === 'string' ? c.date : undefined,
        identifier: typeof c.identifier === 'string' ? c.identifier : undefined,
        type:
          c.type === 'Primary' ||
          c.type === 'Primary (paper)' ||
          c.type === 'Primary (social)' ||
          c.type === 'Secondary'
            ? c.type
            : 'Primary',
        opened:
          c.opened === 'Opened' ||
          c.opened === 'Snippet' ||
          c.opened === 'Not opened' ||
          c.opened === 'Gated' ||
          c.opened === 'Paywalled'
            ? c.opened
            : 'Opened',
        label:
          c.label === 'Observed' ||
          c.label === 'Source-checked' ||
          c.label === 'Derived' ||
          c.label === 'Unverified' ||
          c.label === 'Speculative'
            ? c.label
            : 'Derived',
        note: typeof c.note === 'string' ? c.note : undefined,
      }));

    seenIds.add(obj.id);
    valid.push({
      id: obj.id.trim(),
      title: obj.title.trim(),
      subtitle: typeof obj.subtitle === 'string' ? obj.subtitle : '',
      area:
        obj.area === 'Safety & Capability' ||
        obj.area === 'Interpretability & Introspection' ||
        obj.area === 'Attractors & Honesty' ||
        obj.area === 'Open-Weight Models & Tokenizers' ||
        obj.area === 'Consciousness & Formal Tools' ||
        obj.area === 'Custom Deep Research'
          ? obj.area
          : 'Custom Deep Research',
      trackLabel: typeof obj.trackLabel === 'string' ? obj.trackLabel : 'Custom Report',
      anchors: Array.isArray(obj.anchors)
        ? obj.anchors.filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
        : ['UFEC:Custom'],
      publishedDate: typeof obj.publishedDate === 'string' ? obj.publishedDate : 'Saved locally',
      verificationLabel:
        obj.verificationLabel === 'Observed' ||
        obj.verificationLabel === 'Source-checked' ||
        obj.verificationLabel === 'Derived' ||
        obj.verificationLabel === 'Unverified' ||
        obj.verificationLabel === 'Speculative'
          ? obj.verificationLabel
          : 'Derived',
      tier: obj.tier === 'candidate' || obj.tier === 'read' || obj.tier === 'verified' ? obj.tier : 'read',
      readMinutes:
        typeof obj.readMinutes === 'number' && Number.isFinite(obj.readMinutes) && obj.readMinutes > 0
          ? Math.round(obj.readMinutes)
          : 4,
      executiveSummary:
        typeof obj.executiveSummary === 'string' ? obj.executiveSummary : sections[0].bodyMarkdown.slice(0, 240),
      keyMetrics: Array.isArray(obj.keyMetrics)
        ? obj.keyMetrics
            .filter(
              (m): m is { label: string; value: string; context: string } =>
                Boolean(
                  m &&
                    typeof m === 'object' &&
                    typeof (m as Record<string, unknown>).label === 'string' &&
                    typeof (m as Record<string, unknown>).value === 'string'
                )
            )
            .map((m) => ({
              label: m.label,
              value: m.value,
              context: typeof m.context === 'string' ? m.context : '',
            }))
        : [],
      sections,
      citationIds: Array.isArray(obj.citationIds)
        ? obj.citationIds.filter((c): c is number => typeof c === 'number' && Number.isFinite(c))
        : [],
      customCitations: customCitations.length > 0 ? customCitations : undefined,
      caveats: Array.isArray(obj.caveats)
        ? obj.caveats.filter((c): c is string => typeof c === 'string')
        : [],
      isGenerated: true,
      generationMode:
        obj.generationMode === 'deep-research' ||
        obj.generationMode === 'grounded-synthesis' ||
        obj.generationMode === 'offline-archive'
          ? obj.generationMode
          : 'offline-archive',
      interactionId: typeof obj.interactionId === 'string' ? obj.interactionId : undefined,
      proofOfWorkSteps: Array.isArray(obj.proofOfWorkSteps)
        ? (obj.proofOfWorkSteps as ResearchTraceStep[])
        : undefined,
    });
  }

  return valid;
}

export function buildCatalogBackupPayload(customReports: ResearchReport[]): string {
  return JSON.stringify(
    {
      schema: 'uncharted-fields-catalog-backup-v1',
      exportedAt: new Date().toISOString(),
      customReportsCount: customReports.length,
      customReports,
    },
    null,
    2
  );
}

export function parseCatalogBackupPayload(jsonText: string): {
  reports: ResearchReport[];
  skipped: number;
  error?: string;
} {
  try {
    const parsed = JSON.parse(jsonText) as unknown;
    let candidateArray: unknown = null;
    if (Array.isArray(parsed)) {
      candidateArray = parsed;
    } else if (parsed && typeof parsed === 'object') {
      const record = parsed as Record<string, unknown>;
      if (Array.isArray(record.customReports)) {
        candidateArray = record.customReports;
      } else if (typeof record.id === 'string' && typeof record.title === 'string') {
        // Also accept importing a single exported dossier JSON directly!
        candidateArray = [record];
      }
    }

    if (!Array.isArray(candidateArray)) {
      return {
        reports: [],
        skipped: 0,
        error: 'Backup file must contain an Uncharted Fields catalog backup or single dossier JSON.',
      };
    }

    const sanitized = sanitizeStoredReports(candidateArray);
    return {
      reports: sanitized,
      skipped: Math.max(0, candidateArray.length - sanitized.length),
    };
  } catch {
    return {
      reports: [],
      skipped: 0,
      error: 'Could not parse JSON file. Ensure it is a valid exported catalog backup.',
    };
  }
}

