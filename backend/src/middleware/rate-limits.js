import { rateLimit } from 'express-rate-limit';
import { ApiError, sendError } from '../utils/api-error.js';

export function createLimit(max, windowMs) {
  return rateLimit({
    windowMs, limit: max, standardHeaders: 'draft-8', legacyHeaders: false,
    // Proxy topology is explicitly bounded/validated in config. Suppress library console logging.
    validate: false,
    handler(req, res) {
      res.locals.errorCode = 'RATE_LIMITED';
      sendError(res, req.requestId, new ApiError('RATE_LIMITED'));
    },
  });
}
