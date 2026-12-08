export type EvidenceLabel =
  | 'Observed'
  | 'Source-checked'
  | 'Derived'
  | 'Unverified'
  | 'Speculative';

export type VerificationTier = 'candidate' | 'read' | 'verified';

export type SourceAccessState =
  | 'Opened'
  | 'Snippet'
  | 'Not opened'
  | 'Gated'
  | 'Paywalled';

export type SourceKind =
  | 'Primary'
  | 'Primary (paper)'
  | 'Primary (social)'
  | 'Secondary';

export type VerdictEffect = 'strengthens' | 'caveat' | 'weakens' | 'changes';

export type CatalogArea =
  | 'Safety & Capability'
  | 'Interpretability & Introspection'
  | 'Attractors & Honesty'
  | 'Open-Weight Models & Tokenizers'
  | 'Consciousness & Formal Tools'
  | 'Custom Deep Research';

export interface CitationRecord {
  id: number;
  title: string;
  url: string;
  orgOrAuthors?: string;
  date?: string;
  identifier?: string;
  type: SourceKind;
  opened: SourceAccessState;
  label: EvidenceLabel;
  note?: string;
}

export interface ReportCallout {
  title: string;
  body: string;
  kind: 'conflict' | 'caveat' | 'recommendation';
}

export interface ReportSection {
  id: string;
  heading: string;
  bodyMarkdown: string;
  citationIds: number[];
  callout?: ReportCallout;
}

export interface ResearchTraceStep {
  id: string;
  type: 'thought' | 'search' | 'url_context' | 'code_execution' | 'output';
  title: string;
  detail: string;
}

export interface ResearchReport {
  id: string;
  title: string;
  subtitle: string;
  area: CatalogArea;
  trackLabel: string;
  anchors: string[];
  publishedDate: string;
  verificationLabel: EvidenceLabel;
  tier: VerificationTier;
  readMinutes: number;
  executiveSummary: string;
  keyMetrics: Array<{ label: string; value: string; context: string }>;
  sections: ReportSection[];
  citationIds: number[];
  customCitations?: CitationRecord[];
  caveats: string[];
  isGenerated?: boolean;
  generationMode?: 'deep-research' | 'grounded-synthesis' | 'offline-archive';
  interactionId?: string;
  proofOfWorkSteps?: ResearchTraceStep[];
}

export interface VerdictDelta {
  id: string;
  anchor: string;
  checkId: string;
  session: 'Session 1' | 'Session 2' | 'Session 3' | 'Session 4';
  effect: VerdictEffect;
  finding: string;
  tier: VerificationTier;
  relatedReportId: string;
  citationIds: number[];
}

export interface ConflictItem {
  id: string;
  title: string;
  area: CatalogArea;
  status: 'Open conflict' | 'Needs primary check' | 'Resolved' | 'Unreachable / Gated';
  sideA: string;
  sideB: string;
  reconciliation: string;
  citationIds: number[];
  relatedReportId: string;
}

export interface ModelRegistryEntry {
  leadNum: string;
  model: string;
  family: 'Qwen' | 'Llama' | 'Zephyr' | 'Dolphin / Mixtral' | 'BAGEL';
  params: string;
  context: string;
  license: string;
  vocabConfig: string;
  releaseOrReport: string;
  repo: string;
  notes: string;
  conflictFlag?: string;
  citationIds: number[];
}

export interface TokenizerStudy {
  leadNum: string;
  title: string;
  authors: string;
  date: string;
  arxivId: string;
  finding: string;
  citationIds: number[];
}

export interface ResearchQuestion {
  id: string;
  question: string;
  origin: string;
  track: string;
  status: 'Verified (Read Tier)' | 'Expanded (Phase 2 Complete)' | 'Queued for Phase 3 Verifier';
  relatedReportId?: string;
}

export interface ResearchTrack {
  id: number;
  name: string;
  anchors: string;
  priority: 'P0' | 'P1' | 'P2' | 'P3';
  wave: number;
  creditCap: number;
  creditsSpent: number;
  status: string;
  highlights: string;
}

export interface SessionMilestone {
  session: string;
  date: string;
  phase: string;
  anchors: number;
  sources: number;
  claims: number;
  measurements: number;
  entities: number;
  relations: number;
  gaps: number;
  credits: number;
  summary: string;
}

export interface InteractionStepPayload {
  type: string;
  summary?: Array<{ type?: string; text?: string }>;
  content?: Array<{ type?: string; text?: string; mime_type?: string; data?: string }>;
  arguments?: Record<string, unknown>;
  result?: unknown;
  name?: string;
}
