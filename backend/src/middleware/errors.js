import { ApiError, sendError } from '../utils/api-error.js';

export function notFound(req, res, next) { next(new ApiError('NOT_FOUND')); }

// Four parameters are required for Express error middleware dispatch.
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  let safe = error instanceof ApiError ? error : new ApiError('INTERNAL_ERROR');
  if (error?.type === 'entity.too.large') safe = new ApiError('PAYLOAD_TOO_LARGE');
  if (error?.type === 'entity.parse.failed') safe = new ApiError('INVALID_JSON');
  if (error?.type === 'encoding.unsupported' || error?.type === 'charset.unsupported') safe = new ApiError('UNSUPPORTED_CONTENT_TYPE');
  res.locals.errorCode = safe.code;
  if (!res.destroyed) sendError(res, req.requestId, safe);
}
