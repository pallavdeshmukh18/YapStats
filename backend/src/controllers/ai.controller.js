import { PROMPT_VERSION } from '../prompts/v2.js';
import { ApiError } from '../utils/api-error.js';
import { FEATURES } from '../validators/ai.schemas.js';
import { isConfigured } from '../services/ai.service.js';

export function createAIController({ config, service, state }) {
  return {
    capabilities(req, res) {
      const ready = isConfigured(config) && !state.draining;
      res.json({ success: true, requestId: req.requestId, data: {
        version: '1.0', promptVersion: PROMPT_VERSION, provider: config.ai.provider, model: config.ai.model || null,
        status: state.draining ? 'draining' : config.ai.provider === 'disabled' ? 'disabled' : ready ? 'configured' : 'unconfigured',
        externalProcessing: !['disabled', 'mock'].includes(config.ai.provider),
        features: FEATURES.map(id => ({ id, enabled: ready && config.ai.enabledFeatures.includes(id) })),
        providers: ['mock', 'openai', 'gemini', 'groq'].map(id => ({ id, selected: id === config.ai.provider, keyConfigured: id === 'mock' ? null : Boolean(config.ai.keys[id]) })),
        limits: { bodyBytes: config.bodyLimitBytes, inputTokenBudget: config.ai.maxInputTokens, outputTokens: config.ai.maxOutputTokens, excerpts: 20, excerptCharacters: 1000, participants: 100 },
        privacy: { consentRequired: true, excerptConsentRequired: true, serverPersistence: false, providerRetention: 'External providers may retain submitted data under their own policies.' },
      } });
    },
    generate(feature) {
      return async (req, res) => {
        if (state.draining) throw new ApiError('SERVICE_DRAINING');
        const controller = new AbortController();
        const cancel = () => { if (!res.writableFinished) controller.abort(); };
        req.once('aborted', cancel);
        req.once('error', cancel);
        res.once('close', cancel);
        try {
          const result = await service.generate(feature, res.locals.aiInput, { signal: controller.signal, requestId: req.requestId });
          if (!res.destroyed) res.json({ success: true, requestId: req.requestId, ...result });
        } finally {
          req.removeListener('aborted', cancel);
          req.removeListener('error', cancel);
          res.removeListener('close', cancel);
          delete res.locals.aiInput;
        }
      };
    },
  };
}
