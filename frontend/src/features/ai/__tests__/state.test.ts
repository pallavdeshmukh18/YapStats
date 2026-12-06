import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { useAppStore } from "../../../app/store";
import { prepare, useAIStore } from "../state";
import { FEATURES } from "../contracts";
import {
  caps,
  sample,
  envelope,
  capabilityEnvelope,
  jsonResponse,
  optionsFor,
} from "./fixtures";
const fetcher = vi.fn();
beforeEach(() => {
  useAppStore.getState().reset();
  useAIStore.setState({ capabilities: null });
  useAppStore.setState({ status: "ready", report: sample() });
  fetcher
    .mockReset()
    .mockImplementation(async (url: string) =>
      jsonResponse(
        url.endsWith("capabilities")
          ? capabilityEnvelope()
          : envelope(url.split("/").at(-1) as (typeof FEATURES)[number]),
      ),
    );
  vi.stubGlobal("fetch", fetcher);
});
afterEach(() => {
  useAIStore.getState().clear();
  vi.unstubAllGlobals();
});
it("does not request automatically, requires consent and excludes identifying/private content", async () => {
  expect(fetcher).not.toHaveBeenCalled();
  const p = prepare("summary");
  expect(p.status).toBe("ready");
  expect(JSON.stringify(p.status === "ready" ? p.request : {})).not.toMatch(
    /SECRET_TOPIC|private.invalid|Secret excerpt|Aster|Birch/,
  );
  await useAIStore.getState().check();
  await useAIStore.getState().generate("summary");
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(useAIStore.getState().entries.summary?.error?.code).toBe(
    "CONSENT_REQUIRED",
  );
});
it.each(FEATURES)(
  "stores %s only after explicit consent with anonymous mapping",
  async (feature) => {
    await useAIStore.getState().check();
    useAIStore.getState().allow(true);
    await useAIStore.getState().generate(feature, optionsFor(feature));
    expect(useAIStore.getState().entries[feature]?.status).toBe("success");
    expect(useAIStore.getState().consent).toBe(false);
    expect(
      Object.keys(useAIStore.getState().entries[feature]!.mapping!),
    ).toEqual(["p1", "p2"]);
    expect(fetcher).toHaveBeenCalledTimes(3);
  },
);
it("deduplicates in-flight requests and reuses cached results without new calls; regeneration requires renewed consent", async () => {
  await useAIStore.getState().check();
  useAIStore.getState().allow(true);
  const one = useAIStore.getState().generate("summary"),
    two = useAIStore.getState().generate("summary");
  await Promise.all([one, two]);
  expect(fetcher).toHaveBeenCalledTimes(3);
  await useAIStore.getState().generate("summary");
  expect(fetcher).toHaveBeenCalledTimes(3);
  expect(useAIStore.getState().entries.summary?.cached).toBe(true);
  await useAIStore.getState().generate("summary", undefined, true);
  expect(useAIStore.getState().entries.summary?.error?.code).toBe(
    "CONSENT_REQUIRED",
  );
  useAIStore.getState().allow(true);
  await useAIStore.getState().generate("summary", undefined, true);
  expect(fetcher).toHaveBeenCalledTimes(5);
});
it("bounds the cache, invalidates on report replacement, and clears on reset", async () => {
  await useAIStore.getState().check();
  for (let count = 1; count <= 10; count++) {
    useAIStore.getState().allow(true);
    await useAIStore.getState().generate("awards", { count });
  }
  expect(useAIStore.getState().cacheSize).toBe(8);
  useAppStore.setState({ report: sample() });
  expect(useAIStore.getState().cacheSize).toBe(0);
  expect(useAIStore.getState().entries).toEqual({});
  useAIStore.getState().allow(true);
  useAppStore.getState().reset();
  expect(useAIStore.getState().consent).toBe(false);
});
it("protects against stale completions even when fetch ignores abort; withdrawal cancels and clears", async () => {
  await useAIStore.getState().check();
  let resolve!: (r: Response) => void;
  fetcher.mockImplementation((url: string) =>
    url.endsWith("capabilities")
      ? Promise.resolve(jsonResponse(capabilityEnvelope()))
      : new Promise<Response>((r) => (resolve = r)),
  );
  useAIStore.getState().allow(true);
  const pending = useAIStore.getState().generate("summary");
  await vi.waitFor(() => expect(resolve).toBeDefined());
  useAIStore.getState().withdraw();
  resolve(jsonResponse(envelope("summary")));
  await pending;
  expect(useAIStore.getState().entries).toEqual({});
  expect(useAIStore.getState().cacheSize).toBe(0);
});
it("refuses generation after provider/model drift until re-reviewed", async () => {
  await useAIStore.getState().check();
  fetcher.mockResolvedValue(
    jsonResponse({
      ...capabilityEnvelope(),
      data: { ...caps, model: "different" },
    }),
  );
  useAIStore.getState().allow(true);
  await useAIStore.getState().generate("summary");
  expect(useAIStore.getState().entries.summary?.error?.code).toBe(
    "PROVIDER_CHANGED",
  );
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(useAIStore.getState().consent).toBe(false);
});
it("handles provider failures and cancellation without fabricated fallback", async () => {
  await useAIStore.getState().check();
  fetcher.mockImplementation(async (url: string) =>
    jsonResponse(
      url.endsWith("capabilities")
        ? capabilityEnvelope()
        : {
            success: false,
            error: { code: "AI_INVALID_OUTPUT" },
            requestId: "00000000-0000-4000-8000-000000000001",
          },
      url.endsWith("capabilities") ? 200 : 502,
    ),
  );
  useAIStore.getState().allow(true);
  await useAIStore.getState().generate("summary");
  expect(useAIStore.getState().entries.summary?.status).toBe("failure");
  expect(useAIStore.getState().entries.summary?.result).toBeUndefined();
});

