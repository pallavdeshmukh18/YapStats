import { ApiError } from '../../utils/api-error.js';

export function normalizeProviderError(error) {
  if (error instanceof ApiError) return { error, retryable: false };
  const status = Number(error?.status ?? error?.statusCode);
  const connectionCode = error?.code ?? error?.cause?.code;
  if (status === 429) {
    const normalized = new ApiError('RATE_LIMITED');
    const header = typeof error?.headers?.get === 'function' ? error.headers.get('retry-after') : error?.headers?.['retry-after'];
    const seconds = typeof header === 'string' && /^\d+(?:\.\d+)?$/u.test(header) ? Number(header) : NaN;
    if (Number.isFinite(seconds)) normalized.retryAfter = Math.min(86400, Math.max(1, Math.ceil(seconds)));
    return { error: normalized, retryable: false };
  }
  if ([401, 403].includes(status)) return { error: new ApiError('AI_NOT_CONFIGURED'), retryable: false };
  if ([408, 504].includes(status) || error?.name === 'APIConnectionTimeoutError' || error?.name === 'TimeoutError' || connectionCode === 'ETIMEDOUT') {
    return { error: new ApiError('AI_TIMEOUT'), retryable: true };
  }
  const transient = [409, 500, 502, 503].includes(status)
    || ['ECONNRESET', 'ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT'].includes(connectionCode)
    || error?.name === 'APIConnectionError';
  return { error: new ApiError(transient ? 'AI_UNAVAILABLE' : 'AI_REJECTED'), retryable: transient };
}
