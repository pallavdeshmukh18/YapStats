import { describe, it, expect } from "vitest";
import { chat, record, report } from "../../analytics/__tests__/helpers";
import { AWARD_IDS, buildSlides, awardValue, eligibility } from "../model";
import {
  cardContent,
  defaultSettings,
  TEMPLATES,
  coalesceBars,
} from "../cards";
const sample = () =>
  report(
    chat(
      Array.from({ length: 120 }, (_, i) =>
        record(
          17 + Math.floor(i / 40),
          `${i % 2 ? 1 : 8}:${String(i % 60).padStart(2, "0")}:00`,
          i % 2 ? "Aster" : "Birch",
          `SecretWord 秘密 👩🏽‍💻 ${i % 3 === 0 ? "https://secret.example/private" : ""}`,
        ),
      ),
    ),
  );
describe("deterministic presentation projections", () => {
  it("uses exactly the engine awards and retains tied recipients", () => {
    const r = sample(),
      before = JSON.stringify(r),
      slides = buildSlides(r);
    expect(slides.filter((s) => s.awardId).map((s) => s.awardId)).toEqual(
      r.awards.map((a) => a.id),
    );
    const a = r.awards.find((a) => a.id === "certified-yapper")!;
    expect(a.recipients).toHaveLength(2);
    expect(slides.find((s) => s.awardId === a.id)?.subtitle).toContain(
      "Participant 1 + Participant 2",
    );
    expect(awardValue(a)).toContain("60 authored");
    expect(JSON.stringify(r)).toBe(before);
  });
  it("skips missing slides and does not force awards in a one-message export", () => {
    const r = report(chat([record(17, "1:00:00", "Aster", "hi")]));
    const slides = buildSlides(r);
    expect(slides.some((s) => s.awardId)).toBe(false);
    expect(slides.some((s) => s.kind === "emoji")).toBe(false);
    expect(slides.some((s) => s.kind === "words")).toBe(true);
    expect(slides.some((s) => s.kind === "media")).toBe(false);
    expect(slides.at(-1)?.id).toBe("final");
    expect(AWARD_IDS.map((id) => eligibility(id, r.options))).toHaveLength(11);
  });
  it("handles empty, personal and group reports without full-history claims", () => {
    expect(
      buildSlides(
        report({
          ...chat([record(17, "1:00:00", "Aster", "hi")]),
          messages: [],
        }),
      ).map((s) => s.id),
    ).toEqual(["intro", "final"]);
    const r = sample();
    expect(buildSlides({ ...r, conversationType: "personal" })[0].hero).toBe(
      "Your shared yap era.",
    );
    expect(buildSlides(r)[0].hero).toBe("The group chat era.");
    expect(buildSlides(r)[0].note).toContain("observed export");
  });
  it("focuses only the later personalized awards, preserving conversation highlights", () => {
    const r = sample(),
      id = r.participants[0].participantId,
      slides = buildSlides(r, { [id]: "नाम 👩🏽‍💻" }, id);
    expect(slides.find((s) => s.id === "contributions")?.items?.[0].label).toBe(
      "नाम 👩🏽‍💻",
    );
    for (const s of slides.filter(
      (s) => s.awardId && s.awardId !== "certified-yapper",
    ))
      expect(r.awards.find((a) => a.id === s.awardId)?.recipients).toContain(
        id,
      );
  });
  it("bounds very large tie sets without losing their count", () => {
    const r = sample(),
      a = r.awards[0],
      many = {
        ...r,
        wrapped: {
          ...r.wrapped,
          awards: [{ ...a, recipients: Array(500).fill(a.recipients[0]) }],
        },
      };
    expect(buildSlides(many).find((s) => s.awardId)?.subtitle).toContain(
      "496 more tied",
    );
  });
});
describe("share-card privacy boundary", () => {
  it("defaults to anonymous labels, no dates, no lexical text or URLs for every template", () => {
    const r = sample(),
      s = defaultSettings(r),
      aliases = { [r.participants[0].participantId]: "PrivateAlias" };
    for (const template of TEMPLATES) {
      const c = cardContent(r, { ...s, template }, aliases),
        json = JSON.stringify(c);
      expect(json).not.toContain("PrivateAlias");
      expect(json).not.toContain("secret.example");
      expect(json).not.toContain("SecretWord");
      expect(json).not.toContain("2026-02");
      if (template === "word") expect(c.available).toBe(false);
    }
  });
  it("requires deliberate word inclusion and supports name/date/stats visibility", () => {
    const r = sample(),
      s = defaultSettings(r),
      id = r.participants[0].participantId;
    expect(
      cardContent(r, { ...s, template: "word", includeWords: true }, {}).hero,
    ).toBe("secretword");
    const c = cardContent(
      r,
      { ...s, template: "contribution", useAliases: true, showDates: true },
      { [id]: "Alias" },
    );
    expect(c.names).toEqual(["Alias"]);
    expect(c.footer).toContain("2026-02");
    const hidden = cardContent(
      r,
      { ...s, template: "award", showNames: false, showStats: false },
      {},
    );
    expect(hidden.names).toEqual([]);
    expect(hidden.note).toContain("Statistics hidden");
    expect(hidden.subtitle).not.toMatch(/\d/);
  });
  it("sanitizes every Wrapped slide separately when names/stats/dates/words are hidden", () => {
    const r = sample(),
      s = defaultSettings(r);
    for (const slide of buildSlides(r)) {
      const c = cardContent(
        r,
        {
          ...s,
          template: "wrapped",
          highlightId: slide.id,
          showNames: false,
          showStats: false,
        },
        { [r.participants[0].participantId]: "SensitiveAlias" },
      );
      const json = JSON.stringify(c);
      expect(json).not.toContain("SensitiveAlias");
      expect(json).not.toContain("secretword");
      expect(json).not.toContain("secret.example");
      expect(json).not.toMatch(/2026-02-\d{2}/);
      expect(c.bars).toEqual([]);
      expect(c.names).toEqual([]);
      if (slide.kind === "words") expect(c.available).toBe(false);
    }
  });
  it("coalesces display bars while preserving exact totals", () => {
    const bars = Array.from({ length: 36600 }, (_, i) => ({
      label: String(i),
      value: i % 7,
    }));
    const bounded = coalesceBars(bars);
    expect(bounded.length).toBeLessThanOrEqual(24);
    expect(bounded.reduce((a, b) => a + b.value, 0)).toBe(
      bars.reduce((a, b) => a + b.value, 0),
    );
  });
});
