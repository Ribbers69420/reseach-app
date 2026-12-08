# Uncharted Fields Research Catalog

An offline-ready, self-hostable Progressive Web App (PWA) for navigating, verifying, and synthesizing cited research dossiers from the Uncharted Fields Evidence Check (Rev 1.1) and Research Plan (v0.1, Sessions 1–4).

## Self-Hosting (Node.js 22+)

1. Install dependencies and build the static bundle + service worker:
   ```bash
   npm install
   npm run build
   ```
2. Start the self-hosted server (works with or without a `GEMINI_API_KEY`):
   ```bash
   NODE_ENV=production PORT=3000 node server.ts
   ```
   - Open `http://localhost:3000`.
   - To enable live **Grounded Synthesis** or **Autonomous Deep Research**, set `GEMINI_API_KEY` in `.env` or your environment.
   - Without an API key or internet connection, all 7 bundled dossiers, 92 master citations, 33 verdict deltas, 7 conflicts, 17 model registry entries, 4 tokenizer studies, 14 research questions, JSON backup/restore, and **Offline Archive Synthesis** operate 100% locally.

## Offline & PWA Support

- Precaches the full application bundle, icons, and archive data via Workbox (`sw.js`).
- Caches Google Fonts on first visit and falls back cleanly to system editorial typography when offline.
- Use **Backup JSON** / **Import JSON** in the footer to export or migrate your locally generated dossiers across browsers or machines.
