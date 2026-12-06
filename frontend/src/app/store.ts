import { create } from "zustand";
import { DEFAULT_PARSER_OPTIONS } from "../features/chat/constants";
import { DEFAULT_IMPORT_LIMITS } from "../features/chat/ingestion/types";
import type {
  ArchiveCandidate,
  ImportConfirmation,
  ImportOptions,
  ImportProgress,
  ImportInput,
} from "../features/chat/ingestion/types";
import type {
  AnalyticsInputOptions,
  AnalyticsReport,
} from "../features/analytics/types";
import type {
  ConversationId,
  ConversationType,
  ParserOptions,
} from "../features/chat/types";
import { processChatFileInWorker } from "../features/processing";

export type ImportStatus =
  | "idle"
  | "review"
  | "processing"
  | "selection"
  | "confirmation"
  | "ready"
  | "error"
  | "cancelled";
export interface Notice {
  code: string;
  message: string;
  count: number;
}
export interface SourceFile {
  name: string;
  size: number;
  input: ImportInput;
  demo: boolean;
}
interface AppState {
  status: ImportStatus;
  source: SourceFile | null;
  options: ImportOptions;
  progress: ImportProgress | null;
  report: AnalyticsReport | null;
  recomputing: boolean;
  recomputeError: string | null;
  recompute: (options: AnalyticsInputOptions) => Promise<void>;
  cancelRecompute: () => void;
  parsedConversation: {
    id: ConversationId;
    records: number;
    participants: number;
  } | null;
  candidates: readonly ArchiveCandidate[];
  confirmations: readonly ImportConfirmation[];
  notices: readonly Notice[];
  participantDisplay: Record<string, string>;
  activeRoute: string;
  choose: (files: readonly File[]) => void;
  chooseSource: (file: SourceFile) => void;
  setType: (type: ConversationType) => void;
  updateParser: (options: Partial<ParserOptions>) => void;
  selectEntry: (id: string) => void;
  run: () => Promise<void>;
  cancel: () => void;
  reset: () => void;
  rename: (id: string, label: string) => void;
  navigate: (route: string) => void;
  demo: () => void;
}
const defaults = (): ImportOptions => ({
  parser: { ...DEFAULT_PARSER_OPTIONS },
  requireConversationTypeConfirmation: true,
});
const empty = () => ({
  status: "idle" as ImportStatus,
  source: null,
  options: defaults(),
  progress: null,
  report: null,
  recomputing: false,
  recomputeError: null,
  parsedConversation: null,
  candidates: [],
  confirmations: [],
  notices: [],
  participantDisplay: {},
  activeRoute: "/",
});
let controller: AbortController | null = null;
let generation = 0;
const stop = () => {
  generation++;
  controller?.abort();
  controller = null;
};
export function validateFile(file: {
  name: string;
  size: number;
}): string | null {
  if (!/\.(txt|zip)$/iu.test(file.name))
    return "Choose a WhatsApp .txt or .zip export.";
  if (!file.size)
    return "That file is empty. Try exporting the conversation again.";
  if (file.size > DEFAULT_IMPORT_LIMITS.maxInputBytes)
    return "This file is over the 64 MiB limit. Export without media, or choose a smaller export.";
  return null;
}
export const useAppStore = create<AppState>((set, get) => ({
  ...empty(),
  choose(files) {
    if (files.length !== 1) {
      set({
        notices: [
          {
            code: "FILE_SELECTION",
            message: "Choose one TXT or ZIP file at a time.",
            count: 1,
          },
        ],
      });
      return;
    }
    const file = files[0];
    get().chooseSource({
      name: file.name,
      size: file.size,
      input: file,
      demo: false,
    });
  },
  chooseSource(source) {
    stop();
    const error = validateFile(source);
    set({
      ...empty(),
      status: error ? "error" : "review",
      source: error ? null : source,
      notices: error
        ? [{ code: "FILE_VALIDATION", message: error, count: 1 }]
        : [],
    });
  },
  setType(type) {
    set((state) => ({
      options: {
        ...state.options,
        parser: {
          ...state.options.parser!,
          conversationType: { mode: "confirmed", value: type },
        },
      },
    }));
  },
  updateParser(parser) {
    set((state) => ({
      options: {
        ...state.options,
        parser: { ...state.options.parser!, ...parser },
      },
    }));
  },
  selectEntry(selectedEntryId) {
    set((state) => ({ options: { ...state.options, selectedEntryId } }));
  },
  async run() {
    const { source, options } = get();
    if (!source || get().status === "processing") return;
    stop();
    const token = generation;
    controller = new AbortController();
    set({
      status: "processing",
      recomputing: false,
      recomputeError: null,
      progress: { stage: "reading", completed: 0, total: 1 },
      notices: [],
      confirmations: [],
      candidates: [],
      report: null,
      parsedConversation: null,
    });
    try {
      const result = await processChatFileInWorker(
        source.input,
        options,
        {},
        {
          signal: controller.signal,
          onProgress: (progress) => {
            if (token === generation) set({ progress });
          },
        },
      );
      if (token !== generation) return;
      controller = null;
      if (result.status === "analyzed") {
        if (result.analytics.status === "failure") {
          set({
            status: "error",
            notices: result.analytics.diagnostics.map((d) => ({
              code: d.code,
              message: d.message,
              count: d.occurrences,
            })),
          });
          return;
        }
        const report = result.analytics.report;
        set({
          status: "ready",
          participantDisplay: { ...result.participantNames, ...get().participantDisplay },
          report,
          parsedConversation: {
            id: report.conversationId,
            records: report.overview.records,
            participants: report.overview.participantCount,
          },
          progress: null,
          notices: [
            ...result.importDiagnostics.map((d) => ({
              code: d.code,
              message: d.message,
              count: d.occurrences,
            })),
            ...report.diagnostics.map((d) => ({
              code: d.code,
              message: d.message,
              count: d.occurrences,
            })),
          ],
        });
        return;
      }
      const imported = result.importResult;
      const notices: Notice[] = imported.diagnostics.map((d) => ({
        code: d.code,
        message: d.message,
        count: d.occurrences,
      }));
      if ("parseResult" in imported && imported.parseResult)
        for (const bucket of Object.values(imported.parseResult.diagnostics))
          for (const d of bucket)
            notices.push({
              code: d.code,
              message: d.description,
              count: d.occurrenceCount ?? 1,
            });
      const status =
        imported.status === "selection-required"
          ? "selection"
          : imported.status === "requires-confirmation"
            ? "confirmation"
            : imported.status === "cancelled"
              ? "cancelled"
              : "error";
      set({
        status,
        progress: null,
        options: { ...options, conversationId: imported.conversationId },
        notices,
        candidates:
          imported.status === "selection-required" ? imported.candidates : [],
        confirmations:
          imported.status === "requires-confirmation"
            ? imported.requirements
            : [],
      });
      // Deliberately discard partial raw conversation graphs after projecting safe workflow metadata.
    } catch {
      if (token === generation) {
        controller = null;
        set({
          status: "error",
          progress: null,
          notices: [
            {
              code: "WORKER_FAILED",
              message:
                "Local processing stopped unexpectedly. Retry or choose a smaller export.",
              count: 1,
            },
          ],
        });
      }
    }
  },
  async recompute(analyticsOptions) {
    const { source, options, report } = get();
    if (!source || !report || get().recomputing) return;
    stop();
    const token = generation;
    controller = new AbortController();
    set({
      recomputing: true,
      recomputeError: null,
      progress: { stage: "reading", completed: 0, total: 1 },
    });
    try {
      const result = await processChatFileInWorker(
        source.input,
        options,
        { ...report.options, ...analyticsOptions },
        {
          signal: controller.signal,
          onProgress: (progress) => {
            if (token === generation) set({ progress });
          },
        },
      );
      if (token !== generation) return;
      controller = null;
      if (
        result.status === "analyzed" &&
        result.analytics.status === "success"
      ) {
        set({
          report: result.analytics.report,
          recomputing: false,
          progress: null,
          notices: [
            ...result.importDiagnostics.map((d) => ({
              code: d.code,
              message: d.message,
              count: d.occurrences,
            })),
            ...result.analytics.report.diagnostics.map((d) => ({
              code: d.code,
              message: d.message,
              count: d.occurrences,
            })),
          ],
        });
      } else
        set({
          recomputing: false,
          progress: null,
          recomputeError:
            "The updated report could not be completed. Your previous report is still shown. Retry or import again to resolve any new source requirements.",
        });
    } catch {
      if (token === generation) {
        controller = null;
        set({
          recomputing: false,
          progress: null,
          recomputeError:
            "Local recalculation stopped. Your previous report is unchanged.",
        });
      }
    }
  },
  cancelRecompute() {
    stop();
    set({
      recomputing: false,
      progress: null,
      recomputeError:
        "Recalculation cancelled. Your previous report is unchanged.",
    });
  },
  cancel() {
    stop();
    set({
      status: "cancelled",
      recomputing: false,
      progress: null,
      report: null,
      parsedConversation: null,
      notices: [],
    });
  },
  reset() {
    stop();
    set(empty());
  },
  rename(id, label) {
    set((state) => ({
      participantDisplay: {
        ...state.participantDisplay,
        [id]: label.slice(0, 60),
      },
    }));
  },
  navigate(activeRoute) {
    set({ activeRoute });
  },
  demo() {
    const lines: string[] = [];
    for (let i = 0; i < 180; i++) {
      const day = 17 + Math.floor(i / 36),
        hour = 8 + Math.floor((i % 36) / 6),
        h = hour % 12 || 12;
      const bodies = [
        "chai break? ☕",
        "sending the plan https://example.com",
        "image omitted",
        "haan, sounds good! 🙌",
        "one more tiny thought...",
        "see you there ✨",
      ];
      lines.push(
        `[${day}/02/26, ${h}:${String((i % 6) * 10).padStart(2, "0")}:00\u202f${hour < 12 ? "AM" : "PM"}] ${["Aster", "Birch", "Cedar"][i % 3]}: ${bodies[i % bodies.length]}`,
      );
    }
    const bytes = new TextEncoder().encode(lines.join("\n"));
    get().chooseSource({
      name: "synthetic-demo.txt",
      size: bytes.length,
      input: { name: "synthetic-demo.txt", bytes },
      demo: true,
    });
    set({
      options: {
        parser: {
          ...DEFAULT_PARSER_OPTIONS,
          dateConvention: "DMY",
          twoDigitYear: { mode: "confirmed-century", century: 2000 },
          conversationType: { mode: "confirmed", value: "group" },
        },
      },
    });
  },
}));
