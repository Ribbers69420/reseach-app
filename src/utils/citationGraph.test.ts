import test from 'node:test';
import assert from 'node:assert/strict';
import { CITATION_MAP } from '../data/citations';
import { ACTIVE_CONFLICTS } from '../data/evidenceTables';
import { SEEDED_REPORTS } from '../data/reports';
import type { ResearchReport } from '../types/catalog';
import {
  buildCitationGraph,
  filterCitationGraph,
  getNodeNeighborhood,
} from './citationGraph';
import {
  buildPrintableReportHtml,
  DEFAULT_PRINT_OPTIONS,
  markdownBlockToPrintHtml,
} from './printExport';

test('buildCitationGraph links seeded reports, shared bridge sources, anchors, and conflicts', () => {
  const graph = buildCitationGraph(SEEDED_REPORTS, CITATION_MAP, ACTIVE_CONFLICTS);

  assert.equal(graph.stats.reportCount, SEEDED_REPORTS.length);
  assert.ok(graph.stats.sourceCount >= 75, 'Expected >=75 cited evidence sources');
  assert.ok(graph.stats.citationEdgeCount >= 80, 'Expected >=80 report-to-source edges');
  assert.ok(graph.stats.reportCrossRefCount >= 4, 'Expected report-to-report cross-reference links');
  assert.ok(graph.stats.bridgeSourceCount >= 2, 'Expected shared bridge sources ([51], [81])');
  assert.ok(graph.stats.conflictSourceCount >= 1, 'Expected conflict-flagged sources');

  // Verify shared source [51] connects UF-R03 and UF-R05
  const src51 = graph.nodes.find((n) => n.id === 'source:51');
  assert.ok(src51 && src51.kind === 'source');
  assert.equal(src51.isSharedBridge, true);
  assert.ok(src51.citingReportIds.includes('UF-R03'));
  assert.ok(src51.citingReportIds.includes('UF-R05'));

  // Verify UF-R01 <-> UF-R02 share anchor UFEC:A7
  const r1r2Link = graph.links.find(
    (l) =>
      l.kind === 'report-ref' &&
      ((l.source === 'report:UF-R01' && l.target === 'report:UF-R02') ||
        (l.source === 'report:UF-R02' && l.target === 'report:UF-R01'))
  );
  assert.ok(r1r2Link, 'Expected UF-R01 <-> UF-R02 cross-reference link');
  assert.ok(r1r2Link.sharedAnchors?.includes('UFEC:A7'));
});

test('buildCitationGraph detects explicit report-ID cross-references and custom citations', () => {
  const customReport: ResearchReport = {
    id: 'UF-R08',
    title: 'Custom Synthesis Referencing UF-R01',
    subtitle: 'Explicit cross-reference test',
    area: 'Custom Deep Research',
    trackLabel: 'Custom',
    anchors: ['UFEC:Z9'],
    publishedDate: '2026-12-08',
    verificationLabel: 'Derived',
    tier: 'read',
    readMinutes: 4,
    executiveSummary: 'Follows up directly on UF-R01 findings [16][999].',
    keyMetrics: [],
    sections: [
      {
        id: 'sec-1',
        heading: 'Cross-Check',
        bodyMarkdown: 'Builds on UF-R01 and primary source [999].',
        citationIds: [16, 999],
      },
    ],
    citationIds: [16],
    customCitations: [
      {
        id: 999,
        title: 'Custom Standalone Evidence Source',
        url: 'https://example.org/evidence-999',
        type: 'Primary',
        opened: 'Opened',
        label: 'Source-checked',
      },
    ],
    caveats: [],
    isGenerated: true,
  };

  const graph = buildCitationGraph(
    [customReport, ...SEEDED_REPORTS],
    CITATION_MAP,
    ACTIVE_CONFLICTS
  );

  const customSrc = graph.nodes.find((n) => n.id === 'source:999');
  assert.ok(customSrc && customSrc.kind === 'source');
  assert.deepEqual(customSrc.citingReportIds, ['UF-R08']);

  const xref = graph.links.find(
    (l) =>
      l.kind === 'report-ref' &&
      ((l.source === 'report:UF-R08' && l.target === 'report:UF-R01') ||
        (l.source === 'report:UF-R01' && l.target === 'report:UF-R08'))
  );
  assert.ok(xref, 'Expected UF-R08 <-> UF-R01 cross-reference');
  assert.ok(xref.reasons?.includes('explicit-mention'));
  assert.ok(xref.reasons?.includes('shared-source'));
  assert.ok(xref.sharedCitationIds?.includes(16));
});

