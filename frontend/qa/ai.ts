const frame = document.getElementById("frame") as HTMLIFrameElement,
  out = document.getElementById("out")!;
for (const [id, width] of [
  ["desktop", 1280],
  ["phone", 390],
] as const)
  document.getElementById(id)!.onclick = () => {
    frame.style.width = `${width}px`;
  };
document.getElementById("inspect")!.onclick = () =>
  frame.contentWindow?.postMessage(
    { type: "inspect-synthetic-ai" },
    location.origin,
  );
window.addEventListener("message", (event) => {
  if (
    event.source === frame.contentWindow &&
    event.origin === location.origin &&
    event.data?.type === "synthetic-ai-measurement"
  )
    out.textContent = JSON.stringify(event.data, null, 2);
});

document.getElementById("disable")!.onclick = () =>
  frame.contentWindow?.postMessage(
    { type: "disable-synthetic-summary" },
    location.origin,
  );
