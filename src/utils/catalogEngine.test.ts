import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReportMarkdownExport,
  extractCitationsFromMarkdown,
  extractFullInteractionOutput,
  filterModels,
  filterReports,
  filterVerdictDeltas,
  parseMarkdownIntoSections,
} from './catalogEngine';
import type {
  CitationRecord,
  ModelRegistryEntry,
  ResearchReport,
  VerdictDelta,
} from '../types/catalog';

const sampleReports: ResearchReport[] = [
  {
    id: 'UF-R01',
    title: 'METR Time Horizons Update',
    subtitle: 'Retirement of TH1.1 and TH2 doubling rate',
    area: 'Safety & Capability',
    trackLabel: 'Track 4',
    anchors: ['UFEC:A5', 'UFEC:A7'],
    publishedDate: '2026-11-24',
    verificationLabel: 'Source-checked',
    tier: 'read',
    readMinutes: 6,
    executiveSummary: 'TH1.1 is saturated; combined TH1.1+TH2 doubles every 3.6 months.',
    keyMetrics: [{ label: 'Doubling Rate', value: '3.6 mo', context: 'TH1.1 + TH2 combined' }],
    sections: [
      {
        id: 'sec-1',
        heading: 'Suite Saturation',
        bodyMarkdown: 'Models saturated TH1.1 tasks up to 30 hours [16].',
        citationIds: [16],
      },
    ],
    citationIds: [16],
    caveats: ['Human baselines support only 9% of task-time estimates.'],
  },
  {
    id: 'UF-R04',
    title: 'Mechanistic Introspection',
    subtitle: 'Attribution graphs and Assistant Axis',
    area: 'Interpretability & Introspection',
    trackLabel: 'Track 5',
    anchors: ['UFEC:A1', 'UFEC:A3'],
    publishedDate: '2026-11-27',
    verificationLabel: 'Source-checked',
    tier: 'read',
    readMinutes: 8,
    executiveSummary: 'Introspective detection fits generic anomaly sensitivity.',
    keyMetrics: [],
    sections: [
      {
        id: 'sec-2',
        heading: 'Introspection Critiques',
        bodyMarkdown: 'Open-model replications are mixed [61].',
        citationIds: [61],
      },
    ],
    citationIds: [61],
    caveats: [],
  },
];

test('filterReports filters accurately by area, anchor, and full-text query', () => {
  assert.equal(
    filterReports(sampleReports, { query: '', area: 'All', anchor: 'All' }).length,
    2
  );
  assert.equal(
    filterReports(sampleReports, {
      query: '',
      area: 'Interpretability & Introspection',
      anchor: 'All',
    })[0].id,
    'UF-R04'
  );
  assert.equal(
    filterReports(sampleReports, { query: '30 hours', area: 'All', anchor: 'UFEC:A5' })[0].id,
    'UF-R01'
  );
  assert.equal(
    filterReports(sampleReports, { query: 'nonexistent', area: 'All', anchor: 'All' }).length,
    0
  );
});

test('filterVerdictDeltas filters by effect, session, and query', () => {
  const deltas: VerdictDelta[] = [
    {
      id: 'd1',
      anchor: 'A7',
      checkId: 'T4-02',
      session: 'Session 3',
      effect: 'weakens',
      finding: 'ARC-AGI-3 reached 81.2% Standard on Fable 5.2',
      tier: 'read',
      relatedReportId: 'UF-R02',
      citationIds: [9],
    },
    {
      id: 'd2',
      anchor: 'D2',
      checkId: 'C-01',
      session: 'Session 2',
      effect: 'changes',
      finding: 'No single 570B model exists; 405B + 140.6B = 545.6B',
      tier: 'read',
      relatedReportId: 'UF-R06',
      citationIds: [69],
    },
  ];

  assert.equal(
    filterVerdictDeltas(deltas, { query: '', effect: 'weakens', session: 'All' }).length,
    1
  );
  assert.equal(
    filterVerdictDeltas(deltas, { query: '545.6B', effect: 'All', session: 'Session 2' })[0].checkId,
    'C-01'
  );
});

