import { describe, it, expect, vi } from "vitest";
import { createAIClient, apiBase, retrySeconds } from "../client";
import { FEATURES, validCapabilities, validOutput } from "../contracts";
import {
  caps,
  request,
  envelope,
  capabilityEnvelope,
  jsonResponse,
  optionsFor,
  outputs,
  requestId,
} from "./fixtures";
describe("typed client and strict validation", () => {
  it.each(FEATURES)(
    "validates %s and its evidence before accepting",
    async (feature) => {
      const fetcher = vi
          .fn()
          .mockResolvedValue(jsonResponse(envelope(feature))),
        client = createAIClient({ base: "https://backend.example", fetcher });
      const r = await client.generate(
        feature,
        { ...request, options: optionsFor(feature) },
        caps,
      );
      expect(r.feature).toBe(feature);
      expect(r.requestId).toBe(requestId);
      const [url, init] = fetcher.mock.calls[0];
      expect(url).toBe(`https://backend.example/api/ai/${feature}`);
      expect(init.credentials).toBe("omit");
      expect(init.redirect).toBe("error");
      expect(init.cache).toBe("no-store");
    },
  );
  it("validates capabilities, strict schema keys and invalid API configuration", async () => {
    expect(validCapabilities(caps)).toBe(true);
    expect(validCapabilities({ ...caps, features: [] })).toBe(false);
    expect(validCapabilities({ ...caps, apiKey: "never" })).toBe(false);
    const fetcher = vi
      .fn()
      .mockResolvedValue(jsonResponse(capabilityEnvelope()));
    expect(
      (await createAIClient({ base: "", fetcher }).capabilities()).model,
    ).toBe(caps.model);
    for (const value of [
      "javascript:x",
      "https://user:secret@example.com",
      "https://example.com/?key=x",
      "https://example.com/api",
    ])
      expect(() => apiBase(value)).toThrow("invalid");
    expect(apiBase("")).toBe("");
  });
  it("rejects malformed envelopes, wrong provider/model and invented evidence", async () => {
    for (const bad of [
      { ...envelope("summary"), data: { ...outputs.summary, extra: true } },
      {
        ...envelope("summary"),
        data: {
          ...outputs.summary,
          highlights: [{ text: "wrong", evidence: ["stats.fake"] }],
        },
      },
      {
        ...envelope("summary"),
        meta: { ...envelope("summary").meta, model: "other-model" },
      },
      { ...envelope("summary"), requestId: "unsafe-id" },
    ]) {
      await expect(
        createAIClient({
          fetcher: vi.fn().mockResolvedValue(jsonResponse(bad)),
        }).generate("summary", request, caps),
      ).rejects.toMatchObject({ code: "MALFORMED" });
    }
  });
  it("rejects unknown participants, duplicate profiles, excess items and excerpt references", () => {
    expect(
      validOutput(
        "participants",
        {
          ...outputs.participants,
          participants: [{ participantId: "p99", observations: [] }],
        },
        request,
      ),
    ).toBe(false);
    expect(
      validOutput(
        "participants",
        {
          ...outputs.participants,
          participants: [
            outputs.participants.participants[0],
            outputs.participants.participants[0],
          ],
        },
        request,
      ),
    ).toBe(false);
    expect(
      validOutput(
        "lore",
        {
          themes: [{ title: "x", description: "x", evidence: ["excerpts.e1"] }],
          limitations: ["x"],
        },
        { ...request, options: { maxThemes: 2 } },
      ),
    ).toBe(false);
    expect(
      validOutput(
        "awards",
        { ...outputs.awards, awards: Array(3).fill(outputs.awards.awards[0]) },
        { ...request, options: { count: 2 } },
      ),
    ).toBe(false);
  });
  it("does not reflect raw upstream errors and exposes safe retry/request metadata", async () => {
    const client = createAIClient({
      fetcher: vi.fn().mockResolvedValue(
        jsonResponse(
          {
            success: false,
            error: { code: "RATE_LIMITED", message: "SECRET_UPSTREAM" },
            requestId,
          },
          429,
          { "Retry-After": "8" },
        ),
      ),
    });
    await expect(
      client.generate("summary", request, caps),
    ).rejects.toMatchObject({ code: "RATE_LIMITED", requestId, retryAfter: 8 });
    await expect(client.generate("summary", request, caps)).rejects.not.toThrow(
      "SECRET_UPSTREAM",
    );
    expect(retrySeconds("nonsense")).toBeUndefined();
  });
  it("rejects HTML and oversized output without rendering it", async () => {
    await expect(
      createAIClient({
        fetcher: vi.fn().mockResolvedValue(
          new Response("<html>secret</html>", {
            headers: { "content-type": "text/html" },
          }),
        ),
      }).capabilities(),
    ).rejects.toMatchObject({ code: "MALFORMED" });
    await expect(
      createAIClient({
        fetcher: vi
          .fn()
          .mockResolvedValue(jsonResponse({ x: "a".repeat(140000) })),
      }).capabilities(),
    ).rejects.toMatchObject({ code: "MALFORMED" });
  });
  it("cancels and times out once with no retries", async () => {
    const fetcher = vi.fn(
      (_u: unknown, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) =>
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("abort", "AbortError")),
          ),
        ),
    );
    const controller = new AbortController(),
      client = createAIClient({
        fetcher: fetcher as typeof fetch,
        timeoutMs: 10,
      });
    const pending = client.capabilities(controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: "CANCELLED" });
    await expect(client.capabilities()).rejects.toMatchObject({
      code: "TIMEOUT",
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("blocks excerpt consent and absent consent before network access", async () => {
    const fetcher = vi.fn(),
      client = createAIClient({ fetcher });
    await expect(
      client.generate(
        "summary",
        { ...request, consent: { aiProcessing: true, shareExcerpts: true } },
        caps,
      ),
    ).rejects.toMatchObject({ code: "CONSENT_REQUIRED" });
    expect(fetcher).not.toHaveBeenCalled();
  });
});

it.each([
  "A photo album was shared.",
  "p3 left at midnight.",
  "There were 3 links.",
  "p1 contributed 40%.",
])(
  "rejects unsupported aggregate language at the client boundary: %s",
  (text) => {
    expect(
      validOutput(
        "summary",
        {
          ...outputs.summary,
          highlights: [{ text, evidence: ["stats.totalMessages"] }],
        },
        request,
      ),
    ).toBe(false);
  },
);
it("rejects legacy generation policy metadata and mismatched response policy versions", async () => {
  expect(validCapabilities({ ...caps, promptVersion: "1.1.2" })).toBe(false);
  const data = envelope("summary");
  data.meta.promptVersion = "1.1.2";
  await expect(
    createAIClient({
      fetcher: vi.fn().mockResolvedValue(jsonResponse(data)),
    }).generate("summary", request, caps),
  ).rejects.toMatchObject({ code: "MALFORMED" });
});

it('uses same-origin production requests even when a public development override is configured', async () => {
  vi.stubEnv('PROD', true);
  vi.stubEnv('VITE_API_BASE_URL', 'https://not-used.invalid');
  try {
    expect(apiBase()).toBe('');
    const fetcher = vi.fn().mockResolvedValue(jsonResponse(capabilityEnvelope()));
    await createAIClient({ fetcher }).capabilities();
    expect(fetcher.mock.calls[0][0]).toBe('/api/ai/capabilities');
  } finally { vi.unstubAllEnvs(); }
});
