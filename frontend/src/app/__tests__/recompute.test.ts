import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore } from "../store";
import { processChatFileInWorker } from "../../features/processing";
import {
  chat,
  record,
  report,
} from "../../features/analytics/__tests__/helpers";
vi.mock("../../features/processing", () => ({
  processChatFileInWorker: vi.fn(),
}));
const worker = vi.mocked(processChatFileInWorker);
beforeEach(() => {
  useAppStore.getState().reset();
  worker.mockReset();
});
const prepare = () => {
  const r = report(chat([record(17, "1:00:00", "Aster", "yaar hello yaar")]));
  useAppStore.getState().demo();
  useAppStore.setState({ status: "ready", report: r });
  return r;
};
describe("worker-backed stopword recalculation", () => {
  it("passes options to the real boundary and preserves the old report until completion", async () => {
    const previous = prepare(),
      next = report(chat([record(17, "1:00:00", "Aster", "yaar hello yaar")]), {
        stopwords: ["yaar"],
      });
    let resolve!: (
      value: Awaited<ReturnType<typeof processChatFileInWorker>>,
    ) => void;
    worker.mockImplementation(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    const job = useAppStore.getState().recompute({ stopwords: ["yaar"] });
    expect(useAppStore.getState().report).toBe(previous);
    expect(useAppStore.getState().recomputing).toBe(true);
    expect(worker.mock.calls[0][2]).toMatchObject({ stopwords: ["yaar"] });
    resolve({
      status: "analyzed",
      analytics: { status: "success", report: next },
      importDiagnostics: [],
    });
    await job;
    expect(useAppStore.getState().report?.text.wordFrequency).toEqual([
      { value: "hello", count: 1 },
    ]);
    expect(useAppStore.getState().report?.text.words).toBe(3);
  });
  it("does not replace the old report when cancelled, stale, failed or reset", async () => {
    const previous = prepare();
    let resolve!: (
      value: Awaited<ReturnType<typeof processChatFileInWorker>>,
    ) => void;
    worker.mockImplementation(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    const job = useAppStore.getState().recompute({ stopwords: ["yaar"] });
    useAppStore.getState().cancelRecompute();
    expect(worker.mock.calls[0][3]?.signal?.aborted).toBe(true);
    resolve({
      status: "analyzed",
      analytics: { status: "success", report: previous },
      importDiagnostics: [],
    });
    await job;
    expect(useAppStore.getState().report).toBe(previous);
    expect(useAppStore.getState().recomputing).toBe(false);
    worker.mockRejectedValue(Error("PrivateSentinel"));
    await useAppStore.getState().recompute({ stopwords: [] });
    expect(useAppStore.getState().report).toBe(previous);
    expect(useAppStore.getState().recomputeError).not.toContain(
      "PrivateSentinel",
    );
    useAppStore.getState().reset();
    expect(useAppStore.getState().report).toBeNull();
    expect(useAppStore.getState().recomputeError).toBeNull();
  });
});
