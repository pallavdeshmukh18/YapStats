// @vitest-environment jsdom
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter } from "react-router";
import { AppRoutes } from "../../../App";
import { useAppStore } from "../../../app/store";
import { chat, record, report } from "../../analytics/__tests__/helpers";
import StoryPlayer from "../StoryPlayer";
import { buildSlides } from "../model";
import { renderCard, downloadCard, shareCard } from "../export";
vi.mock("../export", () => ({
  renderCard: vi
    .fn()
    .mockResolvedValue(new Blob(["synthetic PNG"], { type: "image/png" })),
  downloadCard: vi.fn(),
  shareCard: vi.fn().mockResolvedValue("downloaded"),
}));
const sample = () =>
  report(
    chat(
      Array.from({ length: 80 }, (_, i) =>
        record(
          17 + Math.floor(i / 40),
          `1:${String(i % 60).padStart(2, "0")}:00`,
          i % 2 ? "Aster" : "Birch",
          "secretword 👩🏽‍💻",
        ),
      ),
    ),
  );
function mount(route: string, r = sample()) {
  useAppStore.setState({
    status: "ready",
    report: r,
    participantDisplay: { [r.participants[0].participantId]: "मित्र Alias" },
  });
  return render(
    <MemoryRouter initialEntries={[`/app/${route}`]}>
      <AppRoutes />
    </MemoryRouter>,
  );
}
beforeEach(() => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  useAppStore.getState().reset();
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi
      .fn()
      .mockReturnValue({
        matches: true,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
  });
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
  URL.createObjectURL = vi.fn().mockReturnValue("blob:synthetic");
  URL.revokeObjectURL = vi.fn();
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
it("renders all eleven awards with aliases, ties, evidence and participant collections", async () => {
  const r = sample();
  mount("awards", r);
  await screen.findByRole("heading", { name: "A little too good at this." });
  expect(document.querySelectorAll(".award-card")).toHaveLength(11);
  const first = document.querySelector(".award-card")!;
  expect(
    within(first as HTMLElement).getByText("मित्र Alias"),
  ).toBeInTheDocument();
  expect(
    within(first as HTMLElement).getByText(/Shared by 2 tied/),
  ).toBeInTheDocument();
  expect(
    screen.getAllByText(/Not enough eligible evidence/).length,
  ).toBeGreaterThan(0);
  fireEvent.change(
    screen.getByRole("combobox", { name: "Show statistics for" }),
    { target: { value: r.participants[0].participantId } },
  );
  expect(
    screen.getByRole("link", { name: "Make an award card" }),
  ).toHaveAttribute("href", "/app/cards?template=award");
});
it("shows disabled eligibility rather than inventing an award", async () => {
  const r = sample();
  mount("awards", {
    ...r,
    awards: [],
    options: {
      ...r.options,
      awards: { ...r.options.awards, disabled: ["night-owl"] },
    },
  });
  await screen.findByText("Not enabled.");
  expect(screen.getAllByText("Not enough eligible evidence.")).toHaveLength(10);
  expect(document.querySelectorAll(".award-share")).toHaveLength(0);
});
it("opens, navigates, shares, replays and exits an accessible story", async () => {
  mount("wrapped");
  fireEvent.click(
    await screen.findByRole("button", { name: "Play your recap" }),
  );
  const dialog = await screen.findByRole("dialog", {
    name: "YapWrapped story",
  });
  expect(dialog).toHaveFocus();
  expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
  fireEvent.keyDown(dialog, { key: "ArrowRight" });
  await screen.findByText("YOUR CONVERSATION IN NUMBERS");
  fireEvent.click(screen.getByRole("button", { name: "Pause" }));
  expect(screen.getByRole("button", { name: "Play" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  fireEvent.click(screen.getByRole("button", { name: "Share slide" }));
  expect(
    screen.getByRole("link", { name: "Customize this slide’s card" }),
  ).toHaveAttribute("href", "/app/cards?template=wrapped&highlight=messages");
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(screen.queryByText("Keep watching")).toBeNull();
  const progress = screen.getAllByRole("button", { name: /Go to slide/ });
  fireEvent.click(progress.at(-1)!);
  await screen.findByRole("button", { name: "Replay recap" });
  fireEvent.click(screen.getByRole("button", { name: "Replay recap" }));
  await screen.findByText("THIS EXPORT HAD A LOT TO SAY.");
  fireEvent.click(screen.getByRole("button", { name: "Exit recap" }));
  expect(screen.queryByRole("dialog", { name: "YapWrapped story" })).toBeNull();
});
it("auto-advances only when enabled and respects pause", async () => {
  const r = sample(),
    slides = buildSlides(r).slice(0, 3);
  vi.useFakeTimers();
  render(
    <MemoryRouter>
      <StoryPlayer slides={slides} report={r} onExit={vi.fn()} />
    </MemoryRouter>,
  );
  await act(() => vi.advanceTimersByTimeAsync(9000));
  expect(screen.getByText("1 / 3")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("checkbox", { name: /Auto-advance/ }));
  await act(() => vi.advanceTimersByTimeAsync(8100));
  expect(screen.getByText("2 / 3")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Pause" }));
  await act(() => vi.advanceTimersByTimeAsync(9000));
  expect(screen.getByText("2 / 3")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Play" }));
  await act(() => vi.advanceTimersByTimeAsync(8100));
  expect(screen.getByText("3 / 3")).toBeInTheDocument();
});
it("previews anonymized card content and requires explicit word inclusion", async () => {
  mount("cards?template=contribution");
  await screen.findByRole("img", { name: /PNG preview/ });
  const c = vi.mocked(renderCard).mock.calls.at(-1)![0];
  expect(c.names).toContain("Participant 1");
  expect(JSON.stringify(c)).not.toContain("मित्र Alias");
  fireEvent.click(screen.getByRole("checkbox", { name: /Use my aliases/ }));
  await waitFor(() =>
    expect(vi.mocked(renderCard).mock.calls.at(-1)![0].names).toContain(
      "मित्र Alias",
    ),
  );
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Show participant labels" }),
  );
  await waitFor(() =>
    expect(vi.mocked(renderCard).mock.calls.at(-1)![0].names).toEqual([]),
  );
  fireEvent.change(screen.getByRole("combobox", { name: "Card template" }), {
    target: { value: "word" },
  });
  expect(await screen.findByText("Words stay private.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Download PNG" })).toBeDisabled();
  fireEvent.click(
    screen.getByRole("checkbox", { name: /Deliberately include/ }),
  );
  await screen.findByRole("img", { name: /secretword/ });
  fireEvent.change(screen.getByRole("combobox", { name: "Export format" }), {
    target: { value: "square" },
  });
  await waitFor(() =>
    expect(vi.mocked(renderCard).mock.calls.at(-1)![1].ratio).toBe("square"),
  );
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Download PNG" })).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Download PNG" }));
  await waitFor(() => expect(downloadCard).toHaveBeenCalled());
  fireEvent.click(screen.getByRole("button", { name: "Share card" }));
  await waitFor(() => expect(shareCard).toHaveBeenCalled());
  expect(await screen.findByText(/PNG downloaded instead/)).toBeInTheDocument();
});
it("ignores stale previews after settings change and releases preview URLs", async () => {
  const view = mount("cards");
  await screen.findByRole("img", { name: /PNG preview/ });
  fireEvent.click(screen.getByRole("button", { name: "purple theme" }));
  await waitFor(() =>
    expect(vi.mocked(renderCard).mock.calls.at(-1)![1].theme).toBe("purple"),
  );
  view.unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalled();
});
