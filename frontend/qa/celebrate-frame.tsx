import { Profiler } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { AppRoutes } from "../src/App";
import { useAppStore } from "../src/app/store";
import type { AnalyticsReport } from "../src/features/analytics/types";
import "../src/index.css";
const root = createRoot(document.getElementById("root")!);
let sequence = 0;
window.addEventListener("message", async (e) => {
  if (
    e.source !== parent ||
    e.origin !== location.origin ||
    e.data?.type !== "synthetic-phase5"
  )
    return;
  const { report, route } = e.data as {
    report: AnalyticsReport;
    route: string;
  };
  if (!report || !["awards", "wrapped", "cards"].includes(route)) return;
  useAppStore.getState().reset();
  useAppStore.setState({
    status: "ready",
    report,
    participantDisplay: {
      [report.participants[0]?.participantId]: "Synthetic मित्र 👩🏽‍💻 alias",
    },
  });
  let renderMs = 0,
    commits = 0;
  const own = ++sequence,
    start = performance.now();
  root.render(
    <MemoryRouter key={own} initialEntries={[`/app/${route}`]}>
      <Profiler
        id="Phase5"
        onRender={(_i, _p, d) => {
          renderMs += d;
          commits++;
          if (document.querySelector(".story-overlay"))
            requestAnimationFrame(() =>
              parent.postMessage(
                {
                  type: "phase5-story-commit",
                  durationMs: Math.round(d * 100) / 100,
                  viewport: innerWidth,
                  scrollWidth: document.documentElement.scrollWidth,
                  storyScrollWidth:
                    document.querySelector(".story-overlay")?.scrollWidth,
                },
                location.origin,
              ),
            );
        }}
      >
        <AppRoutes />
      </Profiler>
    </MemoryRouter>,
  );
  for (let i = 0; i < 100; i++) {
    await new Promise((resolve) => setTimeout(resolve, 30));
    if (own !== sequence) return;
    if (
      document.getElementById("route-heading") &&
      (route !== "cards" || document.querySelector(".card-preview img"))
    )
      break;
  }
  parent.postMessage(
    {
      type: "phase5-rendered",
      route,
      viewport: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      renderMs: Math.round(renderMs * 100) / 100,
      commits,
      elapsedMs: Math.round(performance.now() - start),
      nodes: document.querySelectorAll("*").length,
    },
    location.origin,
  );
});
