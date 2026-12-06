import type { AIFeature, AIRequest } from "../analytics/ai-payload";
import {
  isObject,
  validCapabilities,
  validEnvelope,
  validRequestId,
} from "./contracts";
import type { AIResponse, Capabilities } from "./contracts";
const messages: Record<string, string> = {
  NETWORK:
    "The backend could not be reached. Deterministic analytics still work.",
  CONFIG:
    "The API base URL is invalid. Configure a backend origin without credentials, query or fragment.",
  MALFORMED:
    "The response failed schema or evidence validation. No result was accepted.",
  TIMEOUT: "The request timed out. No automatic retry was made.",
  CANCELLED: "Request cancelled. Already transmitted data cannot be recalled.",
  PROVIDER_CHANGED:
    "The provider, model or generation policy changed. Check availability and review consent again.",
  CONSENT_REQUIRED: "Explicit consent is required.",
  RATE_LIMITED: "The request limit was reached. Wait before trying again.",
  AI_FEATURE_DISABLED:
    "This AI feature is disabled by the release configuration. Your deterministic analytics remain available.",
  AI_NOT_CONFIGURED: "AI is not configured on the backend.",
  AI_BUSY: "The provider is busy. Try again when ready.",
  AI_UNAVAILABLE: "The provider is temporarily unavailable.",
  AI_REJECTED: "The provider could not process this request.",
  AI_INVALID_OUTPUT:
    "The provider output failed strict schema or evidence validation.",
  AI_TIMEOUT: "The provider exceeded its deadline.",
  PAYLOAD_TOO_LARGE: "This aggregate payload exceeds the backend limits.",
  SERVICE_DRAINING: "The backend is shutting down.",
  REQUEST_CANCELLED: "The backend cancelled the request.",
  INVALID_REQUEST: "The request was rejected by the backend.",
  ORIGIN_NOT_ALLOWED: "This frontend origin is not allowed by the backend.",
  HTTP: "The backend returned an unexpected response.",
};
export class AIClientError extends Error {
  code: string;
  requestId?: string;
  retryAfter?: number;
  constructor(code: string, requestId?: string, retryAfter?: number) {
    super(messages[code] ?? messages.HTTP);
    this.name = "AIClientError";
    this.code = code;
    this.requestId = requestId;
    this.retryAfter = retryAfter;
  }
}
export function apiBase(
  value = import.meta.env.PROD ? "" : import.meta.env.VITE_API_BASE_URL ?? "",
): string {
  if (!value) return "";
  try {
    const u = new URL(value);
    if (
      !["http:", "https:"].includes(u.protocol) ||
      u.username ||
      u.password ||
      u.search ||
      u.hash ||
      u.pathname !== "/"
    )
      throw Error();
    return u.origin;
  } catch {
    throw new AIClientError("CONFIG");
  }
}
export function retrySeconds(value: string | null): number | undefined {
  if (!value) return;
  const n = /^\d+(?:\.\d+)?$/u.test(value)
    ? Number(value)
    : Math.max(0, (Date.parse(value) - Date.now()) / 1000);
  return Number.isFinite(n) ? Math.min(86400, Math.ceil(n)) : undefined;
}
async function readBounded(response: Response, signal: AbortSignal) {
  if (!response.body) throw new AIClientError("MALFORMED");
  const reader = response.body.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      if (signal.aborted) throw Error("abort");
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 131072) throw new AIClientError("MALFORMED");
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes),
    ) as unknown;
  } finally {
    await reader.cancel().catch(() => {});
  }
}
export function createAIClient({
  base = apiBase(),
  fetcher = fetch,
  timeoutMs = 22000,
}: { base?: string; fetcher?: typeof fetch; timeoutMs?: number } = {}) {
  base = apiBase(base);
  async function call(path: string, request?: AIRequest, signal?: AbortSignal) {
    const controller = new AbortController();
    let timeout = false;
    const cancel = () => controller.abort();
    if (signal?.aborted) throw new AIClientError("CANCELLED");
    signal?.addEventListener("abort", cancel, { once: true });
    const timer = setTimeout(() => {
        timeout = true;
        controller.abort();
      }, timeoutMs),
      start = performance.now();
    let requestId: string | undefined;
    let received = false;
    try {
      const response = await fetcher(`${base}/api/ai/${path}`, {
        method: request ? "POST" : "GET",
        headers: request ? { "Content-Type": "application/json" } : undefined,
        body: request ? JSON.stringify(request) : undefined,
        signal: controller.signal,
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        referrerPolicy: "no-referrer",
      });
      received = true;
      const header = response.headers.get("X-Request-Id");
      if (validRequestId(header)) requestId = header;
      if (
        !response.headers
          .get("content-type")
          ?.toLowerCase()
          .includes("application/json")
      )
        throw new AIClientError("MALFORMED", requestId);
      const body = await readBounded(response, controller.signal);
      if (isObject(body) && validRequestId(body.requestId))
        requestId = body.requestId;
      if (!response.ok) {
        const code =
          isObject(body) &&
          isObject(body.error) &&
          typeof body.error.code === "string" &&
          Object.hasOwn(messages, body.error.code)
            ? body.error.code
            : response.status === 429
              ? "RATE_LIMITED"
              : "HTTP";
        throw new AIClientError(
          code,
          requestId,
          retrySeconds(response.headers.get("Retry-After")),
        );
      }
      return {
        body,
        requestId,
        latencyMs: Math.round(performance.now() - start),
        rateLimit: response.headers.get("RateLimit")?.slice(0, 200) ?? null,
      };
    } catch (error) {
      if (controller.signal.aborted)
        throw new AIClientError(timeout ? "TIMEOUT" : "CANCELLED", requestId);
      if (error instanceof AIClientError) throw error;
      if (
        error instanceof SyntaxError ||
        (error instanceof TypeError && received)
      )
        throw new AIClientError("MALFORMED", requestId);
      throw new AIClientError("NETWORK", requestId);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    }
  }
  return {
    async capabilities(signal?: AbortSignal): Promise<Capabilities> {
      const { body } = await call("capabilities", undefined, signal);
      if (
        !isObject(body) ||
        Object.keys(body).length !== 3 ||
        body.success !== true ||
        !validRequestId(body.requestId) ||
        !validCapabilities(body.data)
      )
        throw new AIClientError("MALFORMED");
      return body.data;
    },
    async generate(
      feature: AIFeature,
      request: AIRequest,
      caps: Capabilities,
      signal?: AbortSignal,
    ): Promise<AIResponse> {
      const report = feature === "roast" && (request.options as { format?: string }).format === "report";
      if (
        request.consent.aiProcessing !== true ||
        typeof request.consent.shareExcerpts !== "boolean" ||
        (request.consent.shareExcerpts && !report) ||
        (request.conversation.excerpts.length > 0 && (!report || request.consent.shareExcerpts !== true))
      )
        throw new AIClientError("CONSENT_REQUIRED");
      const result = await call(feature, request, signal);
      if (!validEnvelope(result.body, feature, request, caps))
        throw new AIClientError("MALFORMED", result.requestId);
      const body = result.body as {
        data: unknown;
        meta: unknown;
        requestId: string;
      };
      return {
        ...body,
        feature,
        latencyMs: result.latencyMs,
        rateLimit: result.rateLimit,
      } as AIResponse;
    },
  };
}
