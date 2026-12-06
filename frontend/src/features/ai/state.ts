import { create } from "zustand";
import { useAppStore } from "../../app/store";
import { redactExcerpt } from "./excerpts";
import { createAIPayload } from "../analytics/ai-payload";
import type {
  AIFeature,
  FeatureOptions,
  AIAdapterResult,
  AIExcerpt,
} from "../analytics/ai-payload";
import type { AIResponse, Capabilities } from "./contracts";
import { AIClientError, createAIClient } from "./client";
export type Prepared = Extract<AIAdapterResult, { status: "ready" }>;
export interface Entry {
  status: "idle" | "loading" | "success" | "failure" | "cancelled";
  result?: AIResponse;
  error?: {
    code: string;
    message: string;
    requestId?: string;
    retryAfter?: number;
    retryAt?: number;
  };
  cached?: boolean;
  mapping?: Readonly<Record<string, string>>;
  payload?: Prepared["request"];
}
interface AIState {
  capabilities: Capabilities | null;
  checking: boolean;
  connectionError: string | null;
  consent: boolean;
  excerpts: readonly AIExcerpt[];
  shareExcerpts: boolean;
  editExcerpts: (excerpts: readonly AIExcerpt[]) => void;
  allowExcerpts: (value: boolean) => void;
  entries: Partial<Record<AIFeature, Entry>>;
  cacheSize: number;
  check: () => Promise<void>;
  allow: (value: boolean) => void;
  generate: (
    feature: AIFeature,
    options?: FeatureOptions[AIFeature],
    regenerate?: boolean,
  ) => Promise<void>;
  cancel: (feature?: AIFeature) => void;
  clear: () => void;
  withdraw: () => void;
}
export function prepare(
  feature: AIFeature,
  options?: FeatureOptions[AIFeature],
  report = useAppStore.getState().report,
  excerpts: readonly AIExcerpt[] = [],
  shareExcerpts = false,
): AIAdapterResult {
  if (!report) return { status: "failure", code: "INVALID_REPORT" };
  const include = feature === "roast" && (options as { format?: string } | undefined)?.format === "report" && shareExcerpts;
  const mapping = Object.fromEntries(report.participants.map((p, i) => [p.participantId, `p${i + 1}`]));
  return createAIPayload(
    report,
    feature,
    { aiProcessing: true, shareExcerpts: include },
    { options, excerpts: include ? excerpts.map(e => ({ ...e, text: redactExcerpt(e.text, useAppStore.getState().participantDisplay, mapping) })) : [] },
  );
}
let generation = 0,
  active: {
    feature: AIFeature;
    key: string;
    controller: AbortController;
    promise: Promise<void>;
  } | null = null,
  checkingController: AbortController | null = null;
