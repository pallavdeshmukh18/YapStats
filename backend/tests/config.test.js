import { describe, expect, it } from 'vitest';
import { ConfigurationError, loadConfig } from '../src/config/env.js';
import { createLogger } from '../src/utils/logger.js';
import { requestSchema } from '../src/validators/ai.schemas.js';
import { payload } from './helpers.js';

describe('environment and safe logging', () => {
  it('defaults development to mock and production to disabled', () => {
    expect(loadConfig({}).ai.provider).toBe('mock');
    expect(loadConfig({ NODE_ENV: 'production' }).ai.provider).toBe('disabled');
    expect(loadConfig({ NODE_ENV: 'production' }).corsOrigins).toEqual([]);
  });
  it.each([
    { PORT: 'invalid' }, { AI_MAX_RETRIES: '3' }, { AI_PROVIDER: 'unknown' }, { TRUST_PROXY_HOPS: 'true' },
    { CORS_ORIGINS: '*' }, { CORS_ORIGINS: 'https://example.invalid/path' }, { AI_TIMEOUT_MS: '0' },
  ])('rejects invalid configuration without reflecting values', env => {
    expect(() => loadConfig(env)).toThrow(ConfigurationError);
    try { loadConfig(env); } catch (error) { expect(error.message).toBe('Invalid backend environment configuration.'); }
  });
  it('normalizes a CORS allowlist and supports the legacy FRONTEND_URL input', () => {
    expect(loadConfig({ CORS_ORIGINS: 'https://example.invalid, https://example.invalid' }).corsOrigins).toEqual(['https://example.invalid']);
    expect(loadConfig({ FRONTEND_URL: 'http://localhost:5173' }).corsOrigins).toEqual(['http://localhost:5173']);
  });
  it('logs only closed, safe fields and tolerates sink failures', () => {
    const lines = []; const logger = createLogger(line => lines.push(line));
    logger.log('request_completed', { route: 'summary', status: 400, body: 'secret body', apiKey: 'secret key', message: 'secret message', url: '/secret', code: 'unknown-private-code' });
    expect(JSON.parse(lines[0])).toEqual({ event: 'request_completed', route: 'summary', status: 400 });
    expect(() => createLogger(() => { throw new Error('sink failure'); }).log('shutdown_complete')).not.toThrow();
  });
  it('populates feature defaults when options are omitted', () => {
    const input = payload(); delete input.options;
    expect(requestSchema('awards').parse(input).options.count).toBe(3);
  });
  it('handles fractional and oversized integer aggregates as validation errors', () => {
    const input = payload(); input.conversation.statistics.participantCounts[0].messageCount = 1.5;
    expect(requestSchema('summary').safeParse(input).success).toBe(false);
    input.conversation.statistics.totalMessages = Number.MAX_SAFE_INTEGER + 1;
    expect(requestSchema('summary').safeParse(input).success).toBe(false);
  });
});
