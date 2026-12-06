import { describe, expect, it } from "vitest";
import {
  boundPoints,
  compareActivity,
  frequencyPoints,
  participantColor,
  sessionHistogram,
  timePoints,
} from "../presentation";
import { chat, record, report } from "../../analytics/__tests__/helpers";
const sample = () =>
  report(
    chat([
      record(17, "1:00:00", "Aster", "hello"),
      record(17, "1:00:10", "Birch", "reply"),
      record(18, "1:00:00", "Aster", "hello again"),
    ]),
  );
describe("report-to-chart projections", () => {
  it("preserves every count and each selected series in bounded long timelines", () => {
    const original = Array.from({ length: 36600 }, (_, i) => ({
      name: String(i),
      count: i % 5,
      s0: i % 3,
      s1: i % 7,
    }));
    const chart = boundPoints(original);
    expect(chart.length).toBeLessThanOrEqual(240);
    for (const key of ["count", "s0", "s1"] as const)
      expect(chart.reduce((sum, p) => sum + Number(p[key]), 0)).toBe(
        original.reduce((sum, p) => sum + p[key], 0),
      );
    expect(chart[0].name).toContain(" – ");
  });
  it("maps all four time aggregations to the exact temporal-eligible total", () => {
    const r = sample();
    for (const unit of ["daily", "weekly", "monthly", "yearly"] as const)
      expect(
        timePoints(r.temporal, unit).reduce((sum, p) => sum + p.count, 0),
      ).toBe(3);
    expect(timePoints(r.temporal, "daily").map((p) => p.count)).toEqual([2, 1]);
  });
  it("compares precomputed participant series without changing the full report", () => {
    const r = sample(),
      before = JSON.stringify(r),
      all = compareActivity(
        r,
        r.participants.map((p) => p.participantId),
        "daily",
      );
    expect(all.map((p) => p.count)).toEqual([2, 1]);
    expect(all.map((p) => p.s0)).toEqual([1, 1]);
    expect(all.map((p) => p.s1)).toEqual([1, 0]);
    expect(
      compareActivity(r, [r.participants[1].participantId], "daily").map(
        (p) => p.count,
      ),
    ).toEqual([1, 0]);
    expect(JSON.stringify(r)).toBe(before);
  });
  it("reconciles histogram bins including threshold equality and real zero values", () => {
    const result = sessionHistogram(
      [0, 1, 2, 3, 9, 10],
      [2, 10],
      ["<2", "2–9", "10+"],
    );
    expect(result.map((p) => p.count)).toEqual([2, 3, 1]);
    expect(result.reduce((sum, p) => sum + p.count, 0)).toBe(6);
  });
  it("keeps participant colours independent of alias/sort/filter and preserves Unicode ranking text", () => {
    expect(participantColor(0)).toBe("#C4F82A");
    expect(participantColor(2)).toBe(participantColor(2));
    expect(participantColor(100)).toMatch(/^hsl/u);
    expect(
      frequencyPoints([
        { value: "👩🏽‍💻", count: 2 },
        { value: "दोस्त", count: 1 },
      ]),
    ).toEqual([
      { name: "👩🏽‍💻", count: 2 },
      { name: "दोस्त", count: 1 },
    ]);
  });
});
