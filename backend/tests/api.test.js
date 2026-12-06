import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { FEATURES, OUTPUT_SCHEMAS } from '../src/validators/ai.schemas.js';
import { setup, payload } from './helpers.js';

describe('health and capabilities', () => {
  it('reports service health and server-generated request IDs', async () => {
    const { app } = setup();
    const response = await request(app).get('/api/health').set('X-Request-Id', 'unsafe user-controlled value');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ success: true, data: { service: 'YapStats API', status: 'healthy' } });
    expect(response.headers['x-request-id']).toBe(response.body.requestId);
    expect(response.body.requestId).toMatch(/^[0-9a-f-]{36}$/u);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });
  it('marks mock features and exposes configuration without secrets', async () => {
    const { app } = setup({ env: { OPENAI_API_KEY: 'fictional-private-api-key' } });
    const response = await request(app).get('/api/ai/capabilities');
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ provider: 'mock', status: 'configured', externalProcessing: false });
    expect(response.body.data.features.map(item => item.id)).toEqual(FEATURES);
    expect(JSON.stringify(response.body)).not.toContain('fictional-private-api-key');
  });
  it('reports disabled and unconfigured providers without paid availability probes', async () => {
    const disabled = await request(setup({ env: { AI_PROVIDER: 'disabled' } }).app).get('/api/ai/capabilities');
    expect(disabled.body.data.status).toBe('disabled');
    const { app } = setup({ env: { AI_PROVIDER: 'openai', AI_MODEL: 'operator-selected-model' } });
    expect((await request(app).get('/api/ai/capabilities')).body.data.status).toBe('unconfigured');
    expect((await request(app).post('/api/ai/summary').send(payload())).body.error.code).toBe('AI_NOT_CONFIGURED');
  });
  it('exposes a draining health error and refuses new generation', async () => {
    const { app } = setup();
    app.locals.lifecycle.state.draining = true;
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(503); expect(health.body.error.code).toBe('SERVICE_DRAINING');
    expect((await request(app).post('/api/ai/summary').send(payload())).body.error.code).toBe('SERVICE_DRAINING');
  });
});

describe('all generation endpoints', () => {
  it.each(FEATURES)('%s uses validated structured mock generation', async feature => {
    const { app } = setup();
    const response = await request(app).post(`/api/ai/${feature}`).send(payload());
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ success: true, meta: { version: '1.0', feature, provider: 'mock', mock: true, promptVersion: '2.1.6' } });
    expect(OUTPUT_SCHEMAS[feature].safeParse(response.body.data).success).toBe(true);
  });
  it('supports group requests with approved excerpts', async () => {
    const input = payload(); input.conversation.type = 'group';
    input.conversation.excerpts = [{ id: 'e1', participantId: 'p1', text: 'A fictional paper rocket workshop.' }];
    input.consent.shareExcerpts = true;
    const response = await request(setup().app).post('/api/ai/lore').send(input);
    expect(response.status).toBe(200);
  });
});

