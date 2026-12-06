import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';

export function requestContext(logger) {
  return (req, res, next) => {
    req.requestId = randomUUID();
    res.locals.routeLabel = 'unmatched';
    res.setHeader('X-Request-Id', req.requestId);
    res.setHeader('Cache-Control', 'no-store');
    const started = performance.now();
    res.once('finish', () => logger.log('request_completed', {
      requestId: req.requestId, method: req.method, route: res.locals.routeLabel,
      status: res.statusCode, durationMs: Math.round(performance.now() - started), code: res.locals.errorCode,
    }));
    next();
  };
}

export const routeLabel = label => (req, res, next) => { res.locals.routeLabel = label; next(); };
