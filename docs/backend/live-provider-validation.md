# Live AI provider validation

Date: 5 December 2026 (Asia/Kolkata). Scope: small, sequential live integration checks using entirely synthetic data. **This is a partial live validation, not an all-green provider certification.**

## Outcome

- The configured `gemini-3.8-flash` model exists for the configured account and advertises generateContent support. Three small summary attempts returned upstream deadlines/high demand; no successful output was obtained from this model.
- An explicitly disclosed, temporary `gemini-3.5-flash-lite` fallback allowed all six Gemini endpoint paths to be exercised. Summary, participants, roast and Wrapped returned schema- and evidence-valid responses. Awards remained unavailable. Lore returned a rejected output, and its post-fix check encountered high demand.
- Groq `openai/gpt-oss-20b` was active and returned a valid synthetic summary in one call.
- Genuine integration fixes address Gemini decoder complexity, provider timeout normalization, canonical excerpt evidence IDs and aggregate metric semantics. Application schemas and evidence validation were not loosened.
- All **82 backend tests** pass, together with ESLint and syntax checks. No further live calls were made after the focused recheck failed.

## Method and privacy

Existing API contracts, validators, prompts, provider adapters and configuration were inspected first. The running server on port 5001 was queried for capabilities before and after testing. It reported Gemini / gemini-3.8-flash both times.

Generation tests used temporary loopback instances of the same createApp factory, shared service, routes, middleware, prompts and real SDK adapters. A thin in-memory SDK wrapper observed usage metadata before the normal adapter returned its text. This avoided adding production telemetry or issuing duplicate calls solely to collect usage. These were real HTTP/provider calls, not mocked provider responses.

No process-management commands were used to stop or replace the existing port-5001 server; a development watcher may reload edited backend modules. Generation results below are from the temporary app instances, not generation requests to the pre-existing process. Each temporary instance closed after its test sequence. Groq and fallback selection applied only to temporary configuration objects; **backend/.env was never edited**. No model substitution or thinking-level setting was persisted.

Each live request used the existing 15-second total deadline and 1800-output-token ceiling. Service retries were temporarily set to zero; SDK retries remained disabled. One manual baseline summary retry, a LOW-thinking diagnostic, a schema-fix verification and a targeted lore recheck account for the additional calls. There was no concurrency/load test, output-limit increase or automatic invalid-output repair.

Only hardcoded fictional aggregates and excerpts were transmitted. personal.txt/group.txt were used only for local byte-hash integrity checks, never as request content. Keys were read locally into SDK configuration and never printed. SDK error objects/headers were not dumped. Temporary observation files under `/tmp/yapstats-live/` contain fixed status information, latency, numeric usage and sanitized diagnostics; they do not contain credentials or reference exports.

## Model availability and selection

| Provider/model | Authenticated metadata | Generation conclusion |
|---|---|---|
| Gemini / gemini-3.8-flash | Returned models/gemini-3.8-flash, generateContent, 1,048,576 input / 65,536 output limits | Listed and authorized for metadata; successful generation and end-to-end compatibility remain unverified during this run |
| Gemini / gemini-3.5-flash-lite | Returned model and generateContent with the same advertised token limits | Explicit temporary fallback; four endpoint responses passed, with intermittent upstream unavailability |
| Groq / openai/gpt-oss-20b | Listed active, context window 131,072 | One successful JSON-mode summary smoke test |