const cache = new Map<string, Entry>();
const release = (controller: AbortController) => {
  if (active?.controller === controller) active = null;
};
const stop = () => {
  generation++;
  active?.controller.abort();
  active = null;
  checkingController?.abort();
  checkingController = null;
};
export const useAIStore = create<AIState>((set, get) => ({
  capabilities: null,
  checking: false,
  connectionError: null,
  consent: false,
  excerpts: [],
  shareExcerpts: false,
  editExcerpts(excerpts) {
    get().clear();
    set({ excerpts: excerpts.map(e => ({ ...e })), shareExcerpts: false });
  },
  allowExcerpts(shareExcerpts) {
    const excerpts = get().excerpts;
    get().clear();
    set({ excerpts, shareExcerpts });
  },
  entries: {},
  cacheSize: 0,
  async check() {
    if (get().checking) return;
    const controller = new AbortController();
    checkingController = controller;
    set({ checking: true, connectionError: null, consent: false, shareExcerpts: false });
    try {
      const caps = await createAIClient().capabilities(controller.signal);
      if (controller.signal.aborted) return;
      set({ capabilities: caps });
    } catch (error) {
      if (!controller.signal.aborted)
        set({
          capabilities: null,
          connectionError:
            error instanceof AIClientError
              ? error.message
              : "The backend could not be checked.",
        });
    } finally {
      if (checkingController === controller) {
        checkingController = null;
        set({ checking: false });
      }
    }
  },
  allow(consent) {
    set({ consent });
  },
  generate(feature, options, regenerate = false) {
    const caps = get().capabilities,
      prepared = prepare(feature, options, useAppStore.getState().report, get().excerpts, feature === "roast" && get().shareExcerpts),
      report = useAppStore.getState().report;
    if (!caps || !report || prepared.status !== "ready") {
      set((s) => ({
        entries: {
          ...s.entries,
          [feature]: {
            status: "failure",
            error: {
              code: "PAYLOAD",
              message:
                "This report cannot be sent under the existing aggregate contract (1–100 labels). Import a supported report.",
            },
          },
        },
      }));
      return Promise.resolve();
    }
    if (!caps.features.find((f) => f.id === feature)?.enabled) {
      set((s) => ({
        consent: false,
        entries: {
          ...s.entries,
          [feature]: {
            status: "failure",
            error: {
              code: "AI_FEATURE_DISABLED",
              message:
                "This AI feature is disabled by the release configuration.",
            },
          },
        },
      }));
      return Promise.resolve();
    }
    if ((get().entries[feature]?.error?.retryAt ?? 0) > Date.now())
      return Promise.resolve();
    const key = JSON.stringify([
      report.conversationId,
      feature,
      caps.provider,
      caps.model,
      caps.promptVersion,
      prepared.request,
    ]);
    if (active?.key === key) return active.promise;
    if (active) {
      set((s) => ({
        entries: {
          ...s.entries,
          [feature]: {
            status: "failure",
            error: {
              code: "BUSY",
              message:
                "Another AI request is in flight. Finish or cancel it before generating another feature.",
            },
          },
        },
      }));
      return Promise.resolve();
    }
    if (!regenerate && cache.has(key)) {
      const entry = cache.get(key)!;
      cache.delete(key);
      cache.set(key, entry);
      set((s) => ({
        entries: { ...s.entries, [feature]: { ...entry, cached: true } },
        consent: false,
      }));
      return Promise.resolve();
    }
    if (!get().consent) {
      set((s) => ({
        entries: {
          ...s.entries,
          [feature]: {
            status: "failure",
            error: {
              code: "CONSENT_REQUIRED",
              message:
                "Review the payload and explicitly consent before generating.",
            },
          },
        },
      }));
      return Promise.resolve();
    }
    const controller = new AbortController(),
      token = generation;
    set((s) => ({
      consent: false,
      entries: { ...s.entries, [feature]: { status: "loading" } },
    }));
    const promise = (async () => {
      try {
        const client = createAIClient(),
          current = await client.capabilities(controller.signal);
        if (controller.signal.aborted) return;
        if (
          current.provider !== caps.provider ||
          current.model !== caps.model ||
          current.promptVersion !== caps.promptVersion
        ) {
          set({ capabilities: current });
          throw new AIClientError("PROVIDER_CHANGED");
        }
        set({ capabilities: current });
        if (current.status !== "configured")
          throw new AIClientError("AI_NOT_CONFIGURED");
        if (!current.features.find((f) => f.id === feature)?.enabled)
          throw new AIClientError("AI_FEATURE_DISABLED");
        if (prepared.byteLength > current.limits.bodyBytes)
          throw new AIClientError("PAYLOAD_TOO_LARGE");
        const result = await client.generate(
          feature,
          prepared.request,
          current,
          controller.signal,
        );
        if (
          token !== generation ||
          controller.signal.aborted ||
          useAppStore.getState().report !== report
        )
          return;
        const entry: Entry = {
          status: "success",
          result,
          mapping: prepared.localParticipantMap,
          payload: prepared.request,
        };
        cache.delete(key);
        cache.set(key, entry);
        while (cache.size > 8) cache.delete(cache.keys().next().value!);
        set((s) => ({
          entries: { ...s.entries, [feature]: entry },
          cacheSize: cache.size,
        }));
      } catch (error) {
        if (token !== generation || controller.signal.aborted) return;
        const e =
          error instanceof AIClientError ? error : new AIClientError("NETWORK");
        set((s) => ({
          entries: {
            ...s.entries,
            [feature]: {
              status: e.code === "CANCELLED" ? "cancelled" : "failure",
              error: {
                code: e.code,
                message: e.message,
                requestId: e.requestId,
                retryAfter: e.retryAfter,
                retryAt: e.retryAfter
                  ? Date.now() + e.retryAfter * 1000
                  : undefined,
              },
            },
          },
        }));
      } finally {
        release(controller);
      }
    })();
    active = { feature, key, controller, promise };
    return promise;
  },
  cancel(feature) {
    if (active && (!feature || active.feature === feature)) {
      const f = active.feature;
      stop();
      set((s) => ({
        checking: false,
        consent: false,
        entries: {
          ...s.entries,
          [f]: {
            status: "cancelled",
            error: {
              code: "CANCELLED",
              message:
                "Cancelled locally. Data already sent cannot be recalled.",
            },
          },
        },
      }));
    }
  },
  clear() {
    stop();
    cache.clear();
    set({ entries: {}, cacheSize: 0, consent: false, checking: false, excerpts: [], shareExcerpts: false });
  },
  withdraw() {
    get().clear();
  },
}));
// A report snapshot change includes reimport, reset and worker recalculation. Never reuse old consent/results.
useAppStore.subscribe((state, previous) => {
  if (state.report !== previous.report || state.source !== previous.source) {
    useAIStore.getState().clear();
  }
});
