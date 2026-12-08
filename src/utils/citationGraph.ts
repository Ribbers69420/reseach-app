import type {
  CatalogArea,
  CitationRecord,
  ConflictItem,
  EvidenceLabel,
  ResearchReport,
  SourceAccessState,
  SourceKind,
} from '../types/catalog';

export type GraphNodeKind = 'report' | 'source';

export interface ReportGraphNode {
  id: string;
  kind: 'report';
  reportId: string;
  label: string;
  shortTitle: string;
  title: string;
  subtitle: string;
  area: CatalogArea;
  trackLabel: string;
  publishedDate: string;
  anchors: string[];
  citationCount: number;
  crossRefCount: number;
  degree: number;
  isGenerated: boolean;
}

export interface SourceGraphNode {
  id: string;
  kind: 'source';
  citationId: number;
  label: string;
  title: string;
  orgOrAuthors?: string;
  date?: string;
  identifier?: string;
  url: string;
  sourceType: SourceKind;
  accessState: SourceAccessState;
  evidenceLabel: EvidenceLabel;
  note?: string;
  citingReportIds: string[];
  isSharedBridge: boolean;
  hasConflict: boolean;
  conflictTitles: string[];
  degree: number;
}

export type CitationGraphNode = ReportGraphNode | SourceGraphNode;

export type CrossRefReason = 'shared-source' | 'shared-anchor' | 'explicit-mention';

export interface CitationGraphLink {
  id: string;
  kind: 'cites' | 'report-ref';
  source: string;
  target: string;
  label: string;
  weight: number;
  reasons?: CrossRefReason[];
  sharedCitationIds?: number[];
  sharedAnchors?: string[];
}

export interface CitationGraphStats {
  reportCount: number;
  sourceCount: number;
  citationEdgeCount: number;
  reportCrossRefCount: number;
  bridgeSourceCount: number;
  conflictSourceCount: number;
}

export interface CitationGraphData {
  nodes: CitationGraphNode[];
  links: CitationGraphLink[];
  stats: CitationGraphStats;
}

export type GraphViewScope = 'all' | 'primary-and-bridges' | 'reports-only' | 'conflicts-only';

export interface CitationGraphFilterOptions {
  area: CatalogArea | 'All';
  scope: GraphViewScope;
  showReportLinks: boolean;
  focusedReportId: string | null;
  searchQuery: string;
}