test('filterCitationGraph supports reports-only, conflicts-only, focus, and search without dangling links', () => {
  const full = buildCitationGraph(SEEDED_REPORTS, CITATION_MAP, ACTIVE_CONFLICTS);

  // Reports-only scope removes all source nodes and cites links
  const reportsOnly = filterCitationGraph(full, {
    area: 'All',
    scope: 'reports-only',
    showReportLinks: true,
    focusedReportId: null,
    searchQuery: '',
  });
  assert.equal(reportsOnly.graph.stats.sourceCount, 0);
  assert.equal(reportsOnly.graph.stats.citationEdgeCount, 0);
  assert.equal(reportsOnly.graph.stats.reportCount, SEEDED_REPORTS.length);
  assert.ok(reportsOnly.graph.stats.reportCrossRefCount >= 4);

  // Conflicts-only scope keeps only conflict-flagged sources and their citing reports
  const conflictsOnly = filterCitationGraph(full, {
    area: 'All',
    scope: 'conflicts-only',
    showReportLinks: true,
    focusedReportId: null,
    searchQuery: '',
  });
  assert.ok(conflictsOnly.graph.stats.sourceCount > 0);
  for (const node of conflictsOnly.graph.nodes) {
    if (node.kind === 'source') {
      assert.equal(node.hasConflict, true);
    }
  }
  const nodeIds = new Set(conflictsOnly.graph.nodes.map((n) => n.id));
  for (const link of conflictsOnly.graph.links) {
    assert.ok(nodeIds.has(link.source), `Dangling source ${link.source}`);
    assert.ok(nodeIds.has(link.target), `Dangling target ${link.target}`);
  }

  // Search query matches specific citation or report
  const searched = filterCitationGraph(full, {
    area: 'All',
    scope: 'all',
    showReportLinks: true,
    focusedReportId: null,
    searchQuery: 'ARC-AGI-3',
  });
  assert.ok(searched.matchedNodeIds.has('report:UF-R02'));
});

test('getNodeNeighborhood returns exact 1-hop reports and sources for a bridge node', () => {
  const full = buildCitationGraph(SEEDED_REPORTS, CITATION_MAP, ACTIVE_CONFLICTS);
  const hood = getNodeNeighborhood(full, 'source:81');
  const citingIds = hood.linkedReports.map((r) => r.reportId);
  assert.deepEqual(citingIds, ['UF-R05', 'UF-R06']);
  assert.equal(hood.connectedLinkIds.size, 2);
});

test('markdownBlockToPrintHtml and buildPrintableReportHtml produce clean, XSS-safe printable HTML', () => {
  const md = `Paragraph with **bold** and [16].\n\n| Col A | Col B |\n|---|---|\n| Val 1 | <script>alert(1)</script> |\n\n- Bullet item one`;
  const blockHtml = markdownBlockToPrintHtml(md);
  assert.ok(blockHtml.includes('<strong>bold</strong>'));
  assert.ok(blockHtml.includes('<sup class="cite">[16]</sup>'));
  assert.ok(blockHtml.includes('<table><thead><tr><th>Col A</th>'));
  assert.ok(!blockHtml.includes('<script>'), 'Raw HTML script tags must be escaped');
  assert.ok(blockHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));

  const report = SEEDED_REPORTS[0];
  const citations = report.citationIds
    .map((id) => CITATION_MAP.get(id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  const html = buildPrintableReportHtml(report, citations, DEFAULT_PRINT_OPTIONS);
  assert.ok(html.includes('<!doctype html>'));
  assert.ok(html.includes('@media print'));
  assert.ok(html.includes(report.id));
  assert.ok(html.includes('METR Time Horizons &amp; The Retirement of TH1.1'));
  assert.ok(html.includes('Cited Sources &amp; Provenance'));
});
