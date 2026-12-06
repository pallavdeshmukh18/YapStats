import { randomUUID } from 'node:crypto';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { createLogger } from './utils/logger.js';
import { vercelEnvironment } from '../../config/vercel-runtime.js';

/** One Express instance per warm function; no listener, signal handlers or dotenv. */
export function createServerlessHandler({ environment = () => process.env, application = createApp, logger = createLogger(), provider } = {}) {
  let app;
  return function handler(req, res) {
    // Vercel's lazy body helper must not parse ahead of Express's byte limit/error handler.
    const body = Object.getOwnPropertyDescriptor(req, 'body');
    if (body?.get && body.configurable) delete req.body;
    if (!app) {
      try {
        const config = loadConfig(vercelEnvironment(environment()));
        app = application({ config, logger, provider });
      } catch {
        const requestId = randomUUID();
        logger.log('startup_failed', { code: 'INVALID_CONFIG', requestId });
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Request-Id', requestId);
        res.end(JSON.stringify({ success: false, requestId, error: { code: 'INTERNAL_ERROR', message: 'An unexpected server error occurred.' } }));
        return;
      }
    }
    return app(req, res);
  };
}
