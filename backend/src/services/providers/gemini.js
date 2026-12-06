import { GoogleGenAI } from '@google/genai';
import { ApiError } from '../../utils/api-error.js';

// Gemini's constrained decoder can reject nested bounded arrays/strings as
// "too many states". Send structural decoding hints; the full original schema
// remains in the prompt AND is enforced by the shared Zod validator afterward.
const DECODER_BOUNDS = new Set(['minLength', 'maxLength', 'pattern', 'format', 'minItems', 'maxItems']);
function decoderSchema(value) {
  if (Array.isArray(value)) return value.map(decoderSchema);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !DECODER_BOUNDS.has(key))
    .map(([key, child]) => [key, decoderSchema(child)]));
}

export function createGeminiProvider(config, injectedClient) {
  const client = injectedClient ?? new GoogleGenAI({
    apiKey: config.ai.keys.gemini,
    vertexai: false, enterprise: false,
    httpOptions: { timeout: config.ai.timeoutMs, retryOptions: { attempts: 1 } },
  });
  return {
    async generate({ prompt, schema, maxOutputTokens, signal }) {
      const response = await client.models.generateContent({
        model: config.ai.model, contents: [{ role: 'user', parts: [{ text: prompt.user }] }],
        config: {
          systemInstruction: prompt.system, responseMimeType: 'application/json', responseJsonSchema: decoderSchema(schema),
          maxOutputTokens, abortSignal: signal,
          httpOptions: { timeout: config.ai.timeoutMs, retryOptions: { attempts: 1 } },
        },
      });
      if (response.promptFeedback?.blockReason) throw new ApiError('AI_REJECTED');
      const candidate = response.candidates?.[0];
      if (candidate?.finishReason !== 'STOP' || !Array.isArray(candidate.content?.parts)) throw new ApiError('AI_INVALID_OUTPUT');
      const text = candidate.content.parts.filter(part => typeof part.text === 'string' && !part.thought).map(part => part.text).join('');
      if (!text) throw new ApiError('AI_INVALID_OUTPUT');
      return text;
    },
  };
}
