import { createElement, Profiler } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { AppRoutes } from "../src/App";
import "../src/index.css";
import { useAppStore } from "../src/app/store";
import { DEFAULT_PARSER_OPTIONS } from "../src/features/chat/constants";
import { zipSync } from "fflate";
const status = document.getElementById("status")!,
  output = document.getElementById("results")!,
  frame = document.getElementById("preview") as HTMLIFrameElement;
const rows: unknown[] = [];
function log(value: unknown) {
  rows.push(value);
  output.replaceChildren(
    ...rows.map((row) => {
      const element = document.createElement("pre");
      element.textContent = JSON.stringify(row);
      return element;
    }),
  );
}
const waitFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
async function generate(n: number) {
  const lines: string[] = [];
  for (let i = 0; i < n; i++) {
    const date = new Date(Date.UTC(2026, 1, 17) + i * 1000),
      hour = date.getUTCHours();
    lines.push(
      `[${String(date.getUTCDate()).padStart(2, "0")}/${String(date.getUTCMonth() + 1).padStart(2, "0")}/26, ${hour % 12 || 12}:${String(date.getUTCMinutes()).padStart(2, "0")}:${String(date.getUTCSeconds()).padStart(2, "0")}\u202f${hour < 12 ? "AM" : "PM"}] ${i % 2 ? "Aster" : "Birch"}: Synthetic message ${i}.`,
    );
    if (i % 5000 === 0) await waitFrame();
  }
  return new TextEncoder().encode(lines.join("\n"));
}
function overflow() {
  const d = frame.contentDocument;
  return d
    ? {
        viewport: frame.contentWindow!.innerWidth,
        scrollWidth: d.documentElement.scrollWidth,
        overflow:
          d.documentElement.scrollWidth > frame.contentWindow!.innerWidth,
      }
    : null;
}
document.getElementById("layout")!.onclick = () => {
  const doc = frame.contentDocument!;
  log({
    bounds: overflow(),
    offenders: [...doc.querySelectorAll("*")]
      .map((e) => ({
        element: e.tagName + "." + e.className,
        right: Math.round(e.getBoundingClientRect().right),
        width: Math.round(e.getBoundingClientRect().width),
      }))
      .filter((e) => e.right > frame.contentWindow!.innerWidth + 1)
      .slice(0, 20),
  });
};
for (const [id, width] of [
  ["phone", 390],
  ["tablet", 768],
  ["desktop", 1280],
] as const)
  document.getElementById(id)!.onclick = () => {
    frame.style.width = width + "px";
    requestAnimationFrame(() => {
      status.textContent = JSON.stringify(overflow());
    });
  };
