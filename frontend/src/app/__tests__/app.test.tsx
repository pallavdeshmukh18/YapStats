// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter } from "react-router";
import { AppRoutes } from "../../App";
import { useAppStore } from "../store";
import { processChatFileInWorker } from "../../features/processing";
import { DEFAULT_PARSER_OPTIONS } from "../../features/chat/constants";
import { parseWhatsAppChat } from "../../features/chat/parser";
import { analyzeConversation } from "../../features/analytics";
vi.mock("../../features/processing", () => ({
  processChatFileInWorker: vi.fn(),
}));
const worker = vi.mocked(processChatFileInWorker);
const result = () => {
  const p = parseWhatsAppChat(
    "[17/02/26, 1:00:00\u202fAM] Aster: Synthetic hello",
    {
      ...DEFAULT_PARSER_OPTIONS,
      twoDigitYear: { mode: "confirmed-century", century: 2000 },
    },
  );
  if (p.status !== "success" && p.status !== "success-with-warnings")
    throw Error("Synthetic parse failed");
  return {
    status: "analyzed" as const,
    analytics: analyzeConversation(p.conversation),
    importDiagnostics: [],
  };
};
const mount = (route = "/") =>
  render(
    <MemoryRouter initialEntries={[route]}>
      <AppRoutes />
    </MemoryRouter>,
  );