it("cancels an in-flight request and discards late output", async () => {
  await useAIStore.getState().check();
  let resolve!: (value: Response) => void;
  fetcher.mockImplementation((url: string) =>
    url.endsWith("capabilities")
      ? Promise.resolve(jsonResponse(capabilityEnvelope()))
      : new Promise<Response>((r) => {
          resolve = r;
        }),
  );
  useAIStore.getState().allow(true);
  const pending = useAIStore.getState().generate("summary");
  await vi.waitFor(() => expect(resolve).toBeDefined());
  useAIStore.getState().cancel("summary");
  expect(useAIStore.getState().entries.summary?.status).toBe("cancelled");
  resolve(jsonResponse(envelope("summary")));
  await pending;
  expect(useAIStore.getState().entries.summary?.result).toBeUndefined();
});

it("honors backend Retry-After without automatic retries", async () => {
  await useAIStore.getState().check();
  fetcher.mockImplementation(async (url: string) =>
    url.endsWith("capabilities")
      ? jsonResponse(capabilityEnvelope())
      : jsonResponse(
          {
            success: false,
            error: { code: "RATE_LIMITED" },
            requestId: "00000000-0000-4000-8000-000000000001",
          },
          429,
          { "Retry-After": "30" },
        ),
  );
  useAIStore.getState().allow(true);
  await useAIStore.getState().generate("summary");
  expect(useAIStore.getState().entries.summary?.error?.retryAfter).toBe(30);
  expect(fetcher).toHaveBeenCalledTimes(3);
  useAIStore.getState().allow(true);
  await useAIStore.getState().generate("summary");
  expect(fetcher).toHaveBeenCalledTimes(3);
});

it("refuses a disabled feature before using cached results or sending any request", async () => {
  await useAIStore.getState().check();
  useAIStore.getState().allow(true);
  await useAIStore.getState().generate("summary");
  const before = fetcher.mock.calls.length;
  useAIStore.setState({
    capabilities: {
      ...caps,
      features: caps.features.map((f) => ({
        ...f,
        enabled: f.id !== "summary",
      })),
    },
  });
  useAIStore.getState().allow(true);
  await useAIStore.getState().generate("summary");
  expect(useAIStore.getState().entries.summary?.error?.code).toBe(
    "AI_FEATURE_DISABLED",
  );
  expect(fetcher).toHaveBeenCalledTimes(before);
  expect(useAIStore.getState().consent).toBe(false);
});
it("honors a feature disabled during preflight without POSTing its payload", async () => {
  await useAIStore.getState().check();
  fetcher.mockResolvedValue(
    jsonResponse({
      ...capabilityEnvelope(),
      data: {
        ...caps,
        features: caps.features.map((f) => ({ ...f, enabled: false })),
      },
    }),
  );
  useAIStore.getState().allow(true);
  await useAIStore.getState().generate("summary");
  expect(useAIStore.getState().entries.summary?.error?.code).toBe(
    "AI_FEATURE_DISABLED",
  );
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it("requires renewed review when the generation policy changes during preflight", async () => {
  await useAIStore.getState().check();
  fetcher.mockResolvedValue(
    jsonResponse({
      ...capabilityEnvelope(),
      data: { ...caps, promptVersion: "1.1.2" },
    }),
  );
  useAIStore.getState().allow(true);
  await useAIStore.getState().generate("summary");
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(useAIStore.getState().entries.summary?.result).toBeUndefined();
  expect(useAIStore.getState().consent).toBe(false);
});
