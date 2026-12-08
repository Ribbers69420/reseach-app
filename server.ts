import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { extractFullInteractionOutput } from './src/utils/catalogEngine.ts';
import type { InteractionStepPayload } from './src/types/catalog.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DEEP_RESEARCH_AGENT = 'deep-research-preview-04-2026';
const GROUNDED_MODEL = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({ apiKey });
}

function formatApiError(err: unknown): { status: number; message: string; hint: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (lower.includes('403') || lower.includes('permission_denied') || lower.includes('billing')) {
    return {
      status: 403,
      message: 'Deep Research requires a billing-enabled Gemini API key with access to Interactions agents.',
      hint: 'Enable a billing-enabled key in Settings > Secrets, or switch to Grounded Synthesis mode.',
    };
  }
  if (lower.includes('400') || lower.includes('api_key_invalid') || lower.includes('api key')) {
    return {
      status: 400,
      message: 'The configured Gemini API key was rejected by the API.',
      hint: 'Verify GEMINI_API_KEY in Settings > Secrets and try again.',
    };
  }
  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'API quota or tier limit reached for this research request.',
      hint: 'Autonomous Deep Research requires a paid-tier API key in Settings > Secrets, or retry later.',
    };
  }
  return {
    status: 500,
    message: rawMessage || 'Unexpected server error while contacting Gemini Interactions API.',
    hint: 'Check server connectivity and retry.',
  };
}

