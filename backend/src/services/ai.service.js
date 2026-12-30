import { isRoastReport, reportCatalogue, reportSchema, reportPrompt, bindReport, resolveReport } from './roast-report.js';
import { validateAggregateClaims } from '../validators/aggregate-claims.js';
import { ApiError } from '../utils/api-error.js';
import { throwIfAborted, wait, withAbort } from '../utils/abort.js';
import { evidenceCatalog, OUTPUT_SCHEMAS, validateGrounding } from '../validators/ai.schemas.js';
import { buildPlanPrompt, PROMPT_VERSION } from '../prompts/v2.js';
import { buildEvidencePlan, planJsonSchema, validateEvidencePlan, resolveEvidencePlan } from './evidence-plan.js';
import { normalizeProviderError } from './providers/errors.js';
import { createProvider } from './providers/index.js';

export function isConfigured(config) {
  const { provider, keys, model } = config.ai;
  return provider === 'mock' || (provider !== 'disabled' && Boolean(keys[provider] && model));
}

export function createAIService({ config, logger, provider: injectedProvider }) {
  const active = new Set();
  let providerPromise;
  let stopped = false;
  return {
    shutdown() { stopped = true; for (const controller of active) controller.abort(new ApiError('SERVICE_DRAINING')); },
    get activeRequests() { return active.size; },
    async generate(feature, request, { signal: callerSignal, requestId } = {}) {
      if (stopped) throw new ApiError('SERVICE_DRAINING');
      if (request?.consent?.aiProcessing !== true) throw new ApiError('CONSENT_REQUIRED');
      if (request?.conversation?.excerpts?.length && request.consent.shareExcerpts !== true) throw new ApiError('EXCERPT_CONSENT_REQUIRED');
      if (!isConfigured(config)) throw new ApiError('AI_NOT_CONFIGURED');
      if (!config.ai.enabledFeatures.includes(feature)) throw new ApiError('AI_FEATURE_DISABLED');
      if (active.size >= config.ai.maxConcurrentRequests) throw new ApiError('AI_BUSY');
      const catalog = evidenceCatalog(request);
      const report = isRoastReport(feature, request);
      const planCatalog = report ? reportCatalogue(request) : buildEvidencePlan(feature, request);
      const schema = report ? reportSchema(planCatalog, request) : planJsonSchema();
      const prompt = report ? reportPrompt(request, planCatalog, schema) : buildPlanPrompt(feature, request, planCatalog, schema);
      // Conservative UTF-8-byte proxy for input tokens, including schema/instructions.
      // Exact model tokenization differs; this intentionally errs toward rejecting oversized inputs.
      if (Buffer.byteLength(JSON.stringify({ ...prompt, schema }), 'utf8') > config.ai.maxInputTokens) throw new ApiError('PAYLOAD_TOO_LARGE');
      const controller = new AbortController();
      const cancel = () => controller.abort(new ApiError('REQUEST_CANCELLED'));
      if (callerSignal?.aborted) cancel();
      else callerSignal?.addEventListener('abort', cancel, { once: true });
      active.add(controller);
      const timer = setTimeout(() => controller.abort(new ApiError('AI_TIMEOUT')), config.ai.timeoutMs);
      const { signal } = controller;
      try {
        if (!providerPromise) {
          providerPromise = Promise.resolve().then(() => injectedProvider ?? createProvider(config));
          providerPromise.catch(() => { providerPromise = undefined; });
        }
        const provider = await withAbort(() => providerPromise, signal);
        let raw;
        for (let attempt = 0; attempt <= config.ai.maxRetries; attempt++) {
          throwIfAborted(signal);
          try {
            raw = await withAbort(() => provider.generate({ feature, request, catalog, planCatalog, schema, prompt, maxOutputTokens: config.ai.maxOutputTokens, signal }), signal);
            break;
          } catch (error) {
            throwIfAborted(signal);
            if (error?.rejectionReason) logger.log('output_rejected', { requestId, provider: config.ai.provider, reason: error.rejectionReason });
            const normalized = normalizeProviderError(error);
            if (!normalized.retryable || attempt === config.ai.maxRetries) throw normalized.error;
            logger.log('generation_retry', { requestId, provider: config.ai.provider, attempt: attempt + 1, code: normalized.error.code });
            await wait(config.ai.retryBaseMs * 2 ** attempt, signal);
          }
        }
        const reject = reason => { logger.log('output_rejected', { requestId, provider: config.ai.provider, reason }); throw new ApiError('AI_INVALID_OUTPUT'); };
        if (typeof raw !== 'string' || Buffer.byteLength(raw, 'utf8') > config.ai.maxOutputBytes) reject('OUTPUT_SIZE');
        let decoded;
        try { decoded = JSON.parse(raw); } catch { reject('JSON'); }
        const plan = report ? bindReport(decoded, planCatalog, request) : validateEvidencePlan(decoded, planCatalog);
        if (!plan.success) {
          logger.log('output_rejected', { requestId, provider: config.ai.provider, reason: report ? plan.reason : 'PLAN' });
          throw new ApiError('AI_INVALID_OUTPUT');
        }
        const resolved = report ? resolveReport(plan.data, planCatalog, request) : resolveEvidencePlan(plan.data, planCatalog, request);
        const parsed = OUTPUT_SCHEMAS[feature].safeParse(resolved);
        if (!parsed.success) reject('OUTPUT_SCHEMA');
        if (!validateGrounding(feature, parsed.data, request, catalog)) reject('GROUNDING');
        if (!validateAggregateClaims(parsed.data, request)) reject('CLAIMS');
        const serialized = JSON.stringify(parsed.data);
        if (Object.values(config.ai.keys).some(key => key.length >= 8 && (raw.includes(key) || serialized.includes(key)))) reject('SECRET');
        if (Buffer.byteLength(serialized, 'utf8') > config.ai.maxOutputBytes) reject('OUTPUT_SIZE');
        return { data: parsed.data, meta: {
          version: '1.0', feature, provider: config.ai.provider, model: config.ai.model,
          mock: config.ai.provider === 'mock', promptVersion: PROMPT_VERSION,
        } };
      } finally {
        clearTimeout(timer);
        callerSignal?.removeEventListener('abort', cancel);
        active.delete(controller);
      }
    },
  };
}