function truncateLabel(text: string, maxLen = 30): string {
  const cleaned = text.trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trimEnd()}…`;
}

function resolveReportCitations(
  report: ResearchReport,
  citationMap: Map<number, CitationRecord>
): CitationRecord[] {
  const resolved = new Map<number, CitationRecord>();
  for (const id of report.citationIds) {
    const rec = citationMap.get(id);
    if (rec) resolved.set(id, rec);
  }
  if (report.customCitations) {
    for (const custom of report.customCitations) {
      resolved.set(custom.id, custom);
    }
  }
  return Array.from(resolved.values()).sort((a, b) => a.id - b.id);
}

function reportMentionsId(report: ResearchReport, targetReportId: string): boolean {
  if (report.id === targetReportId) return false;
  const escaped = targetReportId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`\\b${escaped}\\b`, 'i');
  const textBlob = [
    report.title,
    report.subtitle,
    report.executiveSummary,
    ...report.caveats,
    ...report.sections.map(
      (s) => `${s.heading} ${s.bodyMarkdown} ${s.callout?.title ?? ''} ${s.callout?.body ?? ''}`
    ),
  ].join(' ');
  return pattern.test(textBlob);
}

/**
 * Builds the complete citation network linking research dossiers to their
 * evidence sources and connecting dossiers via shared sources, shared UFEC
 * research anchors, and explicit report-ID cross-references.
 */
export function buildCitationGraph(
  reports: ResearchReport[],
  citationMap: Map<number, CitationRecord>,
  conflicts: ConflictItem[] = []
): CitationGraphData {
  const conflictTitlesByCitation = new Map<number, string[]>();
  for (const conflict of conflicts) {
    for (const cid of conflict.citationIds) {
      const list = conflictTitlesByCitation.get(cid) ?? [];
      if (!list.includes(conflict.title)) {
        list.push(conflict.title);
      }
      conflictTitlesByCitation.set(cid, list);
    }
  }

  const reportNodesMap = new Map<string, ReportGraphNode>();
  const sourceNodesMap = new Map<number, SourceGraphNode>();
  const reportCitationSets = new Map<string, Set<number>>();
  const links: CitationGraphLink[] = [];

  // 1. Add report nodes, source nodes, and report -> source citation edges
  for (const report of reports) {
    const reportNodeId = `report:${report.id}`;
    const citedRecords = resolveReportCitations(report, citationMap);
    const citationSet = new Set<number>(citedRecords.map((c) => c.id));
    reportCitationSets.set(report.id, citationSet);

    reportNodesMap.set(report.id, {
      id: reportNodeId,
      kind: 'report',
      reportId: report.id,
      label: report.id,
      shortTitle: truncateLabel(report.title, 34),
      title: report.title,
      subtitle: report.subtitle,
      area: report.area,
      trackLabel: report.trackLabel,
      publishedDate: report.publishedDate,
      anchors: report.anchors,
      citationCount: citedRecords.length,
      crossRefCount: 0,
      degree: citedRecords.length,
      isGenerated: Boolean(report.isGenerated),
    });

    for (const citation of citedRecords) {
      let sourceNode = sourceNodesMap.get(citation.id);
      if (!sourceNode) {
        const conflictTitles = conflictTitlesByCitation.get(citation.id) ?? [];
        sourceNode = {
          id: `source:${citation.id}`,
          kind: 'source',
          citationId: citation.id,
          label: `[${citation.id}]`,
          title: citation.title,
          orgOrAuthors: citation.orgOrAuthors,
          date: citation.date,
          identifier: citation.identifier,
          url: citation.url,
          sourceType: citation.type,
          accessState: citation.opened,
          evidenceLabel: citation.label,
          note: citation.note,
          citingReportIds: [],
          isSharedBridge: false,
          hasConflict: conflictTitles.length > 0,
          conflictTitles,
          degree: 0,
        };
        sourceNodesMap.set(citation.id, sourceNode);
      }

      if (!sourceNode.citingReportIds.includes(report.id)) {
        sourceNode.citingReportIds.push(report.id);
        sourceNode.degree += 1;
      }

      links.push({
        id: `cite:${report.id}->${citation.id}`,
        kind: 'cites',
        source: reportNodeId,
        target: sourceNode.id,
        label: `${report.id} cites [${citation.id}]`,
        weight: 1,
      });
    }
  }

  for (const sourceNode of sourceNodesMap.values()) {
    sourceNode.isSharedBridge = sourceNode.citingReportIds.length >= 2;
  }

  // 2. Discover report <-> report cross-reference links
  for (let i = 0; i < reports.length; i += 1) {
    for (let j = i + 1; j < reports.length; j += 1) {
      const a = reports[i];
      const b = reports[j];

      const setA = reportCitationSets.get(a.id) ?? new Set<number>();
      const setB = reportCitationSets.get(b.id) ?? new Set<number>();
      const sharedCitationIds: number[] = [];
      for (const cid of setA) {
        if (setB.has(cid)) sharedCitationIds.push(cid);
      }
      sharedCitationIds.sort((x, y) => x - y);

      const anchorsB = new Set(b.anchors);
      const sharedAnchors = a.anchors.filter((anchor) => anchorsB.has(anchor));

      const explicitMention = reportMentionsId(a, b.id) || reportMentionsId(b, a.id);

      const reasons: CrossRefReason[] = [];
      if (sharedCitationIds.length > 0) reasons.push('shared-source');
      if (sharedAnchors.length > 0) reasons.push('shared-anchor');
      if (explicitMention) reasons.push('explicit-mention');

      if (reasons.length > 0) {
        const labelParts: string[] = [];
        if (sharedCitationIds.length > 0) {
          labelParts.push(
            `Shared ${sharedCitationIds.map((id) => `[${id}]`).slice(0, 3).join(', ')}`
          );
        }
        if (sharedAnchors.length > 0) {
          labelParts.push(sharedAnchors.slice(0, 2).join(', '));
        }
        if (explicitMention) {
          labelParts.push('Direct ref');
        }

        const weight =
          sharedCitationIds.length * 2 + sharedAnchors.length + (explicitMention ? 2 : 0);

        links.push({
          id: `xref:${a.id}<->${b.id}`,
          kind: 'report-ref',
          source: `report:${a.id}`,
          target: `report:${b.id}`,
          label: labelParts.join(' · '),
          weight,
          reasons,
          sharedCitationIds,
          sharedAnchors,
        });

        const nodeA = reportNodesMap.get(a.id);
        const nodeB = reportNodesMap.get(b.id);
        if (nodeA) {
          nodeA.crossRefCount += 1;
          nodeA.degree += 1;
        }
        if (nodeB) {
          nodeB.crossRefCount += 1;
          nodeB.degree += 1;
        }
      }
    }
  }

  const reportNodes = Array.from(reportNodesMap.values());
  const sourceNodes = Array.from(sourceNodesMap.values()).sort(
    (a, b) => a.citationId - b.citationId
  );
  const nodes: CitationGraphNode[] = [...reportNodes, ...sourceNodes];

  const stats: CitationGraphStats = {
    reportCount: reportNodes.length,
    sourceCount: sourceNodes.length,
    citationEdgeCount: links.filter((l) => l.kind === 'cites').length,
    reportCrossRefCount: links.filter((l) => l.kind === 'report-ref').length,
    bridgeSourceCount: sourceNodes.filter((s) => s.isSharedBridge).length,
    conflictSourceCount: sourceNodes.filter((s) => s.hasConflict).length,
  };

  return { nodes, links, stats };
}

/**
 * Filters a citation graph cleanly without leaving dangling edges or orphan
 * nodes, and returns matching search node IDs for visual highlighting.
 */
export function filterCitationGraph(
  graph: CitationGraphData,
  options: CitationGraphFilterOptions
): {
  graph: CitationGraphData;
  matchedNodeIds: Set<string>;
} {
  const reportNodes = graph.nodes.filter((n): n is ReportGraphNode => n.kind === 'report');
  const sourceNodes = graph.nodes.filter((n): n is SourceGraphNode => n.kind === 'source');

  // 1. Determine visible reports
  let allowedReportIds = new Set<string>(
    reportNodes
      .filter((r) => options.area === 'All' || r.area === options.area)
      .map((r) => r.reportId)
  );

  // If focusing a specific report, keep that report + reports linked via report-ref or shared sources
  if (options.focusedReportId && allowedReportIds.has(options.focusedReportId)) {
    const focusNodeId = `report:${options.focusedReportId}`;
    const egoReports = new Set<string>([options.focusedReportId]);
    for (const link of graph.links) {
      if (link.kind === 'report-ref') {
        if (link.source === focusNodeId) {
          const peer = link.target.replace(/^report:/, '');
          if (allowedReportIds.has(peer)) egoReports.add(peer);
        } else if (link.target === focusNodeId) {
          const peer = link.source.replace(/^report:/, '');
          if (allowedReportIds.has(peer)) egoReports.add(peer);
        }
      }
    }
    allowedReportIds = egoReports;
  }

  // 2. Determine visible sources based on scope & visible reports
  const allowedSourceNodeIds = new Set<string>();
  if (options.scope !== 'reports-only') {
    for (const src of sourceNodes) {
      const citedByAllowed = src.citingReportIds.some((rid) => allowedReportIds.has(rid));
      if (!citedByAllowed) continue;

      if (options.focusedReportId && !src.citingReportIds.includes(options.focusedReportId)) {
        continue;
      }

      if (options.scope === 'conflicts-only' && !src.hasConflict) {
        continue;
      }

      if (
        options.scope === 'primary-and-bridges' &&
        !src.isSharedBridge &&
        src.sourceType === 'Secondary' &&
        !src.hasConflict
      ) {
        continue;
      }

      allowedSourceNodeIds.add(src.id);
    }
  }

  // If conflicts-only, trim reports to those that actually cite at least one visible conflict source
  if (options.scope === 'conflicts-only') {
    const reportsWithConflicts = new Set<string>();
    for (const src of sourceNodes) {
      if (!allowedSourceNodeIds.has(src.id)) continue;
      for (const rid of src.citingReportIds) {
        if (allowedReportIds.has(rid)) reportsWithConflicts.add(rid);
      }
    }
    allowedReportIds = reportsWithConflicts;
  }

  const allowedNodeIds = new Set<string>();
  for (const rid of allowedReportIds) {
    allowedNodeIds.add(`report:${rid}`);
  }
  for (const sid of allowedSourceNodeIds) {
    allowedNodeIds.add(sid);
  }

  const filteredNodes = graph.nodes.filter((n) => allowedNodeIds.has(n.id));
  const filteredLinks = graph.links.filter((link) => {
    if (!allowedNodeIds.has(link.source) || !allowedNodeIds.has(link.target)) {
      return false;
    }
    if (link.kind === 'report-ref' && !options.showReportLinks && options.scope !== 'reports-only') {
      return false;
    }
    if (link.kind === 'cites' && options.scope === 'reports-only') {
      return false;
    }
    return true;
  });

  // 3. Search match set
  const matchedNodeIds = new Set<string>();
  const q = options.searchQuery.trim().toLowerCase();
  if (q) {
    for (const node of filteredNodes) {
      const haystack =
        node.kind === 'report'
          ? `${node.reportId} ${node.title} ${node.subtitle} ${node.area} ${node.anchors.join(' ')}`
          : `${node.label} ${node.citationId} ${node.title} ${node.orgOrAuthors ?? ''} ${node.identifier ?? ''} ${node.note ?? ''} ${node.conflictTitles.join(' ')}`;
      if (haystack.toLowerCase().includes(q)) {
        matchedNodeIds.add(node.id);
      }
    }
  }

  const visibleReports = filteredNodes.filter((n): n is ReportGraphNode => n.kind === 'report');
  const visibleSources = filteredNodes.filter((n): n is SourceGraphNode => n.kind === 'source');

  return {
    graph: {
      nodes: filteredNodes,
      links: filteredLinks,
      stats: {
        reportCount: visibleReports.length,
        sourceCount: visibleSources.length,
        citationEdgeCount: filteredLinks.filter((l) => l.kind === 'cites').length,
        reportCrossRefCount: filteredLinks.filter((l) => l.kind === 'report-ref').length,
        bridgeSourceCount: visibleSources.filter((s) => s.isSharedBridge).length,
        conflictSourceCount: visibleSources.filter((s) => s.hasConflict).length,
      },
    },
    matchedNodeIds,
  };
}

/**
 * Returns the 1-hop neighborhood of a node (connected node IDs, link IDs,
 * peer reports, and linked evidence sources) for interactive highlighting.
 */
export function getNodeNeighborhood(
  graph: CitationGraphData,
  nodeId: string
): {
  connectedNodeIds: Set<string>;
  connectedLinkIds: Set<string>;
  linkedReports: ReportGraphNode[];
  linkedSources: SourceGraphNode[];
  reportLinks: CitationGraphLink[];
} {
  const connectedNodeIds = new Set<string>([nodeId]);
  const connectedLinkIds = new Set<string>();
  const reportLinks: CitationGraphLink[] = [];

  for (const link of graph.links) {
    if (link.source === nodeId || link.target === nodeId) {
      connectedLinkIds.add(link.id);
      connectedNodeIds.add(link.source);
      connectedNodeIds.add(link.target);
      if (link.kind === 'report-ref') {
        reportLinks.push(link);
      }
    }
  }

  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
  const linkedReports: ReportGraphNode[] = [];
  const linkedSources: SourceGraphNode[] = [];

  for (const id of connectedNodeIds) {
    if (id === nodeId) continue;
    const node = nodeById.get(id);
    if (!node) continue;
    if (node.kind === 'report') linkedReports.push(node);
    else linkedSources.push(node);
  }

  linkedReports.sort((a, b) => a.reportId.localeCompare(b.reportId));
  linkedSources.sort((a, b) => a.citationId - b.citationId);

  return {
    connectedNodeIds,
    connectedLinkIds,
    linkedReports,
    linkedSources,
    reportLinks,
  };
}

export const AREA_NODE_COLORS: Record<CatalogArea, string> = {
  'Safety & Capability': '#1E3A8A',
  'Interpretability & Introspection': '#14532D',
  'Attractors & Honesty': '#9A3412',
  'Open-Weight Models & Tokenizers': '#78350F',
  'Consciousness & Formal Tools': '#4C1D95',
  'Custom Deep Research': '#0F766E',
};
