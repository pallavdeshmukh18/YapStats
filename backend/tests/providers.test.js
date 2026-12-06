import { describe, expect, it, vi } from 'vitest';
import { createOpenAIProvider } from '../src/services/providers/openai.js';
import { createGeminiProvider } from '../src/services/providers/gemini.js';
import { createGroqProvider } from '../src/services/providers/groq.js';
import { config } from './helpers.js';

const input = () => ({ feature: 'summary', prompt: { system: 'Safe system JSON instructions.', user: '{"facts":[]}' }, schema: { type: 'object', properties: {}, additionalProperties: false }, maxOutputTokens: 256, signal: new AbortController().signal });

describe('official SDK adapter contracts without network calls', () => {
  it('uses OpenAI structured Responses, store:false, abort propagation and disabled SDK retries', async () => {
    const create = vi.fn().mockResolvedValue({ status: 'completed', output_text: '{}', output: [] });
    const adapter = createOpenAIProvider(config({ AI_PROVIDER: 'openai', AI_MODEL: 'configured-model', OPENAI_API_KEY: 'fictional-key' }), { responses: { create } });
    const packet = input(); expect(await adapter.generate(packet)).toBe('{}');
    expect(create.mock.calls[0][0]).toMatchObject({ model: 'configured-model', store: false, max_output_tokens: 256, text: { format: { type: 'json_schema', strict: true } } });
    expect(create.mock.calls[0][1]).toMatchObject({ signal: packet.signal, maxRetries: 0 });
  });
  it('rejects OpenAI incomplete and refusal responses', async () => {
    const create = vi.fn().mockResolvedValueOnce({ status: 'incomplete', output_text: '{}' }).mockResolvedValueOnce({ status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal' }] }] });
    const adapter = createOpenAIProvider(config(), { responses: { create } });
    await expect(adapter.generate(input())).rejects.toMatchObject({ code: 'AI_INVALID_OUTPUT' });
    await expect(adapter.generate(input())).rejects.toMatchObject({ code: 'AI_REJECTED' });
  });
  it('uses Groq JSON mode with a bounded output budget', async () => {
    const create = vi.fn().mockResolvedValue({ choices: [{ finish_reason: 'stop', message: { content: '{}' } }] });
    const adapter = createGroqProvider(config({ AI_MODEL: 'configured-model' }), { chat: { completions: { create } } });
    const packet = input(); expect(await adapter.generate(packet)).toBe('{}');
    expect(create.mock.calls[0][0]).toMatchObject({ response_format: { type: 'json_object' }, max_completion_tokens: 256 });
    expect(create.mock.calls[0][1]).toMatchObject({ signal: packet.signal, maxRetries: 0 });
  });
  it('rejects truncated Groq results', async () => {
    const adapter = createGroqProvider(config(), { chat: { completions: { create: vi.fn().mockResolvedValue({ choices: [{ finish_reason: 'length', message: { content: '{}' } }] }) } } });
    await expect(adapter.generate(input())).rejects.toMatchObject({ code: 'AI_INVALID_OUTPUT' });
  });
  it('uses Gemini JSON schema, abort signals and exactly one SDK attempt', async () => {
    const generateContent = vi.fn().mockResolvedValue({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'hidden reasoning', thought: true }, { text: '{}' }] } }] });
    const adapter = createGeminiProvider(config(), { models: { generateContent } });
    const packet = input(); expect(await adapter.generate(packet)).toBe('{}');
    expect(generateContent.mock.calls[0][0].config).toMatchObject({ responseMimeType: 'application/json', responseJsonSchema: packet.schema, maxOutputTokens: 256, abortSignal: packet.signal, httpOptions: { retryOptions: { attempts: 1 } } });
  });
  it('rejects Gemini blocked and truncated responses', async () => {
    const generateContent = vi.fn().mockResolvedValueOnce({ promptFeedback: { blockReason: 'SAFETY' } }).mockResolvedValueOnce({ candidates: [{ finishReason: 'MAX_TOKENS' }] });
    const adapter = createGeminiProvider(config(), { models: { generateContent } });
    await expect(adapter.generate(input())).rejects.toMatchObject({ code: 'AI_REJECTED' });
    await expect(adapter.generate(input())).rejects.toMatchObject({ code: 'AI_INVALID_OUTPUT' });
  });
});

it('projects only Gemini decoder bounds without changing the application schema', async () => {
  const generateContent = vi.fn().mockResolvedValue({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{}' }] } }] });
  const adapter = createGeminiProvider(config(), { models: { generateContent } });
  const packet = input();
  packet.schema = {
    type: 'object', additionalProperties: false, required: ['items'],
    properties: { items: { type: 'array', maxItems: 100, items: { type: 'string', minLength: 1, maxLength: 800, pattern: '^p[1-9]\\d*$' } } },
  };
  const original = structuredClone(packet.schema);
  await adapter.generate(packet);
  expect(generateContent.mock.calls[0][0].config.responseJsonSchema).toEqual({
    type: 'object', additionalProperties: false, required: ['items'],
    properties: { items: { type: 'array', items: { type: 'string' } } },
  });
  expect(packet.schema).toEqual(original);
});

it('uses supported low reasoning effort only for GPT-OSS evidence planning', async()=>{
 const create=vi.fn().mockResolvedValue({choices:[{finish_reason:'stop',message:{content:'{"items":[]}'}}]});
 const adapter=createGroqProvider(config({AI_PROVIDER:'groq',AI_MODEL:'openai/gpt-oss-20b'}),{chat:{completions:{create}}});
 await adapter.generate(input());expect(create.mock.calls[0][0].reasoning_effort).toBe('low');expect(create.mock.calls[0][1].maxRetries).toBe(0);
});

it('uses strict Groq report decoding without weakening the application schema', async () => {
  const create = vi.fn().mockResolvedValue({ choices: [{ finish_reason: 'stop', message: { content: '{}' } }] });
  const adapter = createGroqProvider(config({ AI_PROVIDER: 'groq', AI_MODEL: 'openai/gpt-oss-20b', GROQ_API_KEY: 'fictional-key' }), { chat: { completions: { create } } });
  const packet = input(); packet.planCatalog = { report: true };
  packet.schema = { type: 'object', required: ['pattern'], additionalProperties: false, properties: { pattern: { type: 'string', minLength: 100, maxLength: 550 } } };
  const original = structuredClone(packet.schema);
  await adapter.generate(packet);
  expect(create.mock.calls[0][0].response_format).toEqual({ type: 'json_schema', json_schema: { name: 'yapstats_roast_report', strict: true, schema: { type: 'object', required: ['pattern'], additionalProperties: false, properties: { pattern: { type: 'string', minLength: 100, maxLength: 550 } } } } });
  expect(packet.schema).toEqual(original);
});
