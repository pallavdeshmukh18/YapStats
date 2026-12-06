import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { loadConfig } from './config/env.js';
import { createLogger } from './utils/logger.js';
import { ApiError } from './utils/api-error.js';
import { createAIService } from './services/ai.service.js';
import { requestContext, routeLabel } from './middleware/request-context.js';
import { errorHandler, notFound } from './middleware/errors.js';
import { createLimit } from './middleware/rate-limits.js';
import { aiRoutes } from './routes/ai.routes.js';

/** Dependency injection keeps tests isolated from environment files and paid providers. */
export function createApp({ config = loadConfig(), logger = createLogger(), provider } = {}) {
  const app = express();
  const state = { draining: false };
  const service = createAIService({ config, logger, provider });
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxyHops);
  app.locals.lifecycle = { state, service };
  app.use(requestContext(logger));
  app.use(helmet());
  app.use(cors((req, done) => done(null, {
    origin(origin, callback) {
      // Vercel owns Host; never derive this allowlist from forwarded headers or wildcard origins.
      const sameOrigin = config.platform === 'vercel' && origin === `${config.environment === 'production' ? 'https' : 'http'}://${req.headers.host}`;
      if (!origin || sameOrigin || config.corsOrigins.includes(origin)) callback(null, true);
      else callback(new ApiError('ORIGIN_NOT_ALLOWED'));
    },
    credentials: false, methods: ['GET', 'POST', 'OPTIONS'], allowedHeaders: ['Content-Type'],
    exposedHeaders: ['X-Request-Id', 'RateLimit', 'RateLimit-Policy', 'Retry-After'], maxAge: 600,
  })));
  app.use('/api', createLimit(config.apiRateLimit, config.rateWindowMs));
  app.use(express.json({ limit: config.bodyLimitBytes, strict: true, inflate: false }));
  app.get('/api/health', routeLabel('health'), (req, res) => {
    if (state.draining) throw new ApiError('SERVICE_DRAINING');
    res.json({ success: true, requestId: req.requestId, data: { service: 'YapStats API', status: 'healthy', version: '1.0' } });
  });
  app.use('/api/ai', aiRoutes({ config, service, state }));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