describe('request validation and privacy gates', () => {
  it.each([undefined, false, 'true'])('rejects missing/nonboolean AI consent %s before provider calls', async value => {
    const provider = { generate: vi.fn() };
    const input = payload(); input.consent.aiProcessing = value;
    const response = await request(setup({ provider }).app).post('/api/ai/summary').send(input);
    expect(response.status).toBe(403); expect(response.body.error.code).toBe('CONSENT_REQUIRED'); expect(provider.generate).not.toHaveBeenCalled();
  });
  it('rejects excerpts without separate sharing consent', async () => {
    const input = payload(); input.conversation.excerpts = [{ id: 'e1', participantId: 'p1', text: 'Fictional private excerpt' }];
    const response = await request(setup().app).post('/api/ai/summary').send(input);
    expect(response.status).toBe(403); expect(response.body.error.code).toBe('EXCERPT_CONSENT_REQUIRED');
  });
  it.each([
    input => { input.version = 'future'; },
    input => { input.conversation.participants[0].id = 'Real Name'; },
    input => { input.conversation.participants.push({ id: 'p1' }); },
    input => { input.conversation.statistics.totalMessages = 99; },
    input => { input.conversation.statistics.mediaMessages = -1; },
    input => { input.conversation.statistics.linkMessages = 100; },
    input => { input.conversation.statistics.participantCounts[0].participantId = 'p999'; },
    input => { input.conversation.participants[0].name = 'Fictional Name'; },
    input => { input.rawChat = 'Forbidden full export'; },
    input => { input.options.provider = 'openai'; },
    input => { input.options.intensity = 'abusive'; },
  ])('rejects malformed, inconsistent or unsupported fields', async mutate => {
    const input = payload(); mutate(input);
    const response = await request(setup().app).post('/api/ai/roast').send(input);
    expect(response.status).toBe(400); expect(response.body.error.code).toBe('INVALID_REQUEST');
    expect(response.body.error).toEqual({ code: 'INVALID_REQUEST', message: 'The request does not match the API contract.' });
  });
  it('rejects malformed JSON, non-JSON and compressed requests safely', async () => {
    const { app } = setup();
    expect((await request(app).post('/api/ai/summary').set('Content-Type', 'application/json').send('{broken-json')).body.error.code).toBe('INVALID_JSON');
    expect((await request(app).post('/api/ai/summary').set('Content-Type', 'text/plain').send('plaintext')).status).toBe(415);
    expect((await request(app).post('/api/ai/summary').set('Content-Encoding', 'gzip').set('Content-Type', 'application/json').send('not-compressed')).status).toBe(415);
  });
  it('enforces body and input budgets before provider calls', async () => {
    const provider = { generate: vi.fn() };
    const input = payload(); input.extra = 'x'.repeat(70000);
    expect((await request(setup({ provider }).app).post('/api/ai/summary').send(input)).status).toBe(413);
    expect((await request(setup({ env: { AI_MAX_INPUT_TOKENS: '1024' }, provider }).app).post('/api/ai/summary').send(payload())).status).toBe(413);
    expect(provider.generate).not.toHaveBeenCalled();
  });
  it('rejects unknown endpoints with a safe envelope', async () => {
    const response = await request(setup().app).get('/api/does-not-exist?secret=FictionalSecret');
    expect(response.status).toBe(404); expect(JSON.stringify(response.body)).not.toContain('FictionalSecret');
  });
});

describe('CORS, limits and logging', () => {
  it('allows configured origins and blocks browser origins outside the allowlist', async () => {
    const { app } = setup({ env: { CORS_ORIGINS: 'https://example.invalid' } });
    const allowed = await request(app).options('/api/ai/summary').set('Origin', 'https://example.invalid').set('Access-Control-Request-Method', 'POST');
    expect(allowed.status).toBe(204); expect(allowed.headers['access-control-allow-origin']).toBe('https://example.invalid');
    expect((await request(app).get('/api/health').set('Origin', 'https://other.invalid')).status).toBe(403);
  });
  it('limits the general API', async () => {
    const { app } = setup({ env: { API_RATE_LIMIT: '1' } });
    expect((await request(app).get('/api/health')).status).toBe(200);
    const limited = await request(app).get('/api/health');
    expect(limited.status).toBe(429); expect(limited.headers['retry-after']).toBeDefined(); expect(limited.body.error.code).toBe('RATE_LIMITED');
  });
  it('shares the AI rate limit across feature endpoints', async () => {
    const { app } = setup({ env: { AI_RATE_LIMIT: '1' } });
    expect((await request(app).post('/api/ai/summary').send(payload())).status).toBe(200);
    expect((await request(app).post('/api/ai/wrapped').send(payload())).status).toBe(429);
    expect((await request(app).get('/api/ai/capabilities')).status).toBe(200);
  });
  it('does not log payloads, headers, query strings or provider exception messages', async () => {
    const secret = 'FictionalSensitiveSentinel';
    const provider = { generate: vi.fn().mockRejectedValue(new Error(secret)) };
    const { app, lines } = setup({ provider });
    const input = payload(); input.consent.shareExcerpts = true;
    input.conversation.excerpts = [{ id: 'e1', participantId: 'p1', text: secret }];
    const response = await request(app).post(`/api/ai/summary?secret=${secret}`).set('Authorization', secret).send(input);
    expect(response.status).toBe(502);
    expect(JSON.stringify(response.body)).not.toContain(secret);
    expect(JSON.stringify(lines)).not.toContain(secret);
    expect(lines.at(-1)).toMatchObject({ event: 'request_completed', route: 'summary', status: 502 });
  });
});

it('does not trust forged forwarding headers under the default proxy policy', async () => {
  const { app } = setup({ env: { API_RATE_LIMIT: '1' } });
  expect((await request(app).get('/api/health').set('X-Forwarded-For', '192.0.2.1')).status).toBe(200);
  expect((await request(app).get('/api/health').set('X-Forwarded-For', '192.0.2.2')).status).toBe(429);
});
