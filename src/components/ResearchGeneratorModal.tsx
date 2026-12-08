import {
  AlertCircle,
  CheckCircle2,
  Compass,
  Database,
  Globe,
  Loader2,
  Search,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ACTIVE_CONFLICTS, RESEARCH_PRESETS } from '../data/evidenceTables';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type {
  CatalogArea,
  ResearchReport,
  ResearchTraceStep,
} from '../types/catalog';
import {
  extractCitationsFromMarkdown,
  parseMarkdownIntoSections,
} from '../utils/catalogEngine';
import { synthesizeOfflineArchiveReport } from '../utils/offlineSynthesis';

interface ResearchGeneratorModalProps {
  isOpen: boolean;
  initialPrompt?: string;
  nextReportIndex: number;
  onClose: () => void;
  onReportCreated: (report: ResearchReport) => void;
}

type ResearchMode = 'deep-research' | 'grounded-synthesis' | 'offline-archive';
type RunPhase = 'idle' | 'running' | 'plan-review' | 'error';

const AREA_OPTIONS: CatalogArea[] = [
  'Safety & Capability',
  'Interpretability & Introspection',
  'Attractors & Honesty',
  'Open-Weight Models & Tokenizers',
  'Consciousness & Formal Tools',
  'Custom Deep Research',
];

const ANCHOR_OPTIONS = [
  'UFEC:A1',
  'UFEC:A2',
  'UFEC:A3',
  'UFEC:A4',
  'UFEC:A5',
  'UFEC:A6',
  'UFEC:A7',
  'UFEC:A8',
  'UFEC:A10',
  'UFEC:B2',
  'UFEC:B4',
  'UFEC:B7',
  'UFEC:C1',
  'UFEC:D2',
  'UFEC:E5',
  'UFEC:O16',
];

function buildContextSummary(area: CatalogArea, anchors: string[]): string {
  const relevantConflicts = ACTIVE_CONFLICTS.filter(
    (c) => c.area === area || area === 'Custom Deep Research'
  ).slice(0, 4);

  const lines = [
    'Uncharted Fields Archive State (as of 28 Nov 2026, Gate G4 Complete): 3,097 sources, 673 claims, 2,950 measurements, 245 anchors, 111 open gaps.',
    anchors.length > 0 ? `Focus Anchors: ${anchors.join(', ')}` : '',
    ...relevantConflicts.map(
      (c) => `- ${c.id} (${c.status}): ${c.title} — ${c.reconciliation}`
    ),
  ].filter(Boolean);

  return lines.join('\n');
}

async function safeParseJson(response: Response): Promise<Record<string, unknown>> {
  const contentType = response.headers.get('content-type') || '';
  const text = await response.text();
  if (!text) return {};
  if (contentType.includes('application/json')) {
    try {
      return JSON.parse(text) as Record<string, unknown>;
    } catch {
      return { error: 'Received malformed JSON response from server.' };
    }
  }
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {
      error: response.ok
        ? 'Unexpected non-JSON response from server.'
        : `Server returned HTTP ${response.status}. If offline or self-hosting without an API key, switch to Offline Archive Synthesis.`,
    };
  }
}

