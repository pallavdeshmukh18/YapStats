// Explicitly invoked, sequential, synthetic-only live validation. Never run from tests or UI.
import fs from 'node:fs';
import http from 'node:http';
import dotenv from 'dotenv';
import Groq from 'groq-sdk';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { createGroqProvider } from '../src/services/providers/groq.js';
import { requestSchema, OUTPUT_SCHEMAS, evidenceCatalog, validateGrounding } from '../src/validators/ai.schemas.js';

dotenv.config({ path: new URL('../.env', import.meta.url), quiet: true });
const base = loadConfig();
if (base.ai.provider !== 'groq' || base.ai.model !== 'openai/gpt-oss-20b') { console.log(JSON.stringify({ stopped: 'Expected configured Groq / openai/gpt-oss-20b. No generation or model substitution.' })); process.exit(1); }
const config = { ...base, ai: { ...base.ai, maxRetries: 0 } };
const client = new Groq({ apiKey: config.ai.keys.groq, maxRetries: 0, timeout: config.ai.timeoutMs, logLevel: 'off' });
const only = process.argv[3]?.split(',');
if (!only) try { const listed = await client.models.list(); const model = listed.data.find(item => item.id === config.ai.model); console.log(JSON.stringify({ model: config.ai.model, available: Boolean(model), method: 'authenticated model list' })); if (!model) process.exit(1); }
catch (error) { console.log(JSON.stringify({ stopped: 'Configured model metadata unavailable', status: Number(error?.status) || null })); process.exit(1); }
let observed;
const observer = { chat: { completions: { async create(...args) {
  let response;
  try { response = await client.chat.completions.create(...args); } catch (error) {
    const retry = error?.headers?.get?.('retry-after');
    observed = { upstreamStatus: Number(error?.status) || null, retryAfterSeconds: /^\d+(?:\.\d+)?$/u.test(String(retry)) ? Number(retry) : null };
    throw error;
  }
  observed = { usage: { input: response.usage?.prompt_tokens ?? null, output: response.usage?.completion_tokens ?? null, total: response.usage?.total_tokens ?? null, reasoning: response.usage?.completion_tokens_details?.reasoning_tokens ?? null }, finish: response.choices?.[0]?.finish_reason ?? null };
  return response;
} } } };
const app = createApp({ config, provider: createGroqProvider(config, observer), logger: { log() {} } });
const server = http.createServer(app);
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const results = [];
try {
  for (const [feature, type, options] of [['summary', 'personal', { length: 'short' }], ['participants', 'group', { focus: 'balanced' }], ['awards', 'personal', { count: 2 }], ['roast', 'group', { intensity: 'playful' }], ['lore', 'group', { maxThemes: 2 }], ['wrapped', 'personal', { maxSlides: 2, style: 'warm' }]]) {
    if (only && !only.includes(feature)) continue;
    const counts = type === 'personal' ? [36, 24] : [40, 35, 25];
    const input = { version: '1.0', consent: { aiProcessing: true, shareExcerpts: false }, conversation: { type, participants: counts.map((_, i) => ({ id: `p${i + 1}` })), statistics: { totalMessages: counts.reduce((a,b)=>a+b,0), participantCounts: counts.map((n,i)=>({participantId:`p${i+1}`,messageCount:n})), activeDays: type === 'personal' ? 5 : 10, mediaMessages: type === 'personal' ? 6 : 12, linkMessages: type === 'personal' ? 3 : 8 }, excerpts: [] }, options };
    observed = null;
    const start = performance.now(), response = await fetch(`${origin}/api/ai/${feature}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }), body = await response.json();
    const parsedRequest = requestSchema(feature).parse(input), parsed = OUTPUT_SCHEMAS[feature].safeParse(body.data);
    const result = { feature, type, status: response.status, code: body.error?.code ?? null, latencyMs: Math.round(performance.now()-start), requestId: body.requestId, schema: parsed.success, grounding: parsed.success && validateGrounding(feature, parsed.data, parsedRequest, evidenceCatalog(parsedRequest)), ...observed, ...(parsed.success ? { data: parsed.data, meta: body.meta } : {}) };
    results.push(result); console.log(JSON.stringify(result));
  }
} finally { app.locals.lifecycle.service.shutdown(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
const destination = process.argv[2];
if (destination) fs.writeFileSync(destination, JSON.stringify(results, null, 2));
