import { FEATURES } from '../validators/ai.schemas.js';
import { z } from 'zod';

const integer = (fallback, min, max) => z.coerce.number().int().min(min).max(max).default(fallback);
const secret = z.string().trim().optional();
const schema = z.object({
  VERCEL: z.enum(['0', '1']).optional(),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: integer(5001, 1, 65535),
  TRUST_PROXY_HOPS: integer(0, 0, 5),
  CORS_ORIGINS: z.string().optional(),
  FRONTEND_URL: z.string().optional(),
  BODY_LIMIT_BYTES: integer(65536, 1024, 1048576),
  API_RATE_LIMIT: integer(120, 1, 100000),
  AI_RATE_LIMIT: integer(10, 1, 10000),
  RATE_WINDOW_MS: integer(900000, 100, 86400000),
  AI_PROVIDER: z.enum(['disabled', 'mock', 'openai', 'gemini', 'groq']).optional(),
  AI_ENABLED_FEATURES: z.string().optional(),
  AI_MODEL: z.string().trim().max(200).default(''),
  OPENAI_API_KEY: secret,
  GEMINI_API_KEY: secret,
  GROQ_API_KEY: secret,
  AI_TIMEOUT_MS: integer(15000, 100, 120000),
  AI_MAX_RETRIES: integer(1, 0, 2),
  AI_RETRY_BASE_MS: integer(100, 0, 2000),
  AI_MAX_INPUT_TOKENS: integer(16000, 1024, 100000),
  AI_MAX_OUTPUT_TOKENS: integer(1800, 128, 8192),
  AI_MAX_OUTPUT_BYTES: integer(32768, 1024, 262144),
  AI_MAX_CONCURRENT_REQUESTS: integer(4, 1, 32),
  SHUTDOWN_GRACE_MS: integer(10000, 100, 120000),
});

export class ConfigurationError extends Error {
  constructor(fields) {
    super('Invalid backend environment configuration.');
    this.name = 'ConfigurationError';
    this.fields = fields;
  }
}

export function loadConfig(env = process.env) {
  const parsed = schema.safeParse(env);
  if (!parsed.success) throw new ConfigurationError([...new Set(parsed.error.issues.map(issue => String(issue.path[0])))]);
  const value = parsed.data;
  const origins = (value.CORS_ORIGINS ?? value.FRONTEND_URL ?? (value.NODE_ENV === 'production' ? '' : 'http://localhost:5173'))
    .split(',').map(origin => origin.trim()).filter(Boolean);
  for (const origin of origins) {
    let url;
    try { url = new URL(origin); } catch { throw new ConfigurationError(['CORS_ORIGINS']); }
    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin || url.username || url.password) throw new ConfigurationError(['CORS_ORIGINS']);
  }
  if (!/^(?:localhost|[a-zA-Z0-9:.-]+)$/u.test(value.HOST)) throw new ConfigurationError(['HOST']);
  const provider = value.AI_PROVIDER ?? (value.NODE_ENV === 'production' ? 'disabled' : 'mock');
  const enabledFeatures = value.AI_ENABLED_FEATURES === undefined ? (provider === 'mock' ? [...FEATURES] : []) : value.AI_ENABLED_FEATURES === 'all' ? [...FEATURES] : value.AI_ENABLED_FEATURES.split(',').map(v => v.trim()).filter(Boolean);
  if (new Set(enabledFeatures).size !== enabledFeatures.length || enabledFeatures.some(id => !FEATURES.includes(id))) throw new ConfigurationError(['AI_ENABLED_FEATURES']);
  return Object.freeze({
    platform: value.VERCEL === '1' ? 'vercel' : 'local', environment: value.NODE_ENV, host: value.HOST, port: value.PORT, trustProxyHops: value.TRUST_PROXY_HOPS,
    corsOrigins: Object.freeze([...new Set(origins)]), bodyLimitBytes: value.BODY_LIMIT_BYTES,
    apiRateLimit: value.API_RATE_LIMIT, aiRateLimit: value.AI_RATE_LIMIT, rateWindowMs: value.RATE_WINDOW_MS,
    shutdownGraceMs: value.SHUTDOWN_GRACE_MS,
    ai: Object.freeze({
      enabledFeatures: Object.freeze(enabledFeatures), provider, model: provider === 'mock' ? 'mock-v1' : value.AI_MODEL,
      keys: Object.freeze({ openai: value.OPENAI_API_KEY ?? '', gemini: value.GEMINI_API_KEY ?? '', groq: value.GROQ_API_KEY ?? '' }),
      timeoutMs: value.AI_TIMEOUT_MS, maxRetries: value.AI_MAX_RETRIES, retryBaseMs: value.AI_RETRY_BASE_MS,
      maxInputTokens: value.AI_MAX_INPUT_TOKENS, maxOutputTokens: value.AI_MAX_OUTPUT_TOKENS,
      maxOutputBytes: value.AI_MAX_OUTPUT_BYTES, maxConcurrentRequests: value.AI_MAX_CONCURRENT_REQUESTS,
    }),
  });
}