export function ResearchGeneratorModal({
  isOpen,
  initialPrompt,
  nextReportIndex,
  onClose,
  onReportCreated,
}: ResearchGeneratorModalProps) {
  const isOnline = useOnlineStatus();

  const [mode, setMode] = useState<ResearchMode>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline-archive' : 'deep-research'
  );
  const [titleOverride, setTitleOverride] = useState('');
  const [prompt, setPrompt] = useState('');
  const [area, setArea] = useState<CatalogArea>('Safety & Capability');
  const [selectedAnchors, setSelectedAnchors] = useState<string[]>(['UFEC:A5', 'UFEC:A7']);
  const [collaborativePlanning, setCollaborativePlanning] = useState(true);

  const [phase, setPhase] = useState<RunPhase>('idle');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<{ message: string; hint?: string } | null>(null);

  // Live agent progress state
  const [activeInteractionId, setActiveInteractionId] = useState<string | null>(null);
  const [isPlanningTurn, setIsPlanningTurn] = useState(false);
  const [planMarkdown, setPlanMarkdown] = useState('');
  const [planFeedback, setPlanFeedback] = useState('');
  const [traceSteps, setTraceSteps] = useState<ResearchTraceStep[]>([]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const pollTimerRef = useRef<number | null>(null);
  const clockTimerRef = useRef<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const pollErrorStreakRef = useRef(0);

  useEffect(() => {
    if (isOpen && initialPrompt) {
      setPrompt(initialPrompt);
      setValidationError(null);
    }
  }, [isOpen, initialPrompt]);

  // Automatically shift to Offline Archive Synthesis if browser goes offline while idle
  useEffect(() => {
    if (!isOnline && phase === 'idle' && mode !== 'offline-archive') {
      setMode('offline-archive');
    }
  }, [isOnline, phase, mode]);

  // Support Escape key closing when modal is open and not mid-request
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && phase !== 'running') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  useEffect(() => {
    return () => {
      if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
      if (clockTimerRef.current) window.clearInterval(clockTimerRef.current);
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, []);

  if (!isOpen) return null;

  const stopActiveWork = () => {
    if (pollTimerRef.current) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (clockTimerRef.current) {
      window.clearInterval(clockTimerRef.current);
      clockTimerRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    pollErrorStreakRef.current = 0;
  };

  const startClock = () => {
    if (clockTimerRef.current) window.clearInterval(clockTimerRef.current);
    setElapsedSeconds(0);
    clockTimerRef.current = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
  };

  const finalizeReport = (
    fullText: string,
    steps: ResearchTraceStep[],
    interactionId: string,
    generationMode: 'deep-research' | 'grounded-synthesis'
  ) => {
    stopActiveWork();
    const citations = extractCitationsFromMarkdown(fullText, 100 + nextReportIndex * 25);
    const { executiveSummary, sections } = parseMarkdownIntoSections(fullText, citations);
    const cleanTitle =
      titleOverride.trim() ||
      prompt
        .trim()
        .replace(/[.?!]+$/, '')
        .slice(0, 86);
    const reportId = `UF-R${String(nextReportIndex).padStart(2, '0')}`;
    const wordCount = fullText.split(/\s+/).filter(Boolean).length;

    const newReport: ResearchReport = {
      id: reportId,
      title: cleanTitle,
      subtitle:
        generationMode === 'deep-research'
          ? 'Autonomous multi-step deep web research dossier synthesized via Gemini Deep Research'
          : 'Live search-grounded synthesis anchored to the Uncharted Fields Rev 1.1 catalog',
      area,
      trackLabel:
        generationMode === 'deep-research'
          ? 'Autonomous Deep Research'
          : 'Grounded Synthesis',
      anchors: selectedAnchors.length > 0 ? selectedAnchors : ['UFEC:Custom'],
      publishedDate: new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      verificationLabel: citations.length > 0 ? 'Source-checked' : 'Derived',
      tier: 'read',
      readMinutes: Math.max(3, Math.round(wordCount / 220)),
      executiveSummary,
      keyMetrics: [
        {
          label: 'Cited Sources',
          value: String(citations.length),
          context: 'Extracted from live research output',
        },
        {
          label: 'Research Steps',
          value: String(steps.length),
          context: 'Recorded reasoning & search steps',
        },
        {
          label: 'Structured Sections',
          value: String(sections.length),
          context: 'Indexed for catalog navigation',
        },
        {
          label: 'Word Count',
          value: wordCount.toLocaleString(),
          context: 'Complete report length',
        },
      ],
      sections:
        sections.length > 0
          ? sections
          : [
              {
                id: 'full-report',
                heading: 'Research Findings',
                bodyMarkdown: fullText,
                citationIds: citations.map((c) => c.id),
              },
            ],
      citationIds: [],
      customCitations: citations,
      caveats: [
        'Generated live via the Interactions API; promote claims to Verified tier only after independent Phase 3 primary-source re-check.',
      ],
      isGenerated: true,
      generationMode,
      interactionId,
      proofOfWorkSteps: steps,
    };

    setPhase('idle');
    onReportCreated(newReport);
  };

  const pollInteraction = async (interactionId: string, expectingPlan: boolean) => {
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const response = await fetch(`/api/research/status/${encodeURIComponent(interactionId)}`, {
        signal: controller.signal,
      });
      const data = await safeParseJson(response);

      if (!response.ok) {
        stopActiveWork();
        setPhase('error');
        setApiError({
          message:
            typeof data.error === 'string'
              ? data.error
              : 'Failed to poll Deep Research status.',
          hint: typeof data.hint === 'string' ? data.hint : undefined,
        });
        return;
      }

      pollErrorStreakRef.current = 0;

      if (Array.isArray(data.traceSteps)) {
        setTraceSteps(data.traceSteps as ResearchTraceStep[]);
      }

      if (data.status === 'completed') {
        const text = typeof data.fullText === 'string' ? data.fullText : '';
        if (expectingPlan) {
          stopActiveWork();
          setPlanMarkdown(text || 'Research plan prepared.');
          setPhase('plan-review');
          return;
        }
        finalizeReport(
          text || 'Research completed without text output.',
          Array.isArray(data.traceSteps) ? (data.traceSteps as ResearchTraceStep[]) : [],
          interactionId,
          'deep-research'
        );
        return;
      }

      if (data.status === 'failed' || data.status === 'cancelled') {
        stopActiveWork();
        setPhase('error');
        setApiError({
          message:
            typeof data.error === 'string'
              ? data.error
              : `Deep Research interaction ended with status: ${String(data.status)}.`,
        });
        return;
      }

      pollTimerRef.current = window.setTimeout(() => {
        void pollInteraction(interactionId, expectingPlan);
      }, 4000);
    } catch (err) {
      if (controller.signal.aborted) return;
      // Retry up to 3 transient network glitches before failing
      pollErrorStreakRef.current += 1;
      if (pollErrorStreakRef.current <= 3 && navigator.onLine) {
        pollTimerRef.current = window.setTimeout(() => {
          void pollInteraction(interactionId, expectingPlan);
        }, 4000 * pollErrorStreakRef.current);
        return;
      }
      stopActiveWork();
      setPhase('error');
      setApiError({
        message: err instanceof Error ? err.message : 'Network error while polling research job.',
        hint: 'Check connectivity or switch to Offline Archive Synthesis to compile a local report immediately.',
      });
    }
  };

  const handleStartResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    setApiError(null);

    if (prompt.trim().length < 12) {
      setValidationError(
        'Please enter a research brief of at least 12 characters describing the claims, models, or questions to investigate.'
      );
      return;
    }

    // Mode 3: 100% Offline Local Archive Synthesis (zero network, zero API key required)
    if (mode === 'offline-archive') {
      const reportId = `UF-R${String(nextReportIndex).padStart(2, '0')}`;
      const offlineReport = synthesizeOfflineArchiveReport({
        prompt: prompt.trim(),
        titleOverride,
        area,
        anchors: selectedAnchors,
        reportId,
      });
      setTitleOverride('');
      setPrompt('');
      setPhase('idle');
      onReportCreated(offlineReport);
      return;
    }

    if (!isOnline) {
      setPhase('error');
      setApiError({
        message: 'You are currently offline. Live web research requires an active connection.',
        hint: 'Switch to Offline Archive Synthesis to compile a cited dossier directly from the cached Uncharted Fields dataset.',
      });
      return;
    }

    stopActiveWork();
    setTraceSteps([]);
    setPlanMarkdown('');
    setPhase('running');
    startClock();

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const contextSummary = buildContextSummary(area, selectedAnchors);

    try {
      if (mode === 'deep-research') {
        const res = await fetch('/api/research/deep', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            prompt: prompt.trim(),
            area,
            anchors: selectedAnchors,
            collaborativePlanning,
            contextSummary,
          }),
        });
        const data = await safeParseJson(res);
        if (!res.ok) {
          stopActiveWork();
          setPhase('error');
          setApiError({
            message:
              typeof data.error === 'string'
                ? data.error
                : 'Could not start Deep Research agent.',
            hint: typeof data.hint === 'string' ? data.hint : undefined,
          });
          return;
        }
        const interactionId = String(data.interactionId ?? '');
        setActiveInteractionId(interactionId);
        setIsPlanningTurn(Boolean(data.collaborativePlanning));
        void pollInteraction(interactionId, Boolean(data.collaborativePlanning));
      } else {
        const res = await fetch('/api/research/synthesize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            prompt: prompt.trim(),
            area,
            anchors: selectedAnchors,
            contextSummary,
          }),
        });
        const data = await safeParseJson(res);
        if (!res.ok) {
          stopActiveWork();
          setPhase('error');
          setApiError({
            message:
              typeof data.error === 'string' ? data.error : 'Grounded synthesis failed.',
            hint: typeof data.hint === 'string' ? data.hint : undefined,
          });
          return;
        }
        finalizeReport(
          typeof data.fullText === 'string' ? data.fullText : '',
          Array.isArray(data.traceSteps) ? (data.traceSteps as ResearchTraceStep[]) : [],
          typeof data.interactionId === 'string' ? data.interactionId : 'grounded-run',
          'grounded-synthesis'
        );
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      stopActiveWork();
      setPhase('error');
      setApiError({
        message: err instanceof Error ? err.message : 'Unable to reach the research server.',
        hint: 'If self-hosting offline or without an API key, switch to Offline Archive Synthesis.',
      });
    }
  };

  const handlePlanAction = async (approve: boolean) => {
    if (!activeInteractionId) return;
    if (!approve && !planFeedback.trim()) {
      setValidationError('Enter specific refinement instructions before updating the plan.');
      return;
    }

    stopActiveWork();
    setValidationError(null);
    setApiError(null);
    setPhase('running');
    startClock();

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const res = await fetch('/api/research/deep/continue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          previousInteractionId: activeInteractionId,
          feedback: planFeedback.trim(),
          approve,
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) {
        stopActiveWork();
        setPhase('error');
        setApiError({
          message:
            typeof data.error === 'string'
              ? data.error
              : 'Could not continue collaborative research plan.',
          hint: typeof data.hint === 'string' ? data.hint : undefined,
        });
        return;
      }

      const nextId = String(data.interactionId ?? '');
      setActiveInteractionId(nextId);
      setIsPlanningTurn(!approve);
      setPlanFeedback('');
      void pollInteraction(nextId, !approve);
    } catch (err) {
      if (controller.signal.aborted) return;
      stopActiveWork();
      setPhase('error');
      setApiError({
        message: err instanceof Error ? err.message : 'Network error continuing research plan.',
      });
    }
  };

  const toggleAnchor = (anchor: string) => {
    setSelectedAnchors((prev) =>
      prev.includes(anchor) ? prev.filter((a) => a !== anchor) : [...prev, anchor]
    );
  };

  const applyPreset = (presetId: string) => {
    const found = RESEARCH_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setTitleOverride(found.label);
    setArea(found.area);
    setSelectedAnchors(found.anchors);
    setPrompt(found.prompt);
    setValidationError(null);
    setApiError(null);
  };

  const handleClose = () => {
    stopActiveWork();
    setPhase('idle');
    setApiError(null);
    setValidationError(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="generator-modal-title"
      onClick={() => {
        if (phase !== 'running') handleClose();
      }}
      className="fixed inset-0 z-50 bg-stone-950/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-stone-200 rounded-lg w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-xl my-auto"
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between gap-4 bg-[#F9F8F6]">
          <div>
            <p className="text-xs font-mono text-stone-500">
              NEW CATALOG DOSSIER · UF-R{String(nextReportIndex).padStart(2, '0')}
            </p>
            <h2
              id="generator-modal-title"
              className="font-editorial text-xl sm:text-2xl font-medium text-[#141413] mt-0.5"
            >
              Generate Cited Research Report
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close report generator"
            className="p-2 text-stone-500 hover:text-[#141413] rounded-md hover:bg-stone-200/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="px-6 py-5 overflow-y-auto space-y-4">
          {!isOnline && (
            <div className="flex items-center gap-2 p-3 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <WifiOff className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
              <span>
                You are offline. <strong>Offline Archive Synthesis</strong> is ready to compile a
                cited dossier immediately from the local Uncharted Fields dataset.
              </span>
            </div>
          )}

          {/* Phase 1: Input Form */}
          {(phase === 'idle' || phase === 'error') && (
            <form id="research-generator-form" onSubmit={handleStartResearch} className="space-y-4">
              {/* Research Mode Selector */}
              <fieldset className="space-y-2">
                <legend className="text-xs font-mono text-stone-500">RESEARCH ENGINE</legend>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setMode('deep-research')}
                    aria-pressed={mode === 'deep-research'}
                    className={`text-left p-3.5 rounded-md border transition-colors ${
                      mode === 'deep-research'
                        ? 'border-[#1E3A8A] bg-blue-50/40'
                        : 'border-stone-200 bg-white hover:border-stone-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#141413]">
                      <Compass className="w-4 h-4 text-[#1E3A8A] shrink-0" aria-hidden="true" />
                      <span>Deep Research</span>
                    </div>
                    <p className="mt-1 text-[11.5px] text-stone-600 leading-relaxed">
                      Multi-step web investigation with planning &amp; live trace. Requires billing key.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMode('grounded-synthesis')}
                    aria-pressed={mode === 'grounded-synthesis'}
                    className={`text-left p-3.5 rounded-md border transition-colors ${
                      mode === 'grounded-synthesis'
                        ? 'border-[#1E3A8A] bg-blue-50/40'
                        : 'border-stone-200 bg-white hover:border-stone-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#141413]">
                      <Globe className="w-4 h-4 text-[#1E3A8A] shrink-0" aria-hidden="true" />
                      <span>Grounded Synthesis</span>
                    </div>
                    <p className="mt-1 text-[11.5px] text-stone-600 leading-relaxed">
                      Live Google Search synthesis anchored to Rev 1.1. Works on standard keys.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMode('offline-archive')}
                    aria-pressed={mode === 'offline-archive'}
                    className={`text-left p-3.5 rounded-md border transition-colors ${
                      mode === 'offline-archive'
                        ? 'border-[#1E3A8A] bg-blue-50/40'
                        : 'border-stone-200 bg-white hover:border-stone-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#141413]">
                      <Database className="w-4 h-4 text-[#1E3A8A] shrink-0" aria-hidden="true" />
                      <span>Offline Archive</span>
                    </div>
                    <p className="mt-1 text-[11.5px] text-stone-600 leading-relaxed">
                      100% local synthesis across all 92 citations &amp; tables. Works offline, no key.
                    </p>
                  </button>
                </div>
              </fieldset>

              {/* Quick Phase 3 Presets */}
              <div className="space-y-1.5">
                <p className="text-xs font-mono text-stone-500">
                  PHASE 3 AUDIT PRESETS (FROM ATTACHED FILES)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {RESEARCH_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.id)}
                      className="px-2.5 py-1.5 text-xs font-medium text-stone-700 bg-[#F1EFEA] hover:bg-stone-200 rounded-md transition-colors text-left"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Brief & Title */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="report-title-input"
                    className="block text-xs font-medium text-stone-700 mb-1"
                  >
                    Dossier Title (optional)
                  </label>
                  <input
                    id="report-title-input"
                    type="text"
                    value={titleOverride}
                    onChange={(e) => setTitleOverride(e.target.value)}
                    placeholder="Auto-derived from research brief if blank"
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-md focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="report-area-select"
                    className="block text-xs font-medium text-stone-700 mb-1"
                  >
                    Catalog Domain
                  </label>
                  <select
                    id="report-area-select"
                    value={area}
                    onChange={(e) => setArea(e.target.value as CatalogArea)}
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-md focus:outline-none focus:border-[#1E3A8A]"
                  >
                    {AREA_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="research-prompt-textarea"
                  className="block text-xs font-medium text-stone-700 mb-1"
                >
                  Research Brief &amp; Verification Questions
                </label>
                <textarea
                  id="research-prompt-textarea"
                  rows={3}
                  value={prompt}
                  onChange={(e) => {
                    setPrompt(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  placeholder="Specify the claims, benchmarks, papers, or conflicts to analyze with primary citations..."
                  className="w-full px-3.5 py-2 text-sm bg-white border border-stone-200 rounded-md focus:outline-none focus:border-[#1E3A8A] leading-relaxed"
                />
                {validationError && (
                  <p role="alert" className="mt-1.5 text-xs text-red-700 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{validationError}</span>
                  </p>
                )}
              </div>

              {/* Linked Anchors */}
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-stone-700">
                  Link Uncharted Fields Anchors (provides archive context)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {ANCHOR_OPTIONS.map((anchor) => {
                    const active = selectedAnchors.includes(anchor);
                    return (
                      <button
                        key={anchor}
                        type="button"
                        onClick={() => toggleAnchor(anchor)}
                        aria-pressed={active}
                        className={`px-2 py-1 font-mono text-xs rounded transition-colors ${
                          active
                            ? 'bg-[#141413] text-white'
                            : 'bg-[#F1EFEA] text-stone-700 hover:bg-stone-200'
                        }`}
                      >
                        {anchor}
                      </button>
                    );
                  })}
                </div>
              </div>

              {mode === 'deep-research' && (
                <label className="flex items-start gap-2.5 p-3 bg-[#F9F8F6] border border-stone-200 rounded-md cursor-pointer">
                  <input
                    type="checkbox"
                    checked={collaborativePlanning}
                    onChange={(e) => setCollaborativePlanning(e.target.checked)}
                    className="mt-0.5 rounded border-stone-300 text-[#1E3A8A] focus:ring-[#1E3A8A]"
                  />
                  <span className="text-xs text-stone-700 leading-relaxed">
                    <strong className="text-[#141413]">Collaborative planning:</strong> Review and
                    refine the agent&apos;s research plan before executing the full web sweep.
                  </span>
                </label>
              )}

              {/* Server Error Propagation Banner */}
              {apiError && (
                <div
                  role="alert"
                  className="p-4 bg-red-50/70 border border-red-200 rounded-md space-y-2"
                >
                  <div className="flex items-start gap-2 text-sm font-medium text-red-900">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
                    <span>{apiError.message}</span>
                  </div>
                  {apiError.hint && <p className="text-xs text-red-800 pl-6">{apiError.hint}</p>}
                  <div className="pl-6 pt-1 flex flex-wrap items-center gap-4">
                    {mode === 'deep-research' && isOnline && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('grounded-synthesis');
                          setApiError(null);
                        }}
                        className="text-xs font-semibold text-[#1E3A8A] hover:underline"
                      >
                        Switch to Grounded Synthesis →
                      </button>
                    )}
                    {mode !== 'offline-archive' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('offline-archive');
                          setApiError(null);
                        }}
                        className="text-xs font-semibold text-[#1E3A8A] hover:underline"
                      >
                        Compile via Offline Archive Synthesis →
                      </button>
                    )}
                  </div>
                </div>
              )}
            </form>
          )}

          {/* Phase 2: Live Research Progress & Proof-of-Work Timeline */}
          {phase === 'running' && (
            <div className="space-y-5 py-2">
              <div className="flex items-center justify-between gap-4 p-4 bg-[#F9F8F6] border border-stone-200 rounded-md">
                <div className="flex items-center gap-3">
                  <Loader2
                    className="w-5 h-5 text-[#1E3A8A] animate-spin shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-semibold text-[#141413]">
                      {mode === 'deep-research'
                        ? isPlanningTurn
                          ? 'Drafting collaborative research plan...'
                          : 'Autonomous Deep Research in progress...'
                        : 'Running Google Search-grounded synthesis...'}
                    </p>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Gathering primary sources, cross-checking claims, and indexing citations.
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs text-stone-600 tabular-nums shrink-0">
                  {elapsedSeconds}s elapsed
                </span>
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-mono text-stone-500">LIVE RESEARCH PROOF OF WORK</p>
                {traceSteps.length === 0 ? (
                  <div className="p-4 border border-stone-200 rounded-md text-xs text-stone-500">
                    Waiting for initial agent reasoning and search queries...
                  </div>
                ) : (
                  <ol className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {traceSteps.map((step, i) => (
                      <li
                        key={step.id}
                        className="p-3 bg-white border border-stone-200 rounded-md text-xs space-y-1"
                      >
                        <div className="flex items-center gap-2 font-mono text-stone-500">
                          <Search className="w-3.5 h-3.5 text-[#1E3A8A]" aria-hidden="true" />
                          <span className="font-semibold text-[#141413]">
                            {String(i + 1).padStart(2, '0')}. {step.title}
                          </span>
                        </div>
                        <p className="text-stone-700 leading-relaxed pl-5">{step.detail}</p>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          )}

          {/* Phase 3: Collaborative Plan Review */}
          {phase === 'plan-review' && (
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                <span>Proposed Research Plan Ready for Review</span>
              </div>

              <div className="p-5 bg-[#F9F8F6] border border-stone-200 rounded-md max-h-72 overflow-y-auto report-prose text-sm">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{planMarkdown}</ReactMarkdown>
              </div>

              <div>
                <label
                  htmlFor="plan-feedback-input"
                  className="block text-xs font-medium text-stone-700 mb-1.5"
                >
                  Optional Plan Adjustments (leave blank to approve as proposed)
                </label>
                <textarea
                  id="plan-feedback-input"
                  rows={2}
                  value={planFeedback}
                  onChange={(e) => setPlanFeedback(e.target.value)}
                  placeholder="e.g. Emphasize primary ARC Prize results pages and exclude secondary blog mirrors..."
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-md focus:outline-none focus:border-[#1E3A8A]"
                />
                {validationError && (
                  <p role="alert" className="mt-1 text-xs text-red-700">
                    {validationError}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <div className="px-6 py-4 border-t border-stone-200 bg-[#F9F8F6] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 text-sm font-medium text-stone-700 hover:text-[#141413] transition-colors"
          >
            {phase === 'running' ? 'Cancel & Close' : 'Close'}
          </button>

          <div className="flex items-center gap-2.5">
            {(phase === 'idle' || phase === 'error') && (
              <button
                type="submit"
                form="research-generator-form"
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#172D6B] rounded-md transition-colors whitespace-nowrap"
              >
                {mode === 'offline-archive' ? (
                  <Database className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                )}
                <span>
                  {mode === 'offline-archive'
                    ? 'Compile Offline Dossier'
                    : mode === 'deep-research'
                    ? collaborativePlanning
                      ? 'Draft Research Plan'
                      : 'Run Deep Research'
                    : 'Generate Grounded Report'}
                </span>
              </button>
            )}

            {phase === 'plan-review' && (
              <>
                <button
                  type="button"
                  onClick={() => void handlePlanAction(false)}
                  className="px-4 py-2 text-sm font-medium text-stone-700 bg-white border border-stone-300 hover:border-stone-400 rounded-md transition-colors"
                >
                  Refine Plan
                </button>
                <button
                  type="button"
                  onClick={() => void handlePlanAction(true)}
                  className="px-5 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#172D6B] rounded-md transition-colors"
                >
                  Approve &amp; Execute
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
