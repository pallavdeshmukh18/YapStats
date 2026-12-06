import { useAppStore } from "../src/app/store";
import { DEFAULT_PARSER_OPTIONS } from "../src/features/chat/constants";
import {
  cardContent,
  defaultSettings,
  TEMPLATES,
} from "../src/features/celebrate/cards";
import { renderCard, downloadCard } from "../src/features/celebrate/export";
import "../src/index.css";
const out = document.getElementById("output")!,
  frame = document.getElementById("frame") as HTMLIFrameElement,
  route = document.getElementById("route") as HTMLSelectElement;
const previewUrls: string[] = [];
const log = (v: unknown) => {
  const p = document.createElement("pre");
  p.textContent = JSON.stringify(v);
  out.append(p);
};
function show() {
  const report = useAppStore.getState().report;
  if (report)
    frame.contentWindow?.postMessage(
      { type: "synthetic-phase5", report, route: route.value },
      location.origin,
    );
}
async function profile(n: number, people: number) {
  out.textContent = "Generating fictional source…";
  const lines = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(
        Date.UTC(2026, 0, 17) + i * 1800000 + Math.floor(i / 100) * 86400000,
      ),
      body =
        i % 11 === 0
          ? "image omitted"
          : `Synthetic नमस्ते 世界 topic${i % 37} 👩🏽‍💻 ${i % 7 === 0 ? "https://example.com/fictional" : ""}`;
    lines.push(
      `[${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${String(d.getUTCFullYear()).slice(-2)}, ${d.getUTCHours() % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")}:00\u202f${d.getUTCHours() < 12 ? "AM" : "PM"}] QA Person ${Math.floor(i / 3) % people}: ${body}`,
    );
    if (i % 5000 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  const file = new File([lines.join("\n")], "synthetic-phase5.txt", {
      type: "text/plain",
    }),
    s = useAppStore.getState();
  s.chooseSource({ name: file.name, size: file.size, input: file, demo: true });
  useAppStore.setState({
    options: {
      parser: {
        ...DEFAULT_PARSER_OPTIONS,
        dateConvention: "DMY",
        twoDigitYear: { mode: "confirmed-century", century: 2000 },
        conversationType: {
          mode: "confirmed",
          value: people === 2 ? "personal" : "group",
        },
      },
    },
  });
  const start = performance.now();
  await s.run();
  log({
    messages: n,
    people,
    status: useAppStore.getState().status,
    workerMs: Math.round(performance.now() - start),
    notices: useAppStore.getState().notices,
  });
  show();
}
document.getElementById("personal")!.onclick = () => void profile(10000, 2);
document.getElementById("group")!.onclick = () => void profile(100000, 500);
route.onchange = show;
for (const [id, width] of [
  ["desktop", 1280],
  ["phone", 390],
] as const)
  document.getElementById(id)!.onclick = () => {
    frame.style.width = `${width}px`;
    show();
  };
window.addEventListener("message", (e) => {
  if (
    e.source === frame.contentWindow &&
    e.origin === location.origin &&
    ["phase5-rendered", "phase5-story-commit"].includes(e.data?.type)
  )
    log(e.data);
});
document.getElementById("exports")!.onclick = async () => {
  const r = useAppStore.getState().report;
  if (!r) return;
  const images = document.getElementById("images")!;
  images.replaceChildren();
  previewUrls.splice(0).forEach((url) => URL.revokeObjectURL(url));
  for (const template of TEMPLATES) {
    for (const ratio of ["story", "square"] as const) {
      const s = {
          ...defaultSettings(r),
          template,
          ratio,
          theme:
            template === "emoji"
              ? ("purple" as const)
              : template === "wrapped"
                ? ("dark" as const)
                : ("lime" as const),
          includeWords: true,
          useAliases: true,
        },
        a = {
          [r.participants[0].participantId]:
            "Synthetic बहुत लंबा नाम 👩🏽‍💻 世界 long alias for wrapping",
        },
        content = cardContent(r, s, a);
      if (!content.available) {
        log({ template, ratio, available: false });
        continue;
      }
      const start = performance.now(),
        blob = await renderCard(content, s),
        url = URL.createObjectURL(blob),
        img = document.createElement("img");
      previewUrls.push(url);
      img.src = url;
      img.alt = `${template} ${ratio} generated PNG`;
      images.append(img);
      const link = document.createElement("button");
      link.textContent = `Download ${template} ${ratio}`;
      link.onclick = () =>
        downloadCard(blob, `synthetic-${template}-${ratio}.png`);
      images.append(link);
      const bitmap = await createImageBitmap(blob);
      log({
        template,
        ratio,
        width: bitmap.width,
        height: bitmap.height,
        bytes: blob.size,
        renderMs: Math.round(performance.now() - start),
      });
      bitmap.close();
    }
  }
  log({
    localStorage: localStorage.length,
    sessionStorage: sessionStorage.length,
    cookiesEmpty: !document.cookie,
    externalResources: performance
      .getEntriesByType("resource")
      .filter((e) => new URL(e.name).origin !== location.origin).length,
  });
};