function buildResearchPrompt(params: {
  prompt: string;
  area?: string;
  anchors?: string[];
  contextSummary?: string;
}): string {
  const areaLine = params.area ? `Target Catalog Domain: ${params.area}` : '';
  const anchorLine =
    params.anchors && params.anchors.length > 0
      ? `Linked Uncharted Fields Anchors: ${params.anchors.join(', ')}`
      : '';
  const contextBlock = params.contextSummary
    ? `\nExisting Uncharted Fields Archive Context (Revision 1.1 & Research Plan Sessions 1–4):\n${params.contextSummary}\n`
    : '';

  return [
    'You are producing an in-depth, rigorously cited research dossier for the Uncharted Fields Evidence Catalog.',
    areaLine,
    anchorLine,
    contextBlock,
    'Research Brief:',
    params.prompt.trim(),
    '',
    'Strict Formatting & Epistemic Rules:',
    '1. Structure the report with clear Markdown level-2 headings (## 1. ..., ## 2. ..., etc.) so it indexes cleanly into a navigable catalog.',
    '2. Include at least one structured Markdown comparison table with exact figures, units, dates, and experimental conditions.',
    '3. Cite primary sources inline using standard Markdown links like [Source Title](https://...) wherever claims or measurements appear.',
    '4. Explicitly distinguish primary records from secondary reporting, note unresolved conflicts or gated/paywalled sources, and end with a "## Caveats & Verification Boundaries" section and a "## Sources" bibliography.',
  ]
    .filter(Boolean)
    .join('\n');
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasApiKey: Boolean(getAiClient()) });
  });

  // Start autonomous Deep Research agent (background: true)
  app.post('/api/research/deep', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'No active Gemini API key is configured on the server.',
        hint: 'Select a billing-enabled Gemini API key in Settings > Secrets to run autonomous Deep Research.',
      });
      return;
    }

    const { prompt, area, anchors, collaborativePlanning, contextSummary } = req.body ?? {};
    if (typeof prompt !== 'string' || prompt.trim().length < 12) {
      res.status(400).json({
        error: 'Please enter a research question or brief of at least 12 characters.',
      });
      return;
    }

    try {
      const fullPrompt = buildResearchPrompt({
        prompt,
        area: typeof area === 'string' ? area : undefined,
        anchors: Array.isArray(anchors) ? anchors.filter((a): a is string => typeof a === 'string') : [],
        contextSummary: typeof contextSummary === 'string' ? contextSummary.slice(0, 4000) : undefined,
      });

      const interaction = await ai.interactions.create({
        agent: DEEP_RESEARCH_AGENT,
        input: fullPrompt,
        background: true,
        agent_config: {
          type: 'deep-research',
          thinking_summaries: 'auto',
          collaborative_planning: Boolean(collaborativePlanning),
        },
      });

      res.json({
        interactionId: interaction.id,
        status: interaction.status,
        collaborativePlanning: Boolean(collaborativePlanning),
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message, hint: formatted.hint });
    }
  });

  // Continue collaborative plan (refine or approve -> returns NEW child interaction ID)
  app.post('/api/research/deep/continue', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'No active Gemini API key is configured on the server.',
        hint: 'Configure GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { previousInteractionId, feedback, approve } = req.body ?? {};
    if (typeof previousInteractionId !== 'string' || !previousInteractionId.trim()) {
      res.status(400).json({ error: 'Missing previousInteractionId.' });
      return;
    }
    const inputText =
      approve === true
        ? typeof feedback === 'string' && feedback.trim()
          ? feedback.trim()
          : 'Plan approved. Proceed to execute the full cited catalog report.'
        : typeof feedback === 'string' && feedback.trim()
        ? feedback.trim()
        : '';

    if (!inputText) {
      res.status(400).json({ error: 'Please provide feedback to refine the research plan.' });
      return;
    }

    try {
      const nextInteraction = await ai.interactions.create({
        agent: DEEP_RESEARCH_AGENT,
        input: inputText,
        previous_interaction_id: previousInteractionId.trim(),
        background: true,
        agent_config: {
          type: 'deep-research',
          thinking_summaries: 'auto',
          collaborative_planning: approve !== true,
        },
      });

      res.json({
        interactionId: nextInteraction.id,
        status: nextInteraction.status,
        collaborativePlanning: approve !== true,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message, hint: formatted.hint });
    }
  });

  // Poll status & extract live proof-of-work steps + complete multi-step text
  app.get('/api/research/status/:interactionId', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'No active Gemini API key is configured on the server.',
      });
      return;
    }

    const { interactionId } = req.params;
    if (!interactionId || interactionId.length > 200) {
      res.status(400).json({ error: 'Invalid interactionId.' });
      return;
    }

    try {
      const result = await ai.interactions.get(interactionId);
      const rawSteps = Array.isArray((result as { steps?: unknown[] }).steps)
        ? ((result as { steps?: InteractionStepPayload[] }).steps ?? [])
        : [];
      const { fullText, traceSteps } = extractFullInteractionOutput(rawSteps);

      res.json({
        interactionId: result.id,
        status: result.status,
        fullText,
        traceSteps,
        error: (result as { error?: unknown }).error ?? null,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message, hint: formatted.hint });
    }
  });

  // Fast grounded synthesis using gemini-4-hydrogen + Google Search via Interactions API
  app.post('/api/research/synthesize', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'No active Gemini API key is configured on the server.',
        hint: 'Configure GEMINI_API_KEY in Settings > Secrets to generate live grounded reports.',
      });
      return;
    }

    const { prompt, area, anchors, contextSummary } = req.body ?? {};
    if (typeof prompt !== 'string' || prompt.trim().length < 12) {
      res.status(400).json({
        error: 'Please enter a research question or brief of at least 12 characters.',
      });
      return;
    }

    try {
      const fullPrompt = buildResearchPrompt({
        prompt,
        area: typeof area === 'string' ? area : undefined,
        anchors: Array.isArray(anchors) ? anchors.filter((a): a is string => typeof a === 'string') : [],
        contextSummary: typeof contextSummary === 'string' ? contextSummary.slice(0, 4000) : undefined,
      });

      const interaction = await ai.interactions.create({
        model: GROUNDED_MODEL,
        input: fullPrompt,
        tools: [{ type: 'google_search' }],
      });

      const rawSteps = Array.isArray((interaction as { steps?: unknown[] }).steps)
        ? ((interaction as { steps?: InteractionStepPayload[] }).steps ?? [])
        : [];
      const { fullText, traceSteps } = extractFullInteractionOutput(rawSteps);
      const finalText = fullText || interaction.output_text || '';

      res.json({
        interactionId: interaction.id,
        status: interaction.status ?? 'completed',
        fullText: finalText,
        traceSteps,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message, hint: formatted.hint });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Uncharted Fields Research Catalog running on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
