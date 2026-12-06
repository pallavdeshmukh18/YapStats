// @vitest-environment jsdom
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { dimensions, renderCard, shareCard, wrapText } from "../export";
import type { CardContent, CardSettings } from "../cards";
const settings: CardSettings = {
  template: "recap",
  ratio: "story",
  theme: "lime",
  participantId: "",
  awardId: "",
  highlightId: "messages",
  showNames: true,
  useAliases: false,
  showDates: false,
  showStats: true,
  includeWords: false,
};
const content: CardContent = {
  title: "TEST",
  hero: "1,000",
  subtitle: "authored messages",
  note: "Observed export only",
  footer: "yapstats.",
  symbol: "✳",
  names: [],
  bars: [],
  available: true,
};
const drawing = {
  fillRect: vi.fn(),
  fillText: vi.fn(),
  beginPath: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  stroke: vi.fn(),
  measureText: (s: string) => ({ width: Array.from(s).length * 20 }),
};
beforeEach(() => {
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: { load: vi.fn().mockResolvedValue([]), ready: Promise.resolve() },
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    drawing as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (
    this: HTMLCanvasElement,
    callback,
  ) {
    callback(
      new Blob([`dimensions:${this.width}x${this.height}`], {
        type: "image/png",
      }),
    );
  });
  URL.createObjectURL = vi.fn().mockReturnValue("blob:local");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  Object.defineProperty(navigator, "canShare", {
    configurable: true,
    value: undefined,
  });
  Object.defineProperty(navigator, "share", {
    configurable: true,
    value: undefined,
  });
});
afterEach(() => vi.restoreAllMocks());
describe("local PNG renderer and sharing", () => {
  it.each(["story", "square"] as const)(
    "sets exact %s Canvas dimensions and PNG encoding",
    async (ratio) => {
      const blob = await renderCard(content, { ...settings, ratio });
      expect(dimensions(ratio)).toEqual({
        width: 1080,
        height: ratio === "story" ? 1920 : 1080,
      });
      expect(HTMLCanvasElement.prototype.toBlob).toHaveBeenCalledWith(
        expect.any(Function),
        "image/png",
      );
      expect(blob.type).toBe("image/png");
      expect(document.fonts.load).toHaveBeenCalled();
    },
  );
  it("refuses unavailable content before rendering", async () => {
    await expect(
      renderCard({ ...content, available: false }, settings),
    ).rejects.toThrow("unavailable");
  });
  it("wraps CJK and complete complex emoji graphemes", () => {
    const lines = wrapText(
      "世界世界 👩🏽‍💻👩🏽‍💻",
      2,
      (s) =>
        Array.from(
          new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s),
        ).length,
    );
    expect(lines.join("")).toContain("👩🏽‍💻👩🏽‍💻");
    expect(lines.every((s) => !s.startsWith("\u200d"))).toBe(true);
  });
  it("downloads when file sharing is unavailable", async () => {
    expect(await shareCard(new Blob(["x"]))).toBe("downloaded");
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled();
  });
  it("uses native sharing, respects cancellation and falls back on unsupported share errors", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: () => true,
    });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: share,
    });
    expect(await shareCard(new Blob(["x"]))).toBe("shared");
    expect(share.mock.calls[0][0].files[0]).toBeInstanceOf(File);
    share.mockRejectedValue(new DOMException("cancel", "AbortError"));
    expect(await shareCard(new Blob(["x"]))).toBe("cancelled");
    expect(HTMLAnchorElement.prototype.click).not.toHaveBeenCalled();
    share.mockRejectedValue(new Error("unsupported"));
    expect(await shareCard(new Blob(["x"]))).toBe("downloaded");
  });
  it("falls back if canShare itself throws", async () => {
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: () => {
        throw Error("unsupported");
      },
    });
    expect(await shareCard(new Blob(["x"]))).toBe("downloaded");
  });
});