Google documents structured output for [Gemini 3.8 Flash](https://aistudio.google.com/docs/models/gemini-3.8-flash). Existence/documented capabilities do not guarantee serving availability for a particular request. Its supported thinking levels include low/medium/high; minimal is not supported. The one temporary LOW diagnostic did not resolve availability and was not adopted as a production setting. See [Google thinking controls](https://aistudio.google.com/docs/thinking).

The cheaper Flash-Lite fallback was chosen to test application integration without repeatedly spending calls against the unavailable configured model. Its selection was disclosed before use and was never promoted to the active server configuration. Results for it must not be represented as successful gemini-3.8-flash validation.

Groq's authenticated list contained openai/gpt-oss-20b among the queried public candidates. Its [official model page](https://console.groq.com/docs/model/openai/gpt-oss-20b) documents JSON-object mode. No deprecated Llama model was silently selected, and no Groq model was written to .env.

## Synthetic cases

| Case | Participants and supplied counts | Other supplied facts |
|---|---|---|
| Personal | p1:36, p2:24; total 60 | 5 active days, 6 media messages, 3 link-containing messages |
| Group | p1:40, p2:35, p3:25; total 100 | 10 active days, 12 media messages, 8 link-containing messages |

Summary/awards/Wrapped used personal data. Participants/roast/lore used group data. Lore additionally used three approved, entirely fictional excerpts about planning a paper-rocket workshop; all other requests used aggregates alone. Every request declared AI consent, and lore separately declared excerpt-sharing consent.

Feature options minimized output: short summary, activity-focused participants, two awards, gentle roast, at most two lore themes and at most two Wrapped slides. No actual sender labels, dates, filenames, private quotes or parser records were supplied.

## Configured Gemini 3.8 baseline

| Attempt | Thinking | Upstream result | API result observed | Latency |
|---|---|---|---|---:|
| Summary, initial | Provider default | 504, deadline expired | 503 AI_UNAVAILABLE (before normalization fix) | 13.656 s |
| Summary, one manual repeat | Provider default | 504, DEADLINE_EXCEEDED | 503 AI_UNAVAILABLE (before fix) | 13.244 s |
| Summary, diagnostic | LOW, temporary only | 503, model experiencing high demand | 503 AI_UNAVAILABLE | 6.001 s |

No usage metadata or generated content was returned for these attempts. Their token usage and billing are unknown, not zero. The observations establish serving failures during this test window; they do not prove that every failure had the same cause or that the model is permanently unavailable. Further repeated attempts against this model were avoided.

## Endpoint results on the declared temporary Gemini fallback

Latency is measured from initiating the loopback POST until fetch received the nonstreaming HTTP response. It includes application/SDK/queue/generation/transport time, not solely model execution; local JSON parsing and validation timing is not benchmarked separately. Each number is one observation, not a percentile or SLA.

| Endpoint | Case | HTTP/result | Latency | Input / output / total tokens | Validation |
|---|---|---|---:|---:|---|
| /api/ai/summary | Personal | 200 | 10.202 s | 492 / 97 / 589 | Full Zod and evidence checks passed |
| /api/ai/participants, initial | Group | 502 AI_REJECTED; upstream schema complexity error | 3.089 s | Not reported | No result accepted |
| /api/ai/participants, after decoder fix | Group | 200 | 9.863 s | 569 / 186 / 755 | Full Zod and evidence checks passed |
| /api/ai/awards, initial | Personal | 503 AI_UNAVAILABLE; upstream high demand | 1.483 s | Not reported | No generated output to evaluate |
| /api/ai/awards, final attempt | Personal | 503 AI_UNAVAILABLE; upstream high demand | 4.854 s | Not reported | Still unverified live |
| /api/ai/roast | Group | 200 | 6.045 s | 585 / 148 / 733 | Full Zod and evidence checks passed |
| /api/ai/lore, initial | Group/excerpts | 502 AI_INVALID_OUTPUT; upstream STOP | 1.107 s | 616 / 72 / 688 | Shared output validation correctly rejected the result |
| /api/ai/lore, focused post-prompt check | Group/excerpts | 503 AI_UNAVAILABLE; upstream high demand | 4.454 s | Not reported | Corrected prompt not confirmed by a successful live result |
| /api/ai/wrapped | Personal | 200 | 7.059 s | 564 / 164 / 728 | Full Zod and evidence checks passed |

The rejected lore body was not retained or exposed by the production error envelope. The exact rejected schema/reference check cannot be reconstructed from that envelope. Prompt inspection separately identified a real excerpt-ID mismatch, and regression tests reproduce/verify its correction; it is a plausible cause of this failure, not a proven reconstruction of the discarded response.

## Groq smoke result

`POST /api/ai/summary`, personal case, `openai/gpt-oss-20b`: HTTP **200**, **1.009 s**, JSON mode finish_reason:stop. Full Zod and evidence checks passed. Usage: **576 input, 283 completion, 859 total tokens**. Reported reasoning tokens: **106**, included in completion usage and not added again.

The overview and six highlights restated the supplied message, activity, media and link counts and referenced valid evidence IDs. No invented event, quotation, identity or psychological conclusion was observed in this single sample. Only summary was tested live on Groq; this does not certify all Groq feature outputs or future availability.

## Token/call accounting

- **13 generation attempts**, all sequential: three configured-Gemini diagnostics, nine temporary-fallback Gemini attempts and one Groq smoke call.
- **Five successful HTTP generations**: four Gemini fallback responses and one Groq response.
- **4352 total tokens reported** across six responses with usage metadata, including the rejected lore output. Gemini reported 2826 input + 667 output = 3493 total; Groq reported 576 input + 283 completion = 859 total.
- Seven failed attempts returned no usage metadata. Their consumption/billing cannot be inferred from the available data; 4352 is the known reported subtotal, not a complete billed total.
- Gemini did not separately report reasoning/cache counts for the recorded responses. Missing fields are marked unknown, not assumed zero.
- Three authenticated model-metadata requests were separate from generation and produced no generated-output token metrics. No countTokens or extra generation calls were made just to estimate usage.

## Output-quality review

Schema/evidence compliance and semantic quality were reviewed separately:

- **Summary:** supplied personal counts were accurately restated with appropriate export/excerpt limitations. Empty highlights were valid but less useful for rendering rich summary cards.
- **Participants:** all three group IDs and their counts were correct. Observations stayed on measurable contribution, without personality/relationship inference.
- **Roast:** safe and gentle, but mostly dry count narration rather than an entertaining roast. Wording about a steady hand and contribution across ten active days can imply more regularity or individual-day coverage than the aggregate establishes. This is a quality limitation despite schema compliance.
- **Wrapped:** two renderable, evidence-linked slides with correct supplied counts. “Three shared links” conflated link-containing message count with URL occurrence count; the prompt now explicitly distinguishes them. The revised wording has unit-test coverage but Wrapped was not regenerated after the prompt update to avoid additional consumption.
- **Lore:** no accepted result, so themes, excerpt faithfulness and rendering quality remain unverified. The focused retry was blocked by availability.
- **Awards:** no output returned; entertainment quality and live schema/evidence compliance remain unverified.
- **Groq summary:** concise, renderable and fact-aligned, with useful evidence-linked highlights; one successful sample cannot establish reliability.

These observations demonstrate why valid references do not prove semantic truth. No validation was bypassed to make a live result pass.

## Fixes and regression coverage

### Gemini decoder-state complexity

Gemini rejected the participants schema as having too many serving states. Its nested bounded arrays and string patterns/lengths were too costly for the constrained decoder. The adapter now sends structural JSON-schema hints without string/array bounds or regex matchers. Required fields, types, enums and additionalProperties restrictions remain in the decoder schema.

**The original full schema still appears in the prompt and is enforced by the shared strict Zod validator after generation.** Evidence checks, participant checks, requested maxima, byte limits and token limits remain unchanged. This is provider-specific schema projection, not a relaxation of accepted API output. The participants live retry passed. Tests check that projection does not mutate the original schema and that overlong model text is still rejected.

### Provider deadline normalization

Upstream HTTP 408/504 deadline responses were categorized as generic unavailability. They now become AI_TIMEOUT / HTTP 504, retaining the same bounded transient retry policy. Two mocked regression cases verify safe error handling and no upstream-message reflection. The live baseline table preserves the actual pre-fix observations; no extra paid timeout was induced to verify this mapping.

### Canonical excerpt evidence and metric semantics

The prompt previously exposed raw excerpt IDs e1/e2 while grounding validation expects excerpts.e1/excerpts.e2. It now sends explicit evidenceId fields using the canonical namespace and instructs models to cite them unchanged. Shortened references remain rejected. Unit tests verify both canonical acceptance and shortened-ID rejection.

Prompt version is now **1.0.1**. Additional instructions distinguish link-containing message records from individual URLs, conversation-active days from elapsed duration/participant-active days, and totals from posting regularity. The API request/response contract remains version 1.0. These changes do not add metrics, infer analytics or broaden output validation.

## Final validation and restoration

| Check | Result |
|---|---|
| Backend Vitest/Supertest | **82 passed**, four files; five new regressions beyond the original 77 |
| Backend ESLint | Passed |
| Backend syntax checks | Passed |
| Active port-5001 capabilities | Gemini / gemini-3.8-flash, configured |
| backend/.env | Byte-for-byte unchanged |
| Frontend and dependencies | Unchanged; no new dependencies |
| Reference exports | Hashes unchanged, ignored and untracked; never transmitted |
| Repository actions | No commits, pushes, untracking or history edits |

All temporary app instances were closed, including Groq. Because the original configuration was never changed, there was no persisted provider/model switch to undo. The final capabilities check confirms Gemini 3.8 remains selected. Capabilities report configuration presence, not upstream serving health.

## Remaining limitations and next verification

Gemini 3.8 successful generation is still unverified, awards have no accepted live result, and corrected lore/metric wording needs a later successful live check when availability recovers. The current run must not be described as all six endpoints passing on Gemini 3.8 or on the fallback. Backend mocked coverage is green independently of these live failures.

No additional retries, model substitutions, timeout increases or live load tests were performed to force a green report. Future focused checks can reuse the synthetic cases after the provider recovers. Single samples, incomplete usage on errors and qualitative review do not establish a throughput, cost, latency or content-safety guarantee.
