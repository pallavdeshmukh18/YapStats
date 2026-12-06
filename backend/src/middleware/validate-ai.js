import { ApiError } from '../utils/api-error.js';
import { requestSchema } from '../validators/ai.schemas.js';

export function validateAI(feature) {
  const schema = requestSchema(feature);
  return (req, res, next) => {
    if (!req.is('application/json')) return next(new ApiError('UNSUPPORTED_CONTENT_TYPE'));
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) return next(new ApiError('INVALID_REQUEST'));
    if (req.body.consent?.aiProcessing !== true) return next(new ApiError('CONSENT_REQUIRED'));
    if (Array.isArray(req.body.conversation?.excerpts) && req.body.conversation.excerpts.length && req.body.consent?.shareExcerpts !== true) return next(new ApiError('EXCERPT_CONSENT_REQUIRED'));
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return next(new ApiError('INVALID_REQUEST'));
    res.locals.aiInput = parsed.data;
    next();
  };
}