document.getElementById("import")!.onclick = () => {
  frame.src = "/import";
};
document.getElementById("home")!.onclick = () => {
  frame.src = "/";
};
frame.onload = () => {
  status.textContent = "Preview: " + JSON.stringify(overflow());
};
document.getElementById("profile")!.onclick = async () => {
  const button = document.getElementById("profile") as HTMLButtonElement;
  button.disabled = true;
  rows.length = 0;
  try {
    for (const n of [10000, 100000, 500000]) {
      status.textContent = `Generating ${n.toLocaleString()} fictional messages…`;
      const bytes = await generate(n),
        store = useAppStore.getState();
      store.chooseSource({
        name: "synthetic-browser.txt",
        size: bytes.length,
        input: new File([bytes], "synthetic-browser.txt", {
          type: "text/plain",
        }),
        demo: true,
      });
      useAppStore.setState({
        options: {
          parser: {
            ...DEFAULT_PARSER_OPTIONS,
            dateConvention: "DMY",
            twoDigitYear: { mode: "confirmed-century", century: 2000 },
            conversationType: { mode: "confirmed", value: "personal" },
          },
        },
      });
      let frames = 0,
        maxFrameGap = 0,
        last = performance.now(),
        active = true;
      const tick = (time: number) => {
        if (!active) return;
        frames++;
        maxFrameGap = Math.max(maxFrameGap, time - last);
        last = time;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      const tasks: number[] = [];
      const observer = new PerformanceObserver((list) =>
        tasks.push(...list.getEntries().map((e) => e.duration)),
      );
      if (PerformanceObserver.supportedEntryTypes.includes("longtask"))
        observer.observe({ type: "longtask" });
      const before = (
        performance as Performance & { memory?: { usedJSHeapSize: number } }
      ).memory?.usedJSHeapSize;
      status.textContent = `Processing ${n.toLocaleString()} synthetic messages in the real module worker…`;
      const start = performance.now();
      await store.run();
      const elapsedMs = performance.now() - start;
      await waitFrame();
      active = false;
      observer.disconnect();
      const state = useAppStore.getState(),
        after = (
          performance as Performance & { memory?: { usedJSHeapSize: number } }
        ).memory?.usedJSHeapSize;
      // Render the real overview in this browser realm with the synthetic report in the actual store.
      const renderStart = performance.now(),
        mount = document.createElement("div");
      mount.style.cssText =
        "position:relative;isolation:isolate;height:900px;overflow:auto;border:1px solid #555";
      document.body.append(mount);
      const root = createRoot(mount);
      let renderDuration = 0,
        commits = 0;
      root.render(
        createElement(
          Profiler,
          {
            id: "Overview",
            onRender: (_id, _phase, duration) => {
              renderDuration += duration;
              commits++;
            },
          },
          createElement(
            MemoryRouter,
            { initialEntries: ["/app/dashboard"] },
            createElement(AppRoutes),
          ),
        ),
      );
      for (let i = 0; i < 3; i++) await waitFrame();
      const renderMs = performance.now() - renderStart;
      root.unmount();
      mount.remove();
      log({
        messages: n,
        status: state.status,
        authored: state.report?.overview.totalMessages,
        elapsedMs: Math.round(elapsedMs),
        animationFrames: frames,
        maximumFrameGapMs: Math.round(maxFrameGap),
        mainThreadLongTasks: tasks.length,
        maximumLongTaskMs: tasks.length ? Math.round(Math.max(...tasks)) : 0,
        mainRealmHeapBeforeMiB: before ? Math.round(before / 1048576) : null,
        mainRealmHeapAfterMiB: after ? Math.round(after / 1048576) : null,
        overviewRenderAndThreeFramesMs: Math.round(renderMs),
        reactRenderMs: Number(renderDuration.toFixed(2)),
        reactCommits: commits,
        responsive: overflow(),
      });
      useAppStore.getState().reset();
      if (n === 10000) {
        const zip = zipSync({ "first.txt": bytes, "second.txt": bytes });
        store.chooseSource({
          name: "synthetic-selection.zip",
          size: zip.length,
          input: { name: "synthetic-selection.zip", bytes: zip },
          demo: true,
        });
        await store.run();
        log({
          archiveSelection: useAppStore.getState().status,
          candidates: useAppStore.getState().candidates.length,
        });
        store.reset();
      }
    }
    const bytes = await generate(100000),
      store = useAppStore.getState();
    store.chooseSource({
      name: "synthetic-cancel.txt",
      size: bytes.length,
      input: { name: "synthetic-cancel.txt", bytes },
      demo: true,
    });
    useAppStore.setState({
      options: {
        parser: {
          ...DEFAULT_PARSER_OPTIONS,
          dateConvention: "DMY",
          twoDigitYear: { mode: "confirmed-century", century: 2000 },
        },
      },
    });
    const job = store.run();
    const start = performance.now();
    store.cancel();
    await job;
    log({
      cancellation: useAppStore.getState().status,
      elapsedMs: Math.round(performance.now() - start),
    });
    store.reset();
    log({
      browser: navigator.userAgent,
      localStorageEntries: localStorage.length,
      sessionStorageEntries: sessionStorage.length,
      cookies: document.cookie ? "present" : "empty",
      networkResources: performance
        .getEntriesByType("resource")
        .filter((e) => !e.name.startsWith(location.origin)).length,
    });
    status.textContent =
      "Complete. All measurements use synthetic data; main-realm heap excludes worker heap.";
  } catch {
    status.textContent = "QA failed. Inspect the local development tools.";
  } finally {
    button.disabled = false;
  }
};
