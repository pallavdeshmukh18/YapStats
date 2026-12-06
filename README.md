# YapStats

A privacy-first WhatsApp chat analyzer built with React/Vite and Express. Chat ingestion, parsing, deterministic analytics, Wrapped and shareable cards run in the browser. Optional AI requests require explicit consent and send anonymous statistics plus only separately approved excerpts.

## Local development

Requires Node.js 22.x and npm 10 or newer. Run commands from the repository root:

```sh
npm ci
npm run dev
```

Vite runs on port 5173 and proxies `/api` to Express on port 5001. Configure local backend settings using `backend/.env.example`; never commit a populated environment file or private chat export.

```sh
npm run validate
npm audit
npm audit --omit=dev
```

The root npm workspaces and `package-lock.json` manage both applications. Tests use synthetic data and mocks; ordinary validation does not call live AI providers.

## Deployment preparation

The repository supports one Vercel project rooted here, preserving Vite and Express. See [Phase 7.1 deployment architecture](docs/phase-7/7.1-vercel-deployment-architecture.md) for exact settings, environment variables, local validation results and launch blockers. No deployment is performed by the validation scripts.

Deployment defaults use Groq `openai/gpt-oss-20b` with Summary, Profiles, Awards and Roast enabled; Lore and AI Wrapped remain disabled. AI availability does not imply established live output reliability. Process-local API limits are not global abuse protection; configure Vercel-level protection before public launch.

Private exports, secrets, dependency folders, build output and local Vercel state are excluded from Git. Synthetic parsing fixtures are intentionally included. Architecture and implementation notes are under [docs](docs/).
