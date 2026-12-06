import { OUTPUT_REASONS } from './output-rejection.js';
import { ERRORS } from './api-error.js';

const EVENTS = new Set(['request_completed', 'generation_retry', 'listening', 'shutdown_started', 'shutdown_complete', 'startup_failed', 'output_rejected']);
const ROUTES = new Set(['health', 'capabilities', 'summary', 'participants', 'awards', 'roast', 'lore', 'wrapped', 'unmatched']);
const PROVIDERS = new Set(['disabled', 'mock', 'openai', 'gemini', 'groq']);
const METHODS = new Set(['GET', 'POST', 'OPTIONS', 'HEAD', 'PUT', 'PATCH', 'DELETE']);

/** Closed-field logger: never accepts an Error object, free text, body, URL or headers. */
export function createLogger(write = line => process.stdout.write(line + '\n')) {
  return Object.freeze({
    log(event, fields = {}) {
      if (!EVENTS.has(event)) return;
      const safe = { event };
      if (OUTPUT_REASONS.has(fields.reason)) safe.reason = fields.reason;
      if (typeof fields.requestId === 'string' && /^[0-9a-f-]{36}$/u.test(fields.requestId)) safe.requestId = fields.requestId;
      if (ROUTES.has(fields.route)) safe.route = fields.route;
      if (METHODS.has(fields.method)) safe.method = fields.method;
      if (PROVIDERS.has(fields.provider)) safe.provider = fields.provider;
      if (Object.hasOwn(ERRORS, fields.code) || ['INVALID_CONFIG', 'LISTEN_FAILED'].includes(fields.code)) safe.code = fields.code;
      for (const key of ['status', 'durationMs', 'attempt', 'port', 'activeRequests']) {
        if (Number.isFinite(fields[key]) && fields[key] >= 0) safe[key] = fields[key];
      }
      // Logging failures must not turn successful generations into duplicate paid retries.
      try { write(JSON.stringify(safe)); } catch { /* No fallback serialization of sensitive values. */ }
    },
  });
}
