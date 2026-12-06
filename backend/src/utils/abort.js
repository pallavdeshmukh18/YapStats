import { ApiError } from './api-error.js';

export function throwIfAborted(signal) {
  if (signal.aborted) throw signal.reason instanceof ApiError ? signal.reason : new ApiError('REQUEST_CANCELLED');
}

/** Bounds response latency even for an injected provider that ignores cancellation. */
export async function withAbort(work, signal) {
  throwIfAborted(signal);
  let onAbort;
  const aborted = new Promise((resolve, reject) => {
    void resolve;
    onAbort = () => reject(signal.reason instanceof ApiError ? signal.reason : new ApiError('REQUEST_CANCELLED'));
    signal.addEventListener('abort', onAbort, { once: true });
  });
  try { return await Promise.race([Promise.resolve().then(() => { throwIfAborted(signal); return work(); }), aborted]); }
  finally { signal.removeEventListener('abort', onAbort); }
}

export function wait(ms, signal) {
  return withAbort(() => new Promise(resolve => {
    const timer = setTimeout(done, ms);
    function done() { signal.removeEventListener('abort', cancel); resolve(); }
    function cancel() { clearTimeout(timer); done(); }
    signal.addEventListener('abort', cancel, { once: true });
  }), signal);
}
