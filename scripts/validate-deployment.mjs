import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createServerlessHandler } from '../backend/src/serverless.js';
import { createMockProvider } from '../backend/src/services/providers/mock.js';
import { VERCEL_DEFAULTS } from '../config/vercel-runtime.js';
const config = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
assert.equal(config.outputDirectory, 'frontend/dist');
assert.equal(config.functions['api/index.js'].maxDuration, 30);
assert.equal(config.routes[0].dest, '/api/index');
assert.equal(config.routes[1].handle, 'filesystem');
assert.equal(config.routes.at(-1).dest, '/index.html');
assert.equal(VERCEL_DEFAULTS.AI_ENABLED_FEATURES, 'summary,participants,awards,roast');
const logger = { log() {} };
const handler = createServerlessHandler({ environment: () => ({ AI_PROVIDER: 'groq', AI_MODEL: 'openai/gpt-oss-20b', GROQ_API_KEY: 'synthetic-not-a-real-key' }), provider: createMockProvider(), logger });
// A local routing harness for the declared Vercel precedence, not a hosted edge emulator.
const dist = path.resolve('frontend/dist');
const types = { '.js': 'application/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://local.invalid').pathname;
  if (/^\/api(?:\/|$)/u.test(pathname)) return handler(req, res);
  let file = path.resolve(dist, '.' + pathname);
  if (!file.startsWith(dist + path.sep)) file = path.join(dist, 'index.html');
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    if (pathname.startsWith('/assets/')) { res.statusCode = 404; return res.end(); }
    file = path.join(dist, 'index.html');
  }
  res.setHeader('Content-Type', types[path.extname(file)] ?? 'application/octet-stream');
  res.end(fs.readFileSync(file));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
try {
  assert.equal((await (await fetch(base + '/api/health')).json()).data.status, 'healthy');
  const caps = (await (await fetch(base + '/api/ai/capabilities')).json()).data;
  assert.equal(caps.model, 'openai/gpt-oss-20b');
  assert.deepEqual(caps.features.filter(f => f.enabled).map(f => f.id), ['summary', 'participants', 'awards', 'roast']);
  const body = { version: '1.0', consent: { aiProcessing: true, shareExcerpts: false }, conversation: { type: 'personal', participants: [{ id: 'p1' }, { id: 'p2' }], statistics: { totalMessages: 40, participantCounts: [{ participantId: 'p1', messageCount: 22 }, { participantId: 'p2', messageCount: 18 }], activeDays: 3, mediaMessages: 2, linkMessages: 1 }, excerpts: [] }, options: {} };
  for (const feature of ['summary', 'participants', 'awards', 'roast', 'lore', 'wrapped']) {
    const response = await fetch(`${base}/api/ai/${feature}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const json = await response.json();
    assert.equal(response.status, ['lore', 'wrapped'].includes(feature) ? 503 : 200, feature);
    if (response.status === 503) assert.equal(json.error.code, 'AI_FEATURE_DISABLED');
  }
  for (const endpoint of ['/api', '/api/missing', '/api/ai/missing']) {
    const response = await fetch(base + endpoint); assert.equal(response.status, 404); assert.equal((await response.json()).error.code, 'NOT_FOUND');
  }
  for (const route of ['/', '/app/dashboard', '/app/participants', '/app/ai', '/app/wrapped']) {
    const response = await fetch(base + route); assert.equal(response.status, 200); assert.match(await response.text(), /<html/u);
  }
  const assets = fs.readdirSync(path.join(dist, 'assets'));
  assert(assets.some(f => f.endsWith('.woff2')));
  assert(assets.some(f => f.includes('process.worker') && f.endsWith('.js')));
  for (const file of assets) { const r = await fetch(base + '/assets/' + file); assert.equal(r.status, 200, file); assert.equal(Number(r.headers.get('content-length')), fs.statSync(path.join(dist, 'assets', file)).size); }
  assert.equal((await fetch(base + '/assets/missing.js')).status, 404);
  console.log(`Deployment routing harness passed: API JSON/404, four mocked AI features, two direct disabled endpoints, SPA routes and ${assets.length} production assets/fonts/worker files. No live providers called.`);
} finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
