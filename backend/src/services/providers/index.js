import { createMockProvider } from './mock.js';
import { ApiError } from '../../utils/api-error.js';

/** Lazy SDK imports keep mock/disabled startup free of provider initialization. */
export async function createProvider(config) {
  switch (config.ai.provider) {
    case 'mock': return createMockProvider();
    case 'openai': return (await import('./openai.js')).createOpenAIProvider(config);
    case 'gemini': return (await import('./gemini.js')).createGeminiProvider(config);
    case 'groq': return (await import('./groq.js')).createGroqProvider(config);
    default: throw new ApiError('AI_NOT_CONFIGURED');
  }
}
