import { Profiler } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { AppRoutes } from "../src/App";
import { useAppStore } from "../src/app/store";
import { FEATURES } from "../src/features/ai/contracts";
import type { AIFeature } from "../src/features/analytics/ai-payload";
import "../src/index.css";
// Dev-only fixture creation. Never imports private data or installs a production fetch interceptor.
import {
  reportSample,
  reportOutput,
  outputs,
  caps,
  requestId,
} from "../src/features/ai/__tests__/fixtures";
const report = reportSample();
useAppStore.setState({
  status: "ready",
  report,
  participantDisplay: {
    [report.participants[0].participantId]: "Synthetic मित्र alias",
  },
});
let disableSummary = false;
let requests = 0,
  posts = 0,
  renderMs = 0,
  maxCommitMs = 0,
  commits = 0,
  latest: unknown = null;
window.fetch = async (input, init) => {
  const url = String(input);
  if (!url.startsWith("/api/ai/")) throw new Error("Unexpected QA request");
  requests++;
  const feature = url.split("/").at(-1) as AIFeature;
  let body: unknown;
  if ((feature as string) === "capabilities") {
    body = {
      success: true,
      requestId,
      data: {
        ...caps,
        features: caps.features.map((f) => ({
          ...f,
          enabled: !(disableSummary && f.id === "summary"),
        })),
        provider: "mock",
        model: "mock-v1",
        externalProcessing: false,
        providers: caps.providers.map((p) => ({
          ...p,
          selected: p.id === "mock",
        })),
      },
    };
  } else {
    if (!FEATURES.includes(feature)) throw Error("Unexpected feature");
    posts++;
    latest = JSON.parse(String(init?.body));
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, 600);
      init?.signal?.addEventListener(
        "abort",
        () => {
          clearTimeout(timer);
          reject(new DOMException("cancelled", "AbortError"));
        },
        { once: true },
      );
    });
    body = {
      success: true,
      requestId,
      data: {
        ...(feature === "roast" && (latest as { options: { format?: string } }).options.format === "report" ? reportOutput(latest as Parameters<typeof reportOutput>[0]) : outputs[feature]),
        limitations: [
          "Synthetic mocked browser output. No external AI was called.",
        ],
      },
      meta: {
        version: "1.0",
        feature,
        provider: "mock",
        model: "mock-v1",
        mock: true,
        promptVersion: "2.1.6",
      },
    };
  }
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json", "X-Request-Id": requestId },
  });
};
createRoot(document.getElementById("root")!).render(
  <MemoryRouter initialEntries={["/app/ai"]}>
    <Profiler
      id="YapAI"
      onRender={(_id, _phase, ms) => {
        renderMs += ms;
        maxCommitMs = Math.max(maxCommitMs, ms);
        commits++;
      }}
    >
      <AppRoutes />
    </Profiler>
  </MemoryRouter>,
);
window.addEventListener("message", (event) => {
  if (
    event.source !== parent ||
    event.origin !== location.origin ||
    event.data?.type !== "inspect-synthetic-ai"
  )
    return;
  parent.postMessage(
    {
      type: "synthetic-ai-measurement",
      viewport: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      requests,
      posts,
      renderMs: Math.round(renderMs * 100) / 100,
      maxCommitMs: Math.round(maxCommitMs * 100) / 100,
      commits,
      nodes: document.querySelectorAll("*").length,
      latestRequestContainsPrivateFixtureText:
        /SECRET_TOPIC|private.invalid|Secret excerpt|Synthetic मित्र alias/u.test(
          JSON.stringify(latest),
        ),
      localStorage: localStorage.length,
      sessionStorage: sessionStorage.length,
      cookiesEmpty: !document.cookie,
      externalResources: performance
        .getEntriesByType("resource")
        .filter((r) => new URL(r.name).origin !== location.origin).length,
    },
    location.origin,
  );
});

window.addEventListener("message", (event) => {
  if (
    event.source === parent &&
    event.origin === location.origin &&
    event.data?.type === "disable-synthetic-summary"
  )
    disableSummary = true;
});
