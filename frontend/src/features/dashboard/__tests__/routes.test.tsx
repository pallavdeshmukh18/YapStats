// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter } from "react-router";
import { AppRoutes } from "../../../App";
import { useAppStore } from "../../../app/store";
import { chat, record, report } from "../../analytics/__tests__/helpers";
import { analyzeConversation } from "../../analytics";
import { DEFAULT_PARSER_OPTIONS } from "../../chat/constants";
import { parseWhatsAppChat } from "../../chat/parser";
import type { AnalyticsReport } from "../../analytics/types";
const sample = () =>
  report(
    chat([
      record(17, "1:00:00", "Aster", "Hello dost! 👩🏽‍💻"),
      record(
        17,
        "1:00:10",
        "Birch",
        "Hello dost? https://example.com https://example.com",
      ),
      record(17, "7:00:10", "Cedar", "image omitted"),
      record(18, "1:00:00", "Aster", "Hello again"),
      record(20, "1:00:00", "Birch", "👩🏽‍💻 again"),
    ]),
  );
function seed(r: AnalyticsReport = sample()) {
  useAppStore.getState().demo();
  useAppStore.setState({ status: "ready", report: r });
}
function mount(path: string) {
  return render(
    <MemoryRouter initialEntries={[`/app/${path}`]}>
      <AppRoutes />
    </MemoryRouter>,
  );
}
beforeEach(() => {
  useAppStore.getState().reset();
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
describe("all Phase 4 routes", () => {
  it.each([
    ["dashboard", /Well, that was/],
    ["participants", /Every voice, counted/],
    ["activity", /When the chat comes alive/],
    ["words", /Your words. Your little rituals/],
    ["media", /More than words/],
    ["dynamics", /Every conversation has a flow/],
  ])("renders %s from the actual group report", async (route, heading) => {
    seed();
    mount(String(route));
    expect(
      await screen.findByRole("heading", { level: 1, name: heading }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/FOUNDATIONAL LAYOUT/)).toBeNull();
    expect(screen.getByRole("main")).toBeInTheDocument();
  });
  it("preserves aliases through routes and consistent comparison identity", async () => {
    seed();
    mount("participants");
    await screen.findByRole("heading", { name: /Every voice/ });
    await userEvent.type(
      screen.getByLabelText("Local display alias"),
      "Fictional alias",
    );
    expect(useAppStore.getState().participantDisplay["participant:0"]).toBe(
      "Fictional alias",
    );
    await userEvent.click(screen.getByRole("link", { name: "Activity" }));
    await screen.findByRole("heading", { name: /When the chat comes alive/ });
    expect(
      screen.getByRole("option", { name: "Fictional alias" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Fictional alias")).toBeInTheDocument();
  });
  it("switches aggregation and participant activity without pretending to filter summary metrics", async () => {
    seed();
    mount("activity");
    await screen.findByRole("heading", { name: /When the chat/ });
    await userEvent.click(screen.getByRole("button", { name: "weekly" }));
    expect(screen.getByRole("button", { name: "weekly" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByText(/weekly message activity/, { selector: 'figcaption' })).toBeInTheDocument();
    await userEvent.selectOptions(
      screen.getByLabelText("Show statistics for"),
      "participant:0",
    );
    const eligible = screen.getByText("Eligible messages").parentElement!;
    expect(eligible).toHaveTextContent("2");
    expect(useAppStore.getState().report?.overview.totalMessages).toBe(5);
  });
  it("offers ranked alternatives, complete emoji and report-scoped stopword controls", async () => {
    seed();
    mount("words");
    await screen.findByRole("heading", { name: /Your words/ });
    await userEvent.selectOptions(screen.getByLabelText("Ranking"), "bigrams");
    expect(screen.getByText("hello dost")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Word cloud" }));
    expect(screen.getByText("Readable ranked alternative")).toBeInTheDocument();
    expect(screen.getAllByText("👩🏽‍💻").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Custom stopwords")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Apply stopwords locally" }),
    ).toBeEnabled();
  });
  it("keeps URL occurrences, link messages and media distinct without loading external content", async () => {
    seed();
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(Error("No network"));
    mount("media");
    await screen.findByRole("heading", { name: "More than words." });
    expect(
      screen.getByText("URL occurrences", { selector: ".analytics-stats span" })
        .parentElement,
    ).toHaveTextContent("2");
    expect(
      screen.getByText("Messages with links", {
        selector: ".analytics-stats span",
      }).parentElement,
    ).toHaveTextContent("1");
    expect(screen.getByText("example.com")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "example.com" })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    expect(document.querySelector("img")).toBeNull();
  });
  it("shows exact histogram totals and conversational caveats", async () => {
    seed();
    mount("dynamics");
    await screen.findByRole("heading", {
      name: /Every conversation has a flow/,
    });
    expect(
      screen.getByText(/never confirmed direct replies/),
    ).toBeInTheDocument();
    const r = useAppStore.getState().report!;
    expect(
      screen.getByText(`${r.dynamics.sessions.length} sessions`, {
        selector: "figcaption strong",
      }),
    ).toBeInTheDocument();
    const tables = screen.getAllByText("View accessible data table");
    await userEvent.click(tables[0]);
    expect(
      screen.getByRole("table", { name: /Session duration distribution/ }),
    ).toBeInTheDocument();
  });
  it("handles a zero-message completed report with unavailable metrics and no forced charts", async () => {
    const c = chat([record(17, "1:00:00", "Aster", "hello")]),
      empty = report({ ...c, messages: [] });
    seed(empty);
    mount("dashboard");
    await screen.findByRole("heading", { name: /Well, that was/ });
    expect(
      screen.getAllByText(/No eligible|No messages|No awards|Unavailable/)
        .length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText("NaN")).toBeNull();
    expect(screen.queryByText("Infinity")).toBeNull();
  });
  it("bounds a large group table, supports search and preserves tied ranks", async () => {
    const lines = Array.from({ length: 500 }, (_, i) =>
      record(17, "1:00:00", `Synthetic ${i}`, "hello"),
    );
    seed(report(chat(lines)));
    mount("participants");
    await screen.findByRole("heading", { name: /Every voice/ });
    const table = screen.getByRole("table", { name: /Participant comparison/ });
    expect(within(table).getAllByRole("row")).toHaveLength(21);
    await userEvent.click(
      screen.getByRole("button", { name: "Next participants" }),
    );
    expect(screen.getByText("Page 2 / 25")).toBeInTheDocument();
    await userEvent.type(
      screen.getByPlaceholderText("Search display names"),
      "Participant 499",
    );
    expect(within(table).getAllByRole("row")).toHaveLength(2);
    expect(
      within(table).getByRole("row", { name: /Participant 499/ }),
    ).toHaveTextContent("1");
  });
  it("supports keyboard and touch inspection of heatmaps", async () => {
    seed();
    mount("activity");
    await screen.findByRole("heading", { name: /When the chat/ });
    const cell = screen.getByRole("button", { name: "Sun 00:00: 0 messages" });
    cell.focus();
    fireEvent.keyDown(cell, { key: "ArrowRight" });
    expect(
      screen.getByRole("button", { name: "Sun 01:00: 0 messages" }),
    ).toHaveFocus();
    await userEvent.click(
      screen.getByRole("button", { name: /2026-02-18: 1 messages/ }),
    );
    expect(screen.getByText("2026-02-18: 1 messages")).toBeInTheDocument();
  });
  it("supports a personal conversation with insufficient gap samples", async () => {
    const p = parseWhatsAppChat(record(17, "1:00:00", "Aster", "hello"), {
      ...DEFAULT_PARSER_OPTIONS,
      twoDigitYear: { mode: "confirmed-century", century: 2000 },
      conversationType: { mode: "confirmed", value: "personal" },
    });
    if (p.status !== "success" && p.status !== "success-with-warnings")
      throw Error("Expected parser");
    const a = analyzeConversation(p.conversation);
    if (a.status !== "success") throw Error("Expected report");
    seed(a.report);
    mount("dynamics");
    await screen.findByRole("heading", {
      name: /Every conversation has a flow/,
    });
    expect(screen.getAllByText("Unavailable").length).toBeGreaterThan(0);
    expect(screen.getByText(/No exact turn gaps to chart/)).toBeInTheDocument();
  });
});

it('shows a non-blocking sender exclusion warning while overview analytics remain available', () => {
  seed();
  useAppStore.setState({ notices: [{ code: 'UNRESOLVED_SENDERS', message: 'Unresolved sender records excluded.', count: 2 }] });
  mount('dashboard');
  expect(screen.getByRole('status')).toHaveTextContent('2 records have unresolved sender boundaries');
  expect(screen.getByRole('status')).toHaveTextContent('excluded from analytics');
  expect(screen.getByText('Well, that was a lot of yap.')).toBeInTheDocument();
});
