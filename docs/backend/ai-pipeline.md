# AI generation pipeline

## Shared flow

Every generation route uses the same service. Routing selects a fixed feature; clients cannot choose arbitrary system prompts, models, provider URLs or API keys.

1. Enforce application/API rate limits and body bounds.
2. Require explicit AI consent and separate excerpt-sharing consent.
3. Validate versioned input/options using strict Zod schemas and cross-field consistency checks.
4. Project supplied aggregates into a stable evidence catalog. This is validation/formatting, not chat analytics.
5. Construct the feature's versioned system instructions and a separate untrusted JSON user-data envelope.
6. Check the conservative input budget before any provider invocation.
7. Check configured state and bounded active-generation capacity; establish one overall deadline.
8. Lazily initialize the selected provider adapter. Only one provider is used; no failover silently shares data elsewhere.
9. Request JSON with an output token bound, cancellation signal and SDK retries disabled.
10. Retry only normalized transient transport/status failures, within the configured attempt count and overall deadline.
11. Parse returned JSON; enforce byte limit, feature Zod schema, known evidence/participant references and requested item maxima.
12. Reject malformed/truncated/refused/unexpected output using a fixed safe error; never return raw failed output.
13. Return validated data plus provider/model/mock/version metadata; release timers, listeners and active-request references.

## Provider-independent interface

An adapter implements async generate(packet), returning a JSON string. The packet contains feature, validated request, evidence catalog, output schema, separated prompt, output token bound and AbortSignal. The shared service owns retries, budgets, validation and public error normalization. Injected mock/SDK clients make all branches testable without paid calls.

| Adapter | API shape | Structured output behavior |
|---|---|---|
| OpenAI | Official openai SDK, Responses API | Strict JSON schema text format; store:false; refusal/incomplete results rejected |
| Google Gemini | Official @google/genai SDK, models.generateContent | application/json plus responseJsonSchema; explicit Gemini API mode; non-STOP/blocked results rejected |
| Groq | Official groq-sdk, chat completions | JSON-object mode; schema included in instructions; local Zod validation mandatory; non-stop/refusal results rejected |
| Mock | Local deterministic templates | Same output schemas and evidence checks, metadata mock:true; no external request |

OpenAI's API distinguishes JSON mode from schema-constrained output; this adapter requests the latter and still validates locally. See the [official structured-output guide](https://developers.openai.com/api/docs/guides/structured-outputs).

Gemini documents JSON-schema output; the implementation also checks the selected installed SDK declarations for abort and retry settings. See [Gemini structured outputs](https://aistudio.google.com/docs/structured-output). Gemini SDK attempts:1 disables its default retry loop. Abort is client-side cancellation and does not guarantee cancellation of remote work or charges.

Groq's JSON-object mode does not promise adherence to an arbitrary schema. The service checks every result against the same local Zod contract rather than assuming model-specific support. See [Groq structured outputs](https://console.groq.com/docs/structured-outputs). Operators must select models that support the requested mode and output-token parameter; no particular model availability is assumed.

API keys remain inside the server config/SDK client. Prompts never contain them. OpenAI/Groq SDK logging is disabled. Gemini content is extracted from non-thought text parts directly rather than using response convenience getters that may emit warnings. No tools, retrieval, files, code execution, conversation threads or provider-side application sessions are configured.

## Prompt versions and grounding

The current templates are in src/prompts/v1.js, version 1.0.1. Each feature has an explicit instruction block, shared grounding/privacy rules and its own output schema. Prompt changes should version the templates and update tests before rollout.

Personal/group/unknown type is supplied as data, not inferred from relationship labels. Anonymous participant IDs are the only identities the model receives. The user-data envelope contains supplied facts, selected excerpts and validated options; consent objects and private source metadata are not included unnecessarily.

Shared instructions prohibit invented statistics, events, quotations, direct-reply/read-receipt claims and unsupported psychological or relationship assessments. Insufficient evidence permits empty arrays and requires limitations. Roasts have only gentle/playful options and explicit prohibitions on cruelty, threats, slurs, sensitive traits and sexual content.

Every insight item references supplied evidence IDs. The backend rejects forged IDs and participants, duplicate participant insight entries, extra output fields and arrays larger than the requested maximum. Statistics remain caller-supplied: consistency checks cannot verify their truth against a source export. Reference validation cannot prove semantic truth of free-form prose or guarantee resistance to all prompt injection. The frontend must label AI output and expose its limitations/evidence.

## Injection boundary

Approved message excerpts can contain adversarial text. They are serialized inside the user JSON data envelope; they never become system instructions, feature selection, SDK configuration or tool requests. The system explicitly treats them as data. Backend code does not execute model output or dispatch actions from it.

Tests demonstrate isolation of adversarial excerpt strings, unchanged fact values, and rejection of a malicious extra-field result. These tests establish the implemented boundary, not a proof that every possible model response is harmless. Render responses as text; do not pass them to HTML, eval, shell commands or other tools.

## Errors, retries and deadlines

- Provider authentication/permission failures become AI_NOT_CONFIGURED without exposing upstream details.
- Nontransient request/model failures become AI_REJECTED and are not retried.
- 408/409/429/500/502/503/504 and selected connection failures are transient. Default one retry; hard configuration maximum two. Backoff is exponential from the bounded configured base, inside the same total deadline.
- Invalid JSON/schema/evidence, oversized output, truncation and refusal are not repaired with another paid call.
- Overall deadline expiry returns AI_TIMEOUT and aborts the SDK signal. Client disconnects/shutdown also propagate abort signals and release local capacity.
- Cancellation bounds local latency and retained request work; it cannot guarantee that a provider stops computation, retains no data or issues no charges. Transient retries may be separately billable.

OpenAI/Groq maxRetries:0 and Gemini attempts:1 prevent multiplying service retries through SDK defaults. There is no cross-provider retry, no automatic invalid-output repair and no unbounded retry-after header delay.

## Limits and assumptions

The default input budget counts UTF-8 bytes of prompts/schema as a conservative model-independent token proxy. This is not an exact tokenizer for every provider/model, and special/context overhead differs. Output token parameters are passed to the SDK; returned content also has a hard byte limit. Models with insufficient context or incompatible JSON parameters can reject the request; their availability is not probed automatically.

All defaults and schema maxima are initial MVP operational choices, not measured performance guarantees. No silent input/excerpt truncation occurs. A busy service returns AI_BUSY rather than retaining payloads in a queue. No generation cache, conversation database, request-content log or replay store exists.

## Verification boundary

Vitest/Supertest cover the shared pipeline, every feature and fake SDK request/response shapes. Automated external fetch is disabled. A real loopback smoke run exercises the actual server in mock mode, including graceful shutdown and invalid configuration. Actual external model output quality, account quota, retention arrangements and deployment-scale behavior remain unverified; no paid calls were performed.
