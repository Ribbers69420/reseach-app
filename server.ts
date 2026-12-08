import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { extractFullInteractionOutput } from './src/utils/catalogEngine.ts';
import type { InteractionStepPayload } from './src/types/catalog.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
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
      hint: 'Enable a billing-enabled key in Settings > Secrets, switch to Grounded Synthesis, or use Offline Archive Synthesis.',
    };
  }
  if (lower.includes('400') || lower.includes('api_key_invalid') || lower.includes('api key')) {
    return {
      status: 400,
      message: 'The configured Gemini API key was rejected by the API.',
      hint: 'Verify GEMINI_API_KEY in your environment, or use Offline Archive Synthesis without a key.',
    };
  }
  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'API quota or tier limit reached for this research request.',
      hint: 'Retry later, configure a paid-tier key, or compile a local report with Offline Archive Synthesis.',
    };
  }
  if (lower.includes('enotfound') || lower.includes('econnrefused') || lower.includes('fetch failed')) {
    return {
      status: 503,
      message: 'Could not reach the external Gemini API (server appears offline).',
      hint: 'Switch to Offline Archive Synthesis to generate cited reports locally without internet access.',
    };
  }
  return {
    status: 500,
    message: rawMessage || 'Unexpected server error while contacting Gemini Interactions API.',
    hint: 'Check server connectivity and retry, or use Offline Archive Synthesis.',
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

function shouldServeStaticProduction(): boolean {
  if (process.env.NODE_ENV === 'production' || process.env.SERVE_STATIC === 'true') {
    return true;
  }
  return false;
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  // Baseline self-hosting security headers (iframe-compatible)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Catch malformed JSON bodies cleanly instead of returning HTML stack traces
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({
        error: 'Malformed JSON request body.',
        path: req.path,
      });
      return;
    }
    next(err);
  });

  const isProdStatic = shouldServeStaticProduction();

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      mode: isProdStatic ? 'production' : 'development',
      hasApiKey: Boolean(getAiClient()),
      offlineArchiveReady: true,
      timestamp: new Date().toISOString(),
    });
  });

  // Start autonomous Deep Research agent (background: true)
  app.post('/api/research/deep', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'No active Gemini API key is configured on the server.',
        hint: 'Set GEMINI_API_KEY for live Deep Research, or use Offline Archive Synthesis locally.',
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
        hint: 'Configure GEMINI_API_KEY in your environment.',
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
    if (!interactionId || interactionId.length > 200 || !/^[a-zA-Z0-9._-]+$/.test(interactionId)) {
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
        hint: 'Set GEMINI_API_KEY for live grounded reports, or use Offline Archive Synthesis locally.',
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

  // Return strict JSON 404 for unknown API paths instead of falling through to SPA HTML
  app.all('/api/*', (req, res) => {
    res.status(404).json({
      error: `API endpoint not found: ${req.method} ${req.path}`,
    });
  });

  const http = await import('http');
  const server = http.createServer(app);

  if (!isProdStatic) {
    const { createServer: createViteServer } = await import('vite');
    const enableHmr = process.env.ENABLE_HMR === 'true' && process.env.DISABLE_HMR !== 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: enableHmr ? { server } : false,
        ws: enableHmr ? undefined : false,
      },
      appType: 'spa',
    });

    // In Vite 8 middlewareMode with HMR disabled, /@vite/client still attempts a WebSocket
    // connection to port 24678. Serve a clean WebSocket-free shim preserving CSS style injection.
    if (!enableHmr) {
      const noHmrViteClientModule = [
        'const sheetsMap = new Map();',
        'export function updateStyle(id, content) {',
        '  let style = sheetsMap.get(id);',
        '  if (!style) {',
        '    style = document.createElement("style");',
        '    style.setAttribute("type", "text/css");',
        '    style.setAttribute("data-vite-dev-id", id);',
        '    style.textContent = content;',
        '    document.head.appendChild(style);',
        '    sheetsMap.set(id, style);',
        '  } else {',
        '    style.textContent = content;',
        '  }',
        '}',
        'export function removeStyle(id) {',
        '  const style = sheetsMap.get(id);',
        '  if (style) {',
        '    style.remove();',
        '    sheetsMap.delete(id);',
        '  }',
        '}',
        'export function createHotContext() {',
        '  return { data: {}, accept() {}, acceptExports() {}, dispose() {}, prune() {}, decline() {}, invalidate() {}, on() {}, off() {}, send() {} };',
        '}',
        'export function injectQuery(url) { return url; }',
        'export class ErrorOverlay extends HTMLElement {}',
      ].join('\n');

      app.get('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(noHmrViteClientModule);
      });
    }

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');

    if (!fs.existsSync(indexHtmlPath)) {
      console.error(
        `Missing production build at ${indexHtmlPath}. Run "npm run build" before starting in production mode.`
      );
      process.exit(1);
    }

    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest' ||
            base === 'index.html'
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );

    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(indexHtmlPath);
    });
  }

  server.listen(PORT, HOST, () => {
    console.log(
      `Uncharted Fields Research Catalog running (${isProdStatic ? 'production' : 'development'}) on http://${HOST}:${PORT}`
    );
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down cleanly...`);
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
