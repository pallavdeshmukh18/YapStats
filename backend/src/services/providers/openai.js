import OpenAI from 'openai';
import { ApiError } from '../../utils/api-error.js';

export function createOpenAIProvider(config, injectedClient) {
  const client = injectedClient ?? new OpenAI({ apiKey: config.ai.keys.openai, maxRetries: 0, timeout: config.ai.timeoutMs, logLevel: 'off' });
  return {
    async generate({ feature, prompt, schema, maxOutputTokens, signal }) {
      const response = await client.responses.create({
        model: config.ai.model, store: false,
        input: [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }],
        text: { format: { type: 'json_schema', name: `yapstats_${feature}`, strict: true, schema } },
        max_output_tokens: maxOutputTokens,
      }, { signal, maxRetries: 0, timeout: config.ai.timeoutMs });
      if (response.output?.some(item => item.type === 'message' && item.content?.some(part => part.type === 'refusal'))) throw new ApiError('AI_REJECTED');
      if (response.status !== 'completed' || typeof response.output_text !== 'string') throw new ApiError('AI_INVALID_OUTPUT');
      return response.output_text;
    },
  };
}
