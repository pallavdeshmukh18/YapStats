import { loadConfig } from '../src/config/env.js';
import { createLogger } from '../src/utils/logger.js';
import { createApp } from '../src/app.js';

export const SYNTHETIC_REQUEST = Object.freeze({
  version: '1.0', consent: { aiProcessing: true, shareExcerpts: false },
  conversation: {
    type: 'personal', participants: [{ id: 'p1' }, { id: 'p2' }],
    statistics: { totalMessages: 12, participantCounts: [{ participantId: 'p1', messageCount: 7 }, { participantId: 'p2', messageCount: 5 }], activeDays: 3, mediaMessages: 2, linkMessages: 1 },
  }, options: {},
});
export const payload = () => structuredClone(SYNTHETIC_REQUEST);
export const config = overrides => loadConfig({ NODE_ENV: 'test', AI_PROVIDER: 'mock', API_RATE_LIMIT: '1000', AI_RATE_LIMIT: '1000', ...overrides });
export function setup({ env, provider } = {}) {
  const lines = [];
  const configuration = config(env);
  const logger = createLogger(line => lines.push(JSON.parse(line)));
  const app = createApp({ config: configuration, logger, provider });
  return { app, lines, logger, config: configuration };
}
