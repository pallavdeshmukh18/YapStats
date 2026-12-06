import Groq from 'groq-sdk';
import { ApiError } from '../../utils/api-error.js';

// Keep the full application validator; project decoder-only unsupported bounds away.
export function groqDecoderSchema(schema) {
  if (Array.isArray(schema)) return schema.map(groqDecoderSchema);
  if (!schema || typeof schema !== 'object') return schema;
  return Object.fromEntries(Object.entries(schema).filter(([key]) => !['minItems', 'maxItems', 'pattern'].includes(key)).map(([key, value]) => [key, ['properties', '$defs'].includes(key) ? Object.fromEntries(Object.entries(value).map(([name, nested]) => [name, groqDecoderSchema(nested)])) : groqDecoderSchema(value)]));
}

export function createGroqProvider(config, injectedClient) {
  const client = injectedClient ?? new Groq({ apiKey: config.ai.keys.groq, maxRetries: 0, timeout: config.ai.timeoutMs, logLevel: 'off' });
  return {
    async generate({ prompt, schema, planCatalog, maxOutputTokens, signal }) {
      const response = await client.chat.completions.create({
        model: config.ai.model,
        messages: [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }],
        ...(['openai/gpt-oss-20b', 'openai/gpt-oss-120b'].includes(config.ai.model) ? { reasoning_effort: 'low' } : {}),
        response_format: planCatalog?.report && ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'].includes(config.ai.model)
          ? { type: 'json_schema', json_schema: { name: 'yapstats_roast_report', strict: true, schema: groqDecoderSchema(schema) } }
          : { type: 'json_object' }, max_completion_tokens: maxOutputTokens,
      }, { signal, maxRetries: 0, timeout: config.ai.timeoutMs });
      const choice = response.choices?.[0];
      if (choice?.message?.refusal) throw Object.assign(new ApiError('AI_REJECTED'), { rejectionReason: 'PROVIDER_REFUSED' });
      if (choice?.finish_reason !== 'stop' || typeof choice.message?.content !== 'string') throw Object.assign(new ApiError('AI_INVALID_OUTPUT'), { rejectionReason: choice?.finish_reason === 'length' ? 'PROVIDER_TRUNCATED' : 'PROVIDER_EMPTY' });
      return choice.message.content;
    },
  };
}
