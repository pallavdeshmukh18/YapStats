# MVP backend architecture

The backend supplies optional AI insights. Client-side parsing from Phase 1.3 and future deterministic analytics remain independent. The existing frontend, parser contracts, fixtures and phase documents are unchanged.

## Modules

```text
backend/
├── src/
│   ├── app.js                       # Injectable Express factory
│   ├── server.js                    # Environment loading, HTTP lifecycle, signal handling
│   ├── config/env.js                # Zod environment validation
│   ├── routes/ai.routes.js          # Six POST routes and capabilities
│   ├── controllers/ai.controller.js # HTTP translation and cancellation
│   ├── services/
│   │   ├── ai.service.js            # Shared generation pipeline, deadlines and capacity
│   │   └── providers/
│   │       ├── index.js             # Lazy provider factory
│   │       ├── openai.js
│   │       ├── gemini.js
│   │       ├── groq.js
│   │       ├── mock.js
│   │       └── errors.js            # Safe error/retry classification
│   ├── middleware/
│   │   ├── request-context.js       # Server-generated IDs and completion logs
│   │   ├── rate-limits.js
│   │   ├── validate-ai.js           # Consent and request validation
│   │   └── errors.js               # Unified public errors
│   ├── validators/ai.schemas.js    # Versioned payloads, outputs and evidence checks
│   ├── prompts/v1.js               # Versioned feature instructions
│   └── utils/
│       ├── api-error.js
│       ├── logger.js               # Closed-field structured logger
│       └── abort.js
├── tests/                          # Synthetic Vitest/Supertest and fake SDK clients
├── .env.example
├── eslint.config.js
└── vitest.config.js
```

```mermaid
flowchart LR
  F[Future frontend: approved aggregates/excerpts] --> M[Helmet, CORS, IDs, body and rate limits]
  M --> V[Consent and Zod validation]
  V --> C[Feature controller]
  C --> S[Shared AI service]
  S --> P[Versioned prompt plus fact catalog]
  P --> A[Selected provider adapter]
  A --> J[JSON, schema and evidence validation]
  J --> C
  C --> F
```

`createApp({config, logger, provider})` permits isolated tests without reading private environment files or contacting providers. `server.js` is the executable boundary; only it loads dotenv and starts listening. Importing app/server code in tests does not start a service. Provider SDKs are initialized lazily after consent/validation and configuration checks.

## Contracts and ownership

Request/response version is `1.0`; prompt version is `1.0.0`. Zod schemas are independent of frontend parser entities. The browser must map local participant IDs to p1/p2/etc. and supply deterministic counts; no original sender labels, file names, raw exports or parser Message arrays are accepted.

The backend validates aggregate consistency and creates stable evidence references. It does not calculate chat analytics, reconstruct WhatsApp records or assign deterministic statistical awards. AI awards are explicitly interpretive entertainment grounded in supplied evidence.

HTTP success responses contain success, requestId, data and, for generation, meta. Failures contain success:false, requestId and a fixed code/message. Zod issues, provider messages and stack traces are never serialized to clients. Health uses the same envelope and returns a draining error during shutdown.

## Lifecycle

Startup validates configuration before listening. Graceful SIGTERM/SIGINT handling stops accepting connections, marks the service as draining, permits current requests to finish during the configured grace period, then aborts remaining generations and closes connections. Shutdown is idempotent. Incoming HTTP requests have bounded header/body reception time; AI work has its own total deadline.

The server holds no data store or result cache. Payloads, prompts and generated content exist transiently in request/SDK memory. Request-local references are released after completion. No persistence or conversation session service exists.

## Security and bounded work

Defaults are 64 KiB request bodies, a 16000-unit input-budget proxy, 1800 output tokens, 32 KiB output JSON, four active generations, one retry and a 15-second total deadline. Schema limits cap participants/excerpts. Each bound is configurable or explicitly documented as an initial MVP policy. There is no unbounded retry, request queue, cross-provider fallback or raw export ingestion.

Rate limits use process-local memory and per-IP keys. Proxy trust is a configured hop count rather than trust-all. This is a single-process MVP, not a distributed abuse-prevention system. No authentication was added, as requested.

## Tests and validation

Backend tests cover every endpoint, malformed requests, missing consent, schema/evidence failures, rate limits, CORS, prompt injection boundaries, safe logging, provider normalization, cancellation/timeouts, retries, capacity and SDK request shapes. All provider calls are mocked; no paid or private-data call occurs. A separate temporary local smoke check verified real startup, health, mock generation, graceful SIGTERM and invalid-environment exit behavior.

Frontend TypeScript, ESLint, parser tests and production build are run separately as regressions. Reference exports are checked by hashes and Git ignore/index status without being submitted to this backend.

## Architectural deviations and unresolved integration

- The existing app module now exports a factory rather than constructing a singleton that reads environment implicitly. This enables dependency injection and prevents test side effects.
- Runtime schemas replace speculative frontend analytics coupling. A frontend adapter must implement the explicit aggregate payload later.
- Node watch mode replaces nodemon, eliminating the audited development advisory chain without adding infrastructure.
- Groq uses JSON-object mode plus server-side strict validation; schema adherence is not assumed for arbitrary operator-selected models.
- No live external account/model validation was performed. Configured capabilities reflect local configuration, not upstream availability.
- No frontend consent/upload/dashboard work, database, authentication, ZIP extraction or backend parsing was added.

## Final validation record

| Check | Result |
|---|---|
| Backend Vitest/Supertest | 77 passed across four test files; SDK calls mocked and external fetch blocked |
| Backend ESLint | Passed |
| Backend syntax check | Passed |
| Actual server smoke check | Startup, health, mock generation, graceful SIGTERM and invalid environment exit passed |
| Refreshed dependency installation audit | Zero reported vulnerabilities after replacing nodemon |
| Frontend Vitest | Existing 87 parser tests passed |
| Frontend ESLint | Passed |
| Frontend TypeScript + production build | Passed |
| Reference export hygiene | SHA-256 unchanged; ignored and untracked |

Supertest and the smoke check needed loopback socket access outside the execution sandbox. They used no real AI credentials or provider calls. Dependency downloads and documentation research did not transmit private exports.
