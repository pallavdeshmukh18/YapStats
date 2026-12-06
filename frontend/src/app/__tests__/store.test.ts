import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore, validateFile } from "../store";
import { processChatFileInWorker } from "../../features/processing";
import { parseWhatsAppChat } from "../../features/chat/parser";
import { analyzeConversation } from "../../features/analytics";
import { DEFAULT_PARSER_OPTIONS } from "../../features/chat/constants";
import type { ProcessingResult } from "../../features/processing/pipeline";
vi.mock("../../features/processing", () => ({
  processChatFileInWorker: vi.fn(),
}));
const worker = vi.mocked(processChatFileInWorker);
export function syntheticResult(): ProcessingResult {
  const parsed = parseWhatsAppChat(
    "[17/02/26, 1:00:00\u202fAM] Aster: Synthetic hello",
    {
      ...DEFAULT_PARSER_OPTIONS,
      twoDigitYear: { mode: "confirmed-century", century: 2000 },
      conversationType: { mode: "confirmed", value: "personal" },
    },
  );
  if (parsed.status !== "success" && parsed.status !== "success-with-warnings")
    throw Error("Synthetic fixture failed");
  return {
    status: "analyzed",
    analytics: analyzeConversation(parsed.conversation),
    importDiagnostics: [],
    participantNames: { "participant:0": "Aster" },
  };
}
beforeEach(() => {
  useAppStore.getState().reset();
  worker.mockReset();
});
describe("private in-memory application state", () => {
  it("validates extensions, emptiness, size, and single-file selection", () => {
    expect(validateFile({ name: "image.jpg", size: 1 })).toContain(
      "TXT".toLowerCase(),
    );
    expect(validateFile({ name: "x.txt", size: 0 })).toContain("empty");
    expect(validateFile({ name: "x.zip", size: 65 * 1024 * 1024 })).toContain(
      "64 MiB",
    );
    useAppStore.getState().choose([]);
    expect(useAppStore.getState().notices[0].code).toBe("FILE_SELECTION");
  });
  it("transitions review → processing → ready without retaining the raw graph", async () => {
    useAppStore.getState().demo();
    expect(useAppStore.getState().status).toBe("review");
    worker.mockResolvedValue(syntheticResult());
    await useAppStore.getState().run();
    expect(useAppStore.getState().status).toBe("ready");
    expect(useAppStore.getState().participantDisplay).toEqual({ "participant:0": "Aster" });
    expect(useAppStore.getState().report?.overview.totalMessages).toBe(1);
    expect(useAppStore.getState().parsedConversation).toEqual({
      id: expect.any(String),
      records: 1,
      participants: 1,
    });
    expect(
      JSON.stringify(useAppStore.getState().parsedConversation),
    ).not.toContain("Synthetic hello");
  });
  it("keeps typed confirmations and selection metadata, discarding partial graphs", async () => {
    useAppStore.getState().demo();
    worker.mockResolvedValue({
      status: "import-result",
      importResult: {
        status: "selection-required",
        conversationId: "conversation:test",
        candidates: [
          { id: "entry:0", name: "a.txt", sizeBytes: 1 },
          { id: "entry:1", name: "b.txt", sizeBytes: 2 },
        ],
        diagnostics: [],
      },
    });
    await useAppStore.getState().run();
    expect(useAppStore.getState().status).toBe("selection");
    useAppStore.getState().selectEntry("entry:1");
    expect(useAppStore.getState().options.selectedEntryId).toBe("entry:1");
    worker.mockResolvedValue({
      status: "import-result",
      importResult: {
        status: "requires-confirmation",
        conversationId: "conversation:test",
        requirements: [
          {
            kind: "conversation-type",
            candidates: ["personal", "group", "unknown"],
          },
        ],
        parseResult: {
          status: "requires-confirmation",
          inspection: {
            status: "unavailable",
            fileSizeBytes: null,
            reason: "not-inspected",
          },
          confirmations: [
            { kind: "century", twoDigitYear: 26, diagnosticId: "diagnostic:0" },
          ],
          diagnostics: {
            information: [],
            warnings: [],
            recoverableErrors: [],
            ambiguities: [],
            fatalErrors: [],
          },
        } as never,
        diagnostics: [],
      },
    });
    await useAppStore.getState().run();
    expect(useAppStore.getState().status).toBe("confirmation");
    expect(useAppStore.getState().confirmations[0].kind).toBe(
      "conversation-type",
    );
  });
  it("cancels and ignores stale results after reset or a new import", async () => {
    useAppStore.getState().demo();
    let resolve!: (value: ProcessingResult) => void;
    worker.mockImplementation(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    const job = useAppStore.getState().run();
    expect(useAppStore.getState().status).toBe("processing");
    useAppStore.getState().cancel();
    expect(worker.mock.calls[0][3]?.signal?.aborted).toBe(true);
    resolve(syntheticResult());
    await job;
    expect(useAppStore.getState().status).toBe("cancelled");
    expect(useAppStore.getState().report).toBeNull();
    useAppStore.getState().reset();
    expect(useAppStore.getState().source).toBeNull();
  });
  it("supports failure → retry and clears all private aliases and source references", async () => {
    useAppStore.getState().demo();
    worker
      .mockRejectedValueOnce(new Error("PrivateSentinel"))
      .mockResolvedValueOnce(syntheticResult());
    await useAppStore.getState().run();
    expect(useAppStore.getState().status).toBe("error");
    expect(JSON.stringify(useAppStore.getState().notices)).not.toContain(
      "PrivateSentinel",
    );
    await useAppStore.getState().run();
    expect(useAppStore.getState().status).toBe("ready");
    useAppStore.getState().rename("participant:0", "Fictional alias");
    useAppStore.getState().reset();
    expect(useAppStore.getState()).toMatchObject({
      source: null,
      report: null,
      parsedConversation: null,
      participantDisplay: {},
      status: "idle",
    });
  });
});
