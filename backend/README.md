# YapStats MVP backend

Express ES modules API for optional, consent-based AI insights. Parsing and deterministic analytics stay in the browser. There are no uploads, database, authentication, chat persistence or frontend changes.

## Run locally

Use Node **22.12 or newer**. Tested with Node 22.23.2.

```sh
cd backend
npm ci
AI_PROVIDER=mock npm run dev
```

Defaults bind to `127.0.0.1:5001`. `npm start` runs without watch mode. Existing `.env` files are loaded only by the server entry point; process environment values take precedence. Use `.env.example` to create a configuration if none exists, or add needed values to an existing configuration. This implementation did not overwrite the private `.env`.

```sh
curl http://127.0.0.1:5001/api/health
curl http://127.0.0.1:5001/api/ai/capabilities
```

`mock` produces schema-valid demonstration content without a model or external data transfer. Responses explicitly identify it as mock output. Production defaults to `disabled` when AI_PROVIDER is unset. No external model is selected automatically.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Health; 503 while draining |
| GET | `/api/ai/capabilities` | Features, configured state, limits and privacy information |
| POST | `/api/ai/summary` | Evidence-linked overview |
| POST | `/api/ai/participants` | Anonymous participant activity insights |
| POST | `/api/ai/awards` | Playful personalized AI awards |
| POST | `/api/ai/roast` | Gentle/playful opt-in roast |
| POST | `/api/ai/lore` | Evidence-backed highlights/themes |
| POST | `/api/ai/wrapped` | Structured Wrapped slides |

All POST bodies use version `1.0`, explicit AI consent, anonymous IDs and supplied aggregates. Approved excerpts are optional and require separate sharing consent. See [complete contracts and synthetic examples](../docs/backend/api-contracts.md). Missing consent returns 403. The API does not accept parser Conversation objects or raw exports.

## External providers

Set AI_PROVIDER to `openai`, `gemini` or `groq`, AI_MODEL to an operator-selected model, and the corresponding server-only API key. Official SDK adapters share the same generation/validation pipeline. A configured state means key/model presence, **not** a verified account, available model, quota or successful paid call. The selected model must support the adapter's JSON mode and configured context/output budgets. Unsupported model parameters return normalized errors; no silent provider fallback occurs.

External providers process submitted statistics and any approved excerpts under their own terms and retention policies. Obtain informed consent before sending them. OpenAI requests set `store:false`; that does not establish zero provider retention. No real provider calls were made during implementation tests.

## Configuration

All numeric values are validated at startup. Invalid configuration exits with code 1 and a safe INVALID_CONFIG log, without echoing values.

| Variable | Default / meaning |
|---|---|
| NODE_ENV | development; development/test/production |
| HOST / PORT | 127.0.0.1 / 5001 |
| CORS_ORIGINS | Exact comma-separated origins; localhost:5173 in development, empty in production if no value supplied |
| FRONTEND_URL | Legacy fallback for CORS_ORIGINS |
| TRUST_PROXY_HOPS | 0; bounded 0–5, set only for the actual trusted proxy topology |
| BODY_LIMIT_BYTES | 65536; JSON only, compressed bodies rejected |
| API_RATE_LIMIT / AI_RATE_LIMIT | 120 / 10 per IP per window; AI count shared across all six POST endpoints |
| RATE_WINDOW_MS | 900000 |
| AI_PROVIDER | mock in development/test; disabled in production if unset |
| AI_MODEL | Empty; required for external providers |
| OPENAI_API_KEY / GEMINI_API_KEY / GROQ_API_KEY | Empty; server-only, selected provider's key required |
| AI_TIMEOUT_MS | 15000; total generation deadline |
| AI_MAX_RETRIES / AI_RETRY_BASE_MS | 1 / 100; retries 0–2, exponential bounded backoff |
| AI_MAX_INPUT_TOKENS | 16000; conservative UTF-8-byte input-budget proxy including prompts/schema, not model-specific tokenization |
| AI_MAX_OUTPUT_TOKENS | 1800; passed to the selected SDK |
| AI_MAX_OUTPUT_BYTES | 32768; rejects oversized returned JSON |
| AI_MAX_CONCURRENT_REQUESTS | 4; fail-fast capacity gate, no queue retaining payloads |
| SHUTDOWN_GRACE_MS | 10000; drain, then abort outstanding work and close connections |

Limits are configurable initial MVP defaults, not performance guarantees or WhatsApp format restrictions. Request schema limits additionally allow at most 100 anonymous participants and 20 excerpts of 1000 characters each. Oversized requests are rejected, never silently truncated.

## Validate

```sh
npm test
npm run lint
npm run check
```

Vitest/Supertest tests use synthetic payloads and injected SDK clients. Global external fetch is blocked in tests; only loopback HTTP for Supertest is used. The test runner needs permission to bind loopback sockets in restricted execution environments.

The development script uses Node's built-in watch mode. The pre-existing nodemon dependency was removed after auditing identified its development-only minimatch advisory chain. The refreshed dependency installation reports zero vulnerabilities. No forced or breaking audit upgrade was applied.

## Architecture and integration

- [Architecture and implementation decisions](../docs/backend/architecture.md)
- [Versioned API contracts and frontend mapping](../docs/backend/api-contracts.md)
- [AI pipeline, provider adapters and prompt boundaries](../docs/backend/ai-pipeline.md)
- [Privacy, security and deployment limits](../docs/backend/privacy-and-security.md)

Frontend integration remains to be built: deterministic aggregate calculation, anonymous ID mapping, explicit provider-aware consent, excerpt selection/redaction, cancellation/error UX, and safe text rendering. These contracts deliberately do not import speculative frontend analytics types.
