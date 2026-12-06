import type { CardContent, CardSettings } from "./cards";
import { THEMES } from "./cards";
export const dimensions = (ratio: CardSettings["ratio"]) => ({
  width: 1080,
  height: ratio === "story" ? 1920 : 1080,
});
const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
export function wrapText(
  text: string,
  maxWidth: number,
  measure: (text: string) => number,
): string[] {
  const lines: string[] = [];
  let line = "";
  // Segment by whitespace first, then complete graphemes for unspaced scripts/long tokens.
  for (const word of text.split(/(\s+)/u)) {
    if (!word) continue;
    if (measure(line + word) <= maxWidth) {
      line += word;
      continue;
    }
    if (line.trim()) {
      lines.push(line.trim());
      line = "";
    }
    if (measure(word) <= maxWidth) {
      line = word.trimStart();
      continue;
    }
    for (const { segment } of segmenter.segment(word)) {
      if (line && measure(line + segment) > maxWidth) {
        lines.push(line);
        line = "";
      }
      line += segment;
    }
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}
function text(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  width: number,
  size: number,
  maxLines: number,
  color: string,
  weight = 600,
): number {
  let lines: string[] = [];
  for (; size >= 24; size -= 2) {
    ctx.font = `${weight} ${size}px "Space Grotesk Variable", "Inter Variable", sans-serif`;
    lines = wrapText(value, width, (s) => ctx.measureText(s).width);
    if (lines.length <= maxLines) break;
  }
  lines = lines.slice(0, maxLines);
  const last = lines.length - 1;
  if (
    wrapText(value, width, (s) => ctx.measureText(s).width).length > maxLines &&
    last >= 0
  ) {
    let chars = Array.from(segmenter.segment(lines[last]), (s) => s.segment);
    while (chars.length && ctx.measureText(chars.join("") + "…").width > width)
      chars = chars.slice(0, -1);
    lines[last] = chars.join("") + "…";
  }
  ctx.fillStyle = color;
  lines.forEach((line, i) => ctx.fillText(line, x, y + i * size * 1.18));
  return y + lines.length * size * 1.18;
}
export async function renderCard(
  content: CardContent,
  settings: CardSettings,
): Promise<Blob> {
  if (!content.available)
    throw Error(
      "This highlight is unavailable or needs deliberate word inclusion.",
    );
  await Promise.all([
    document.fonts.load('600 64px "Space Grotesk Variable"'),
    document.fonts.load('400 32px "Inter Variable"'),
  ]);
  await document.fonts.ready;
  const { width, height } = dimensions(settings.ratio),
    canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("PNG generation is unavailable in this browser.");
  const theme = THEMES[settings.theme],
    story = settings.ratio === "story";
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, width, height);
  ctx.textBaseline = "top";
  text(ctx, "yapstats.", 64, 58, 900, 44, 1, theme.fg);
  ctx.strokeStyle = theme.fg;
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 135);
  ctx.lineTo(1016, 135);
  ctx.stroke();
  ctx.globalAlpha = 1;
  text(ctx, content.title, 64, story ? 228 : 180, 952, 32, 2, theme.fg, 500);
  const emoji =
    settings.template === "emoji" ||
    (settings.template === "wrapped" && settings.highlightId === "emoji");
  let heroY = story ? 360 : 280;
  if (emoji) {
    ctx.font = `${story ? 400 : 220}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(content.symbol, 540, story ? 420 : 285);
    ctx.textAlign = "left";
    heroY = story ? 970 : 560;
  } else if (content.symbol === "crown") {
    ctx.fillStyle = theme.accent;
    const sy = story ? 840 : 600,
      scale = story ? 1 : 0.4;
    ctx.save();
    ctx.translate(300, sy);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(110, 110);
    ctx.lineTo(240, -80);
    ctx.lineTo(350, 110);
    ctx.lineTo(460, 0);
    ctx.lineTo(400, 300);
    ctx.lineTo(60, 300);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(60, 330, 340, 32);
    ctx.restore();
  }
  const hero = emoji
    ? settings.showStats
      ? content.subtitle.split(" occurrences.")[0]
      : "An entire mood."
    : content.hero;
  let y = text(
    ctx,
    hero,
    64,
    heroY,
    952,
    story ? 132 : 90,
    3,
    theme.accent,
    700,
  );
  const sub = emoji
    ? settings.showStats
      ? "occurrences. An entire mood."
      : "Emoji highlight. Statistics hidden."
    : content.subtitle;
  y = text(ctx, sub, 64, y + 24, 952, story ? 44 : 34, 3, theme.fg, 500);
  if (
    !emoji &&
    content.symbol !== "crown" &&
    !content.names.length &&
    !content.bars.length
  ) {
    ctx.fillStyle = theme.accent;
    ctx.globalAlpha = 0.2;
    ctx.font = `${story ? 330 : 150}px sans-serif`;
    ctx.textAlign = "right";
    ctx.fillText(content.symbol, 990, story ? 1110 : 720);
    ctx.textAlign = "left";
    ctx.globalAlpha = 1;
  }
  if (content.names.length) {
    const ny =
      content.symbol === "crown"
        ? story
          ? 1320
          : 810
        : Math.max(y + 50, story ? 1120 : 650);
    text(
      ctx,
      content.names.join(" + "),
      64,
      ny,
      952,
      story ? 54 : 32,
      2,
      theme.fg,
    );
  }
  if (content.bars.length) {
    const bars = content.bars,
      max = Math.max(...bars.map((b) => b.value), 1),
      top = story ? 1050 : 650,
      h = story ? 420 : 180,
      bw = 900 / bars.length;
    bars.forEach((b, i) => {
      ctx.globalAlpha = 0.4 + (0.6 * (i + 1)) / bars.length;
      ctx.fillStyle = theme.accent;
      ctx.fillRect(
        64 + i * bw,
        top + h - (h * b.value) / max,
        Math.max(2, bw - 10),
        (h * b.value) / max,
      );
    });
    ctx.globalAlpha = 1;
    if (
      settings.template === "wrapped" &&
      settings.highlightId === "contributions"
    )
      bars.forEach((b, i) => {
        text(
          ctx,
          b.label,
          64 + i * bw,
          top + h + 10,
          bw - 12,
          24,
          2,
          theme.fg,
          500,
        );
        text(
          ctx,
          String(b.value),
          64 + i * bw,
          top + h - (h * b.value) / max - 36,
          bw - 12,
          24,
          1,
          theme.fg,
          600,
        );
      });
  }
  text(
    ctx,
    content.note,
    64,
    height - (story ? 260 : 165),
    952,
    30,
    3,
    theme.fg,
    400,
  );
  text(ctx, content.footer, 64, height - 82, 952, 26, 1, theme.fg, 400);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(Error("The PNG could not be generated.")),
      "image/png",
    ),
  );
}
export function downloadCard(blob: Blob, filename = "yapstats-card.png") {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function shareCard(
  blob: Blob,
): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], "yapstats-card.png", { type: "image/png" });
  try {
    if (navigator.canShare?.({ files: [file] }) && navigator.share) {
      await navigator.share({ files: [file], title: "YapStats card" });
      return "shared";
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      return "cancelled";
  }
  downloadCard(blob);
  return "downloaded";
}
