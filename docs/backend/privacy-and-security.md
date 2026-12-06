# Privacy and security

## Data boundary and consent

WhatsApp export parsing and deterministic analytics stay client-side. This API rejects rawChat, Message arrays, unknown fields and file-upload bodies. The default payload contains anonymous participant IDs and supplied statistics. Original names, phone numbers, local filenames and source exports have no field in the request contract.

Every generation request must explicitly declare AI processing consent. Approved excerpts require separate sharing consent and are omitted by default. Consent checks exist at the HTTP boundary and shared service boundary. Declarations do not prove that a caller is entitled to share information; the future frontend must explain the selected provider, offer selection/redaction and obtain informed consent.

Aggregate statistics and excerpts can still be sensitive. Anonymous IDs do not anonymize details inside text or make small-group statistics nonidentifying. No automated PII redaction or guaranteed anonymization is claimed.

## Retention and transmission

The backend does not persist conversations, requests, prompts or outputs. There is no database, file upload, generation cache or transcript store. Data is processed transiently in request and SDK memory. The service releases its local references/timers/listeners after completion/cancellation. Runtime memory, operating-system crash dumps and external infrastructure are outside an application-level no-persistence guarantee.

Mock mode makes no external calls. External mode sends the minimized validated prompt to only the selected provider over its SDK's HTTPS transport. Providers can process/retain data under their own policies and account settings. OpenAI store:false is set, but it is not a claim of zero provider retention. No real model calls or private export submissions were performed in this task.

Do not configure proxies/APM/request recorders to capture bodies or responses. Deployment TLS, access logs, host-level auditing, backups and provider retention controls require operator review outside this MVP. No private keys should be shipped to the frontend or added to version control.

## Implemented controls

| Control | Behavior |
|---|---|
| Helmet | Security headers; Express fingerprint disabled |
| CORS | Exact configurable origins; no wildcard or credentials; paths/trailing slashes rejected in configuration |
| Proxy trust | Explicit bounded hop count, default zero; never trusts arbitrary forwarding headers by default |
| Request identifiers | Fresh server-generated UUID per request, returned in header/envelope; untrusted incoming IDs ignored |
| Body limits | Configured JSON byte limit, strict JSON parsing, compressed bodies rejected; no uploads |
| API/AI rate limits | Per-IP process-local stores; shared AI POST budget across features, Retry-After on rejection |
| Runtime input validation | Strict versioned Zod objects; anonymous ID grammar; numeric consistency and collection limits |
| Consent | Required before provider calls; excerpts separately gated |
| AI budgets | Input proxy, output tokens/bytes, capacity gate, total timeout, bounded retries |
| Provider errors | Fixed safe codes/messages; SDK bodies, exception strings and stack traces not returned |
| Output validation | JSON/schema/reference checks; unexpected fields rejected; accidental configured-secret matches rejected |
| Response storage | Cache-Control:no-store; no server content persistence |
| Logging | Closed-field JSON events; safe codes, request IDs, fixed route labels, status and duration only |
| Shutdown | Drain, deadline, abort and connection close; no unbounded retained requests |

CORS is a browser policy, not authentication. Requests without an Origin header can reach this API. No authentication was added because the task explicitly excludes it. IP limits and local capacity do not prevent distributed abuse or protect provider spending completely. Configure network exposure and provider account spending controls appropriately before exposing an unauthenticated paid endpoint.

## Safe logging

Logs never contain request bodies, excerpts, generated output, authorization headers, API keys, query strings, caller-supplied URLs or raw provider errors. Route labels come from a closed internal vocabulary, so a private string inside an unknown URL is not echoed. Log events and fields are allowlisted; arbitrary properties and error objects are discarded. SDK logging is disabled where supported; Gemini response getters that warn are avoided. Test cases use sensitive synthetic sentinels to detect error/log reflection.

The service logs operational metadata, not an audit trail of chat content. Request IDs and activity timing can themselves be sensitive operational metadata; retention/access policies for stdout logs remain deployment responsibilities. Rate-limit IP keys live in process memory and are not written to application logs.

## Prompt injection and generated content

Excerpts are explicitly untrusted JSON data, isolated from system instructions and SDK configuration. There are no model tools, shell execution, retrieval/file operations or automatic actions. Output must conform to a feature schema and cite supplied references. These controls reduce risk but do not prove semantic correctness or prevent every harmful free-text model response.

The frontend must render strings as escaped text and label them as AI-generated. It must not execute returned text or use AI prose as a replacement for deterministic statistics. Roasts are limited to gentle/playful instructions; no semantic moderation service or guaranteed toxicity detector is implemented.

## Operational limits and unresolved issues

- In-memory rate/concurrency limits apply per process; restarts reset counters and multiple instances do not coordinate them. No distributed store or infrastructure was added.
- Configure TRUST_PROXY_HOPS only for a known proxy topology. Incorrect trust can defeat IP limiting. Rate-limit library console validation is disabled to keep logs controlled; configuration validation and deployment topology remain explicit responsibilities.
- Timeout/cancellation is best effort at the transport boundary. A remote provider can continue processing or bill a cancelled/retried request.
- Input token budgeting is a conservative byte proxy, not an exact provider tokenizer. Model compatibility/quota and semantic quality require later synthetic, consented live verification.
- Request and output size bounds do not establish a throughput/latency SLA. There is no queue, worker pool, user authentication, durable idempotency or result caching.
- Schema/consent declarations cannot verify source truth, real identity, ownership or actual user approval. Client-side mapping, consent UX and excerpt redaction are still required.

## Repository verification

The private personal.txt/group.txt exports and existing backend .env remain unchanged. Root export ignore rules and backend environment ignore rules remain effective; neither export is tracked by Git. New tests and examples are entirely synthetic. No conversations were copied into fixtures or logs, and no commits, pushes, untracking or history changes were performed.

Baseline hashes were compared against all pre-existing files. Frontend/phase documents and parser code were left unchanged. Backend changes are limited to this implementation, tooling and requested documentation. Development dependency auditing initially identified a nodemon/minimatch chain; Node's built-in watch mode replaced nodemon and the refreshed installation reports zero vulnerabilities. This is a point-in-time check, not a guarantee against future advisories.