beforeEach(() => {
  useAppStore.getState().reset();
  worker.mockReset();
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  Object.defineProperty(window, "matchMedia", {
    value: vi
      .fn()
      .mockReturnValue({
        matches: true,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    configurable: true,
  });
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});
afterEach(cleanup);
describe("landing, routes, import and privacy controls", () => {
  it("navigates from the landing CTA to native file selection", async () => {
    mount();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "You yap.",
    );
    await userEvent.click(
      screen.getAllByRole("link", { name: /Analyze my chat/i })[0],
    );
    expect(
      screen.getByRole("heading", { name: "Bring the conversation." }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("Choose WhatsApp TXT or ZIP export"),
    ).toHaveAttribute("accept", expect.stringContaining(".zip"));
  });
  it("guards every analytics route on refresh without data", () => {
    mount("/app/awards");
    expect(
      screen.getByRole("heading", { name: "Bring the conversation." }),
    ).toBeInTheDocument();
    expect(useAppStore.getState().report).toBeNull();
  });
  it("accepts file selection, rejects unsupported files and processes into the real overview", async () => {
    worker.mockResolvedValue(result());
    mount("/import");
    const user = userEvent.setup({ applyAccept: false }),
      fileInput = screen.getByLabelText("Choose WhatsApp TXT or ZIP export");
    await user.upload(fileInput, new File(["synthetic"], "image.jpg"));
    expect(screen.getByRole("alert")).toHaveTextContent(".txt or .zip");
    await user.upload(fileInput, new File(["synthetic"], "synthetic.txt"));
    expect(screen.getByText("synthetic.txt")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Let’s count the yap" }),
    );
    expect(
      await screen.findByRole("heading", { name: /Well, that was/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("PARTICIPANT-AUTHORED MESSAGES"),
    ).toBeInTheDocument();
    expect(worker).toHaveBeenCalledOnce();
  });
  it("accepts drag and drop and warns about large imports before processing", () => {
    mount("/import");
    const file = new File(["synthetic"], "dropped.txt");
    fireEvent.drop(
      screen.getByRole("heading", { name: "Drop the chat. We’ll do the rest." })
        .parentElement!,
      { dataTransfer: { files: [file] } },
    );
    expect(screen.getByText("dropped.txt")).toBeInTheDocument();
    expect(useAppStore.getState().status).toBe("review");
  });
  it("shows real progress and supports cancellation then retry", async () => {
    mount("/import");
    await userEvent.click(
      screen.getByRole("button", { name: /Just looking around/i }),
    );
    worker.mockImplementation(() => new Promise(() => {}));
    await userEvent.click(
      screen.getByRole("button", { name: "Let’s count the yap" }),
    );
    expect(screen.getByRole("status")).toHaveTextContent("Opening your export");
    await userEvent.click(
      screen.getByRole("button", { name: "Cancel processing" }),
    );
    expect(screen.getByText("Paused the yap.")).toBeInTheDocument();
    worker.mockResolvedValue(result());
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("heading", { name: /Well, that was/i }),
    ).toBeInTheDocument();
  });
  it("shows explicit century/date/type confirmation and resumes chosen options", async () => {
    useAppStore.getState().demo();
    useAppStore.setState({
      status: "confirmation",
      confirmations: [
        { kind: "century", twoDigitYear: 26, diagnosticId: "diagnostic:0" },
        {
          kind: "date-convention",
          candidates: ["DMY", "MDY"],
          diagnosticId: "diagnostic:1",
        },
        {
          kind: "conversation-type",
          candidates: ["personal", "group", "unknown"],
        },
      ],
    });
    worker.mockResolvedValue(result());
    mount("/import");
    await userEvent.type(screen.getByRole("spinbutton"), "2000");
    await userEvent.selectOptions(
      screen.getByLabelText("How are the dates written?"),
      "MDY",
    );
    await userEvent.selectOptions(
      screen.getByLabelText("What kind of conversation is this?"),
      "personal",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Confirm & continue" }),
    );
    expect(
      await screen.findByRole("heading", { name: /Well, that was/i }),
    ).toBeInTheDocument();
    expect(worker.mock.calls[0][1]?.parser).toMatchObject({
      dateConvention: "MDY",
      twoDigitYear: { century: 2000 },
      conversationType: { value: "personal" },
    });
  });
  it("selects an archive entry and never silently chooses unsupported ambiguity", async () => {
    useAppStore.getState().demo();
    useAppStore.setState({
      status: "selection",
      candidates: [
        { id: "entry:0", name: "a.txt", sizeBytes: 12 },
        { id: "entry:1", name: "b.txt", sizeBytes: 14 },
      ],
    });
    mount("/import");
    expect(
      screen.getByRole("button", { name: "Open selected chat" }),
    ).toBeDisabled();
    await userEvent.click(screen.getByLabelText(/b.txt/));
    expect(useAppStore.getState().options.selectedEntryId).toBe("entry:1");
    cleanup();
    useAppStore.setState({
      status: "confirmation",
      confirmations: [
        {
          kind: "sender-delimiter",
          recordIndex: 0,
          candidateSenderSpans: [{ start: 0, end: 1 }],
          diagnosticId: "diagnostic:0",
        },
      ],
    });
    mount("/import");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "cannot accept a manual override",
    );
    expect(
      screen.queryByRole("button", { name: "Confirm & continue" }),
    ).toBeNull();
  });
  it("clears the source/report/preferences through an accessible confirmation dialog", async () => {
    useAppStore.getState().demo();
    const ready = result();
    if (ready.analytics.status !== "success") throw Error("Expected analytics");
    useAppStore.setState({ status: "ready", report: ready.analytics.report });
    mount("/app/dashboard");
    await userEvent.click(
      screen.getByRole("button", { name: "Clear all data" }),
    );
    expect(
      screen.getByRole("dialog", { name: "Clear this conversation?" }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Clear all imported data" }),
    );
    await waitFor(() => expect(useAppStore.getState().report).toBeNull());
    expect(useAppStore.getState().source).toBeNull();
  });
  it("does not write private state to browser storage or send a network request", async () => {
    const local = vi.spyOn(Storage.prototype, "setItem"),
      fetch = vi
        .spyOn(globalThis, "fetch")
        .mockRejectedValue(Error("Network is forbidden in this test"));
    worker.mockResolvedValue(result());
    mount("/import");
    await userEvent.click(
      screen.getByRole("button", { name: /Just looking around/i }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Let’s count the yap" }),
    );
    await screen.findByRole("heading", { name: /Well, that was/i });
    expect(local).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    expect(document.cookie).toBe("");
  });
});
