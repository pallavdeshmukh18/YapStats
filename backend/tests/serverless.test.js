import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createServerlessHandler } from '../src/serverless.js';
import { createApp } from '../src/app.js';
import { createMockProvider } from '../src/services/providers/mock.js';
import { payload } from './helpers.js';
const logger = { log: vi.fn() };
const environment = () => ({ AI_PROVIDER: 'groq', AI_MODEL: 'openai/gpt-oss-20b', GROQ_API_KEY: 'synthetic-not-a-key' });
describe('Vercel Express lifecycle and configuration', () => {
  it('initializes once, reuses Express and preserves release capabilities without invoking a provider', async () => {
    const application = vi.fn(createApp), generate = vi.fn();
    const handler = createServerlessHandler({ environment, application, logger, provider: { generate } });
    expect(application).not.toHaveBeenCalled();
    expect((await request(handler).get('/api/health')).status).toBe(200);
    const response = await request(handler).get('/api/ai/capabilities');
    expect(application).toHaveBeenCalledTimes(1);
    expect(response.body.data.features.filter(f => f.enabled).map(f => f.id)).toEqual(['summary', 'participants', 'awards', 'roast']);
    expect(generate).not.toHaveBeenCalled();
  });
  it('uses mocked providers for enabled endpoints and rejects disabled direct requests before provider invocation', async () => {
    const mock = createMockProvider(), generate = vi.fn(mock.generate);
    const handler = createServerlessHandler({ environment, logger, provider: { generate } });
    for (const feature of ['summary', 'participants', 'awards', 'roast']) expect((await request(handler).post('/api/ai/' + feature).send(payload())).status).toBe(200);
    expect(generate).toHaveBeenCalledTimes(4);
    for (const feature of ['lore', 'wrapped']) expect((await request(handler).post('/api/ai/' + feature).send(payload())).body.error.code).toBe('AI_FEATURE_DISABLED');
    expect(generate).toHaveBeenCalledTimes(4);
  });
  it('accepts the actual same origin for Vercel preview/custom hosts but not spoofed forwarded hosts', async () => {
    const handler = createServerlessHandler({ environment, logger });
    const r = await request(handler).get('/api/health').set('Host', 'preview.example.test').set('Origin', 'https://preview.example.test');
    expect(r.status).toBe(200);
    expect(r.headers['access-control-allow-origin']).toBe('https://preview.example.test');
    expect((await request(handler).get('/api/health').set('Host', 'preview.example.test').set('X-Forwarded-Host', 'evil.test').set('Origin', 'https://evil.test')).status).toBe(403);
  });
  it('preserves raw Express JSON limits and API-only errors', async () => {
    const handler = createServerlessHandler({ environment, logger });
    expect((await request(handler).post('/api/ai/summary').set('Content-Type', 'application/json').send('{broken')).body.error.code).toBe('INVALID_JSON');
    expect((await request(handler).post('/api/ai/summary').send({ text: 'x'.repeat(70000) })).status).toBe(413);
    expect((await request(handler).get('/api/missing')).body.error.code).toBe('NOT_FOUND');
  });
  it.each([{ TRUST_PROXY_HOPS: '0' }, { AI_TIMEOUT_MS: '30000' }, { AI_MAX_RETRIES: '1' }, { AI_ENABLED_FEATURES: 'unknown' }])('fails closed on invalid deployment settings without exposing configuration: %j', override => {
    const handler = createServerlessHandler({ environment: () => ({ ...environment(), ...override }), logger });
    return request(handler).get('/api/health').expect(500).then(response => { expect(response.body.error.code).toBe('INTERNAL_ERROR'); expect(JSON.stringify(response.body)).not.toContain('synthetic-not-a-key'); });
  });
});

it('does not invoke Vercel lazy body parsing before the bounded Express parser', async () => {
  const app = createServerlessHandler({ environment, logger, provider: createMockProvider() });
  const getter = vi.fn(() => { throw Error('Vercel lazy JSON parse should not execute'); });
  const handler = (req, res) => { Object.defineProperty(req, 'body', { configurable: true, get: getter }); return app(req, res); };
  const response = await request(handler).post('/api/ai/summary').send(payload());
  expect(response.status).toBe(200); expect(getter).not.toHaveBeenCalled();
});

it('keys the local Vercel limiter by the bounded proxy hop, not an arbitrary leftmost header', async () => {
  const handler = createServerlessHandler({ environment: () => ({ ...environment(), API_RATE_LIMIT: '1' }), logger });
  expect((await request(handler).get('/api/health').set('X-Forwarded-For', '198.51.100.10')).status).toBe(200);
  expect((await request(handler).get('/api/health').set('X-Forwarded-For', '203.0.113.99, 198.51.100.10')).status).toBe(429);
  expect((await request(handler).get('/api/health').set('X-Forwarded-For', '198.51.100.11')).status).toBe(200);
});
