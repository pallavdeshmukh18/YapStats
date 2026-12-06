# API contracts — version 1.0

Phase 6 implements the frontend integration and strengthens aggregate-only output acceptance. See [Phase 6 architecture](../phase-6/6.1-integration-architecture.md) and [live quality results](../phase-6/6.3-live-provider-validation.md). Earlier examples below remain contract examples; current prompt version is 1.1.2. Upstream 429 now returns RATE_LIMITED with a bounded Retry-After when available and is not automatically retried.

Base path `/api`. POST requests require `Content-Type: application/json`. Compressed bodies, file uploads, raw exports and unknown contract fields are rejected. All examples are synthetic.

## Endpoints

| Method/path | Result data |
|---|---|
| GET /api/health | service, status:healthy, version; 503 SERVICE_DRAINING during shutdown |
| GET /api/ai/capabilities | selected provider/model, configured state, feature enablement, key-presence flags, limits and privacy notice |
| POST /api/ai/summary | overview, highlights[{text,evidence}], limitations[] |
| POST /api/ai/participants | participants[{participantId,observations[{text,evidence}]}], limitations[] |
| POST /api/ai/awards | awards[{participantId,title,description,evidence}], limitations[] |
| POST /api/ai/roast | intro, lines[{participantId or null,text,evidence}], limitations[] |
| POST /api/ai/lore | themes[{title,description,evidence}], limitations[] |
| POST /api/ai/wrapped | headline, slides[{title,body,participantId or null,evidence}], limitations[] |

Empty item arrays are permitted when evidence is insufficient; a nonempty limitations array is required. Returned references must belong to the request. Output strings are plain untrusted text, not HTML or executable instructions.

## Synthetic request

Use this base payload for any feature; options vary by endpoint.

```json
{
  "version": "1.0",
  "consent": { "aiProcessing": true, "shareExcerpts": false },
  "conversation": {
    "type": "personal",
    "participants": [{ "id": "p1" }, { "id": "p2" }],
    "statistics": {
      "totalMessages": 12,
      "participantCounts": [
        { "participantId": "p1", "messageCount": 7 },
        { "participantId": "p2", "messageCount": 5 }
      ],
      "activeDays": 3,
      "mediaMessages": 2,
      "linkMessages": 1
    }
  },
  "options": {}
}
```

No name/displayName/phone, arbitrary metrics, local file metadata, model selection, API key, rawChat or parser objects are allowed. Anonymous IDs follow p1…p999; real identity mapping stays in the browser. There must be 1–100 unique participants and exactly one count for each. Personal type permits at most two IDs. Group/unknown types do not prove historical membership or real account identity.

Counts must be nonnegative safe integers. Participant counts sum exactly to totalMessages; supplied activeDays/mediaMessages/linkMessages cannot exceed that total. This checks consistency, not truth against an original export. Use the Phase 1.2 authored-envelope denominator, excluding system/unknown records. Link messages means records containing links, not the number of URLs; media messages means identifiable media records, not payload files.

Optional activeDays uses participant-authored records with valid export-local dates. Because timestamp eligibility differs from message-count eligibility, activeDays is a supplied metric, not reconstructed by this server. Local timezone assumptions and incomplete export coverage should be explained by the frontend before requesting insights.

## Excerpts and consent

Omit excerpts by default. To share user-selected excerpts, set consent.shareExcerpts:true and add:

```json
{
  "excerpts": [
    { "id": "e1", "participantId": "p1", "text": "A fictional paper rocket workshop is planned." }
  ]
}
```

This object is a fragment to place inside conversation, not a standalone request. Excerpt IDs are unique e1…e999 and participants must exist in the roster. At most 20 excerpts of 1000 characters each are accepted. Excerpts are treated as untrusted data, never instructions. No excerpt text is included in application logs. IDs alone do not anonymize information inside prose; selection/redaction and informed consent are frontend responsibilities.

AI processing consent must be literal boolean true on every generation request. Missing, false or string consent returns CONSENT_REQUIRED. Any excerpts without separate literal true sharing consent return EXCERPT_CONSENT_REQUIRED. These are declarations, not cryptographic proof of authorization. Capabilities disclose whether the selected provider processes data externally.

## Feature options

Options may be omitted; defaults are populated before generation. Objects are strict and reject fields intended for a different feature.

| Feature | Options |
|---|---|
| summary | length: short or standard; default standard |
| participants | focus: activity, sharing or balanced; default balanced |
| awards | count: integer 1–10; default 3 |
| roast | intensity: gentle or playful; default gentle |
| lore | maxThemes: integer 1–8; default 3 |
| wrapped | maxSlides: integer 1–10, default 6; style: warm or playful, default warm |

