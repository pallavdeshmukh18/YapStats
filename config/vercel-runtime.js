// Non-secret deployment defaults. Local backend/.env is never loaded by the function.
export const VERCEL_DEFAULTS = Object.freeze({
  NODE_ENV: 'production',
  AI_PROVIDER: 'groq',
  AI_MODEL: 'openai/gpt-oss-20b',
  AI_ENABLED_FEATURES: 'summary,participants,awards,roast',
  TRUST_PROXY_HOPS: '1',
  AI_TIMEOUT_MS: '15000',
  AI_MAX_RETRIES: '0',
});
export function vercelEnvironment(environment) {
  const env = { ...VERCEL_DEFAULTS, ...environment };
  if (env.TRUST_PROXY_HOPS !== '1') throw new Error('Invalid Vercel proxy configuration.');
  // Leave room for initialization/response dispatch within the 30-second function limit.
  if (Number(env.AI_TIMEOUT_MS) > 25000 || Number(env.AI_MAX_RETRIES) !== 0) throw new Error('Invalid Vercel deadline configuration.');
  return { ...env, VERCEL: '1' };
}
