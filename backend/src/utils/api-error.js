export const ERRORS = Object.freeze({
  INVALID_REQUEST: [400, 'The request does not match the API contract.'],
  INVALID_JSON: [400, 'The request body must contain valid JSON.'],
  CONSENT_REQUIRED: [403, 'Explicit consent to AI processing is required.'],
  EXCERPT_CONSENT_REQUIRED: [403, 'Explicit consent to share excerpts is required.'],
  ORIGIN_NOT_ALLOWED: [403, 'This browser origin is not allowed.'],
  NOT_FOUND: [404, 'The requested endpoint does not exist.'],
  PAYLOAD_TOO_LARGE: [413, 'The request exceeds the configured payload or input budget.'],
  UNSUPPORTED_CONTENT_TYPE: [415, 'Use application/json for AI requests.'],
  RATE_LIMITED: [429, 'Too many requests. Try again later.'],
  AI_FEATURE_DISABLED: [503, 'This AI feature is disabled by the release configuration.'],
  AI_NOT_CONFIGURED: [503, 'AI generation is not configured.'],
  AI_BUSY: [503, 'AI generation is at capacity. Try again later.'],
  AI_UNAVAILABLE: [503, 'The AI provider is temporarily unavailable.'],
  AI_REJECTED: [502, 'The AI provider could not process this generation request.'],
  AI_INVALID_OUTPUT: [502, 'The AI provider returned an invalid structured result.'],
  AI_TIMEOUT: [504, 'AI generation exceeded its time limit.'],
  REQUEST_CANCELLED: [503, 'The generation request was cancelled.'],
  SERVICE_DRAINING: [503, 'The service is shutting down.'],
  INTERNAL_ERROR: [500, 'An unexpected server error occurred.'],
});

export class ApiError extends Error {
  constructor(code) {
    const normalized = Object.hasOwn(ERRORS, code) ? code : 'INTERNAL_ERROR';
    const definition = ERRORS[normalized];
    super(definition[1]);
    this.name = 'ApiError';
    this.code = normalized;
    this.status = definition[0];
  }
}

export function sendError(res, requestId, error) {
  if (Number.isSafeInteger(error.retryAfter) && error.retryAfter >= 1 && error.retryAfter <= 86400) res.setHeader('Retry-After', String(error.retryAfter));
  return res.status(error.status).json({
    success: false, error: { code: error.code, message: error.message }, requestId,
  });
}