Requested array sizes are maxima, not instructions to fabricate enough content. Output schema limits apply in addition to requested maxima. Observations/descriptions are at most 800 characters, titles typically 100, limitations at most eight entries of 300 characters, and evidence arrays at most eight references. Wrapped headlines allow 120 characters. These are initial API presentation limits. String bounds use JavaScript/Zod UTF-16 length; an emoji sequence can consume multiple units.

## Evidence references

The server projects supplied statistics into these identifiers:

- stats.totalMessages
- stats.participantCounts.p1 (and each supplied anonymous ID)
- stats.activeDays, stats.mediaMessages, stats.linkMessages when supplied
- excerpts.e1 (and each approved excerpt ID)

Every generated item requires at least one reference. Invented references/participants and excess requested item counts are rejected as AI_INVALID_OUTPUT. Reference existence does not prove that free-text interpretation is semantically correct; the frontend must label insights as AI-generated and present their evidence/limitations.

## Synthetic summary response

```json
{
  "success": true,
  "requestId": "00000000-0000-4000-8000-000000000001",
  "data": {
    "overview": "A supplied conversation snapshot is ready for aggregate-based insights.",
    "highlights": [{
      "text": "The supplied aggregate snapshot provides recorded message activity.",
      "evidence": ["stats.totalMessages"]
    }],
    "limitations": ["Mock development output; no external AI was called. Only supplied aggregate facts are represented."]
  },
  "meta": {
    "version": "1.0", "feature": "summary", "provider": "mock",
    "model": "mock-v1", "mock": true, "promptVersion": "1.0.1"
  }
}
```

Other mock feature data shapes:

```json
{
  "participants": { "participants": [{ "participantId": "p1", "observations": [{ "text": "A supplied message count is available.", "evidence": ["stats.participantCounts.p1"] }] }], "limitations": ["Only supplied data is available."] },
  "awards": { "awards": [{ "participantId": "p1", "title": "Chat Contributor", "description": "An example evidence-linked award.", "evidence": ["stats.participantCounts.p1"] }], "limitations": ["Entertainment, not a personal assessment."] },
  "roast": { "intro": "A tiny friendly roast.", "lines": [{ "participantId": "p1", "text": "Your keyboard is auditioning for a tiny desk trophy.", "evidence": ["stats.participantCounts.p1"] }], "limitations": ["A playful interpretation of supplied activity."] },
  "lore": { "themes": [{ "title": "Recorded activity", "description": "Themes need approved supporting evidence.", "evidence": ["stats.totalMessages"] }], "limitations": ["Aggregates alone cannot establish message themes."] },
  "wrapped": { "headline": "Your supplied chat snapshot", "slides": [{ "title": "Recorded activity", "body": "This snapshot supplies message totals.", "participantId": null, "evidence": ["stats.totalMessages"] }], "limitations": ["Only supplied export-window data is represented."] }
}
```

The object above groups standalone examples of data for documentation; the API returns only the selected feature's data, not this grouping.

## Errors and limits

```json
{
  "success": false,
  "requestId": "00000000-0000-4000-8000-000000000001",
  "error": { "code": "CONSENT_REQUIRED", "message": "Explicit consent to AI processing is required." }
}
```

| HTTP | Codes |
|---|---|
| 400 | INVALID_REQUEST, INVALID_JSON |
| 403 | CONSENT_REQUIRED, EXCERPT_CONSENT_REQUIRED, ORIGIN_NOT_ALLOWED |
| 404 | NOT_FOUND |
| 413 | PAYLOAD_TOO_LARGE; body or conservative input budget exceeded |
| 415 | UNSUPPORTED_CONTENT_TYPE; includes compressed/unsupported encoding |
| 429 | RATE_LIMITED; inspect Retry-After |
| 502 | AI_REJECTED, AI_INVALID_OUTPUT |
| 503 | AI_NOT_CONFIGURED, AI_BUSY, AI_UNAVAILABLE, REQUEST_CANCELLED, SERVICE_DRAINING |
| 504 | AI_TIMEOUT |
| 500 | INTERNAL_ERROR |

All responses include a server-generated X-Request-Id and Cache-Control:no-store. SDK errors, rejected model output, validation issue paths/values, excerpts and stack traces are not returned. Configured state is not a live upstream availability guarantee. Rate limiting is IP-based and process-local; CORS is not authentication.

## Frontend integration still required

1. Build deterministic analytics under agreed count/timestamp policies, then map eligible aggregates to this payload.
2. Map browser-only participant IDs to anonymous p IDs; preserve the reverse mapping locally for presentation.
3. Read capabilities, disclose the selected external provider and its data processing, and obtain explicit consent per generation request.
4. Offer separate excerpt selection/redaction/consent; prefer aggregates and omit full messages by default.
5. Handle request cancellation, Retry-After, unconfigured providers, timeouts and invalid output without automatic unbounded retries.
6. Render returned strings as escaped plain text. Use locally calculated values for numerical charts/awards; do not treat AI prose as authoritative analytics.

No frontend implementation is included in this backend task.