test('filterModels supports family and conflict-only toggles', () => {
  const models: ModelRegistryEntry[] = [
    {
      leadNum: '3.13',
      model: 'zephyr-orpo-141b-A35b-v0.1',
      family: 'Zephyr',
      params: '141B / 39B active',
      context: '—',
      license: 'Apache-2.0',
      vocabConfig: '—',
      releaseOrReport: 'arXiv 2403.07691',
      repo: 'HuggingFaceH4/zephyr-orpo-141b-A35b-v0.1',
      notes: 'Base Mixtral-8x22B',
      conflictFlag: 'Repo name says 35B active; card says 39B active',
      citationIds: [69],
    },
    {
      leadNum: '3.7',
      model: 'Qwen3',
      family: 'Qwen',
      params: '235B / 22B active',
      context: '32,768 native',
      license: 'Apache-2.0',
      vocabConfig: '151,936',
      releaseOrReport: 'arXiv 2505.09388',
      repo: 'Qwen/Qwen3-235B-A22B',
      notes: 'Padding differs from Qwen2.x',
      citationIds: [69],
    },
  ];

  assert.equal(
    filterModels(models, { query: '', family: 'All', conflictsOnly: true }).length,
    1
  );
  assert.equal(
    filterModels(models, { query: '151,936', family: 'Qwen', conflictsOnly: false })[0].leadNum,
    '3.7'
  );
});

test('extractFullInteractionOutput combines multiple model_output steps and proof-of-work traces', () => {
  const result = extractFullInteractionOutput([
    {
      type: 'thought',
      summary: [{ type: 'text', text: 'Checking METR Q4 2026 blog post.' }],
    },
    {
      type: 'google_search_call',
      arguments: { queries: ['METR Q4 2026 capability update TH2'] },
    },
    {
      type: 'model_output',
      content: [{ type: 'text', text: '## Section 1\nFirst segment.' }],
    },
    {
      type: 'model_output',
      content: [{ type: 'text', text: '## Section 2\nSecond segment.' }],
    },
  ]);

  assert.equal(result.traceSteps.length, 2);
  assert.equal(result.traceSteps[0].type, 'thought');
  assert.equal(result.traceSteps[1].type, 'search');
  assert.ok(result.fullText.includes('First segment.'));
  assert.ok(result.fullText.includes('Second segment.'));
});

test('extractCitationsFromMarkdown and parseMarkdownIntoSections structure generated output', () => {
  const md = `## Executive Summary\nMETR published [Q4 Capability Update](https://metr.org/blog/2026-11-20-q4-2026-capability-update/) showing TH1.1 saturation.\n\n## ARC-AGI-3\nSee [Kepler Paper](https://arxiv.org/pdf/2610.00834) for harness analysis.`;
  const citations = extractCitationsFromMarkdown(md, 200);
  assert.equal(citations.length, 2);
  assert.equal(citations[0].id, 200);
  assert.equal(citations[1].identifier, 'arXiv 2610.00834');

  const parsed = parseMarkdownIntoSections(md, citations);
  assert.equal(parsed.sections.length, 2);
  assert.deepEqual(parsed.sections[0].citationIds, [200]);
  assert.deepEqual(parsed.sections[1].citationIds, [201]);
});

test('buildReportMarkdownExport outputs cited markdown with bibliography', () => {
  const citationMap = new Map<number, CitationRecord>([
    [
      16,
      {
        id: 16,
        title: 'AI R&D-relevant model capabilities are improving rapidly',
        url: 'https://metr.org/blog/2026-11-20-q4-2026-capability-update/',
        type: 'Primary',
        opened: 'Opened',
        label: 'Source-checked',
      },
    ],
  ]);
  const exported = buildReportMarkdownExport(sampleReports[0], citationMap);
  assert.ok(exported.includes('# UF-R01: METR Time Horizons Update'));
  assert.ok(exported.includes('## Sources & Provenance'));
  assert.ok(exported.includes('https://metr.org/blog/2026-11-20-q4-2026-capability-update/'));
});
