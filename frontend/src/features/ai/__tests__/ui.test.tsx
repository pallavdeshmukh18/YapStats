// @vitest-environment jsdom
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter } from "react-router";
import { AppRoutes } from "../../../App";
import { useAppStore } from "../../../app/store";
import { useAIStore } from "../state";
import { FEATURES } from "../contracts";
import { sample, envelope, capabilityEnvelope, jsonResponse, reportSample, reportOutput } from "./fixtures";
const fetcher = vi.fn(),
  names = {
    summary: "YapSummary",
    participants: "YapProfiles",
    awards: "AI Awards",
    roast: "YapRoast",
    lore: "YapLore",
    wrapped: "AI Wrapped",
  };
function mount() {
  return render(
    <MemoryRouter initialEntries={["/app/ai"]}>
      <AppRoutes />
    </MemoryRouter>,
  );
}
beforeEach(() => {
  useAppStore.getState().reset();
  const r = sample();
  useAppStore.setState({
    status: "ready",
    report: r,
    participantDisplay: { [r.participants[0].participantId]: "मित्र Alias" },
  });
  useAIStore.setState({ capabilities: null, connectionError: null });
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: () => ({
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
  fetcher
    .mockReset()
    .mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith("capabilities")) return jsonResponse(capabilityEnvelope());
      const feature = url.split("/").at(-1) as (typeof FEATURES)[number];
      const body = JSON.parse(String(init?.body));
      const response = envelope(feature);
      if (feature === "roast" && body.options.format === "report") return jsonResponse({ ...response, data: reportOutput(body) });
      return jsonResponse(response);
    });
  vi.stubGlobal("fetch", fetcher);
});
afterEach(() => {
  cleanup();
  useAIStore.getState().clear();
  vi.unstubAllGlobals();
});
async function connect() {
  await screen.findByRole("heading", {
    name: "A little perspective. With permission.",
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Check AI availability" }),
  );
  await screen.findByRole("heading", { name: "groq / openai/gpt-oss-20b" });
}
async function consent() {
  fireEvent.click(
    screen.getByRole("checkbox", { name: /I reviewed the outgoing data/ }),
  );
}
it("never connects on load; previews anonymous payload and disables excerpts", async () => {
  mount();
  await screen.findByRole("heading", {
    name: "A little perspective. With permission.",
  });
  expect(fetcher).not.toHaveBeenCalled();
  expect(
    screen.getByRole("checkbox", { name: /Separate excerpt consent/ }),
  ).toBeDisabled();
  expect(
    screen.getByRole("button", { name: /Generate YapSummary/ }),
  ).toBeDisabled();
  const preview = screen
    .getByText(/Inspect exact outgoing JSON/)
    .closest("details")!;
  expect(preview.textContent).toContain('"p1"');
  expect(preview.textContent).not.toMatch(
    /SECRET_TOPIC|private.invalid|Secret excerpt|मित्र Alias|Aster|Birch/,
  );
  await connect();
  expect(
    screen.getByRole("checkbox", { name: /I reviewed the outgoing data/ }),
  ).not.toBeChecked();
  expect(screen.getByRole("link", { name: /Read Groq/ })).toHaveAttribute(
    "href",
    "https://console.groq.com/docs/your-data",
  );
});
it.each(FEATURES)(
  "renders %s in its distinct evidence-backed presentation",
  async (feature) => {
    mount();
    await connect();
    fireEvent.click(screen.getByRole("button", { name: names[feature] }));
    if (feature === "roast") fireEvent.change(screen.getByLabelText("Roast format"), { target: { value: "brief" } });
    await consent();
    fireEvent.click(
      screen.getByRole("button", {
        name: `Generate ${names[feature]} / show cached`,
      }),
    );
    const region = await screen.findByRole("region", {
      name: "AI-generated result",
    });
    expect(region).toHaveClass(`ai-result-${feature}`);
    expect(
      within(region).getByText(/What this cannot tell you/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: /I reviewed/ }),
    ).not.toBeChecked();
    expect(fetcher).toHaveBeenCalledTimes(3);
    if (feature === "lore")
      expect(
        screen.getByText("The lore stays between you."),
      ).toBeInTheDocument();
    else
      expect(
        within(region).getAllByText("Inspect supporting evidence").length,
      ).toBeGreaterThan(0);
    if (feature === "participants")
      expect(within(region).getAllByText("मित्र Alias").length).toBeGreaterThan(
        0,
      );
    const body = JSON.parse(fetcher.mock.calls.at(-1)![1].body);
    expect(body.conversation.excerpts).toEqual([]);
    expect(body.consent.shareExcerpts).toBe(false);
  },
);
it("filters received profiles without sending aliases or a fictional backend selection", async () => {
  mount();
  await connect();
  fireEvent.click(screen.getByRole("button", { name: "YapProfiles" }));
  await consent();
  fireEvent.click(screen.getByRole("button", { name: /Generate YapProfiles/ }));
  await screen.findByRole("region", { name: "AI-generated result" });
  const id = useAppStore.getState().report!.participants[1].participantId;
  fireEvent.change(
    screen.getByRole("combobox", { name: "Show statistics for" }),
    { target: { value: id } },
  );
  expect(document.querySelectorAll(".ai-profile-grid article")).toHaveLength(1);
  expect(fetcher).toHaveBeenCalledTimes(3);
});
it("clears consent on feature/options changes and clears results on withdrawal", async () => {
  mount();
  await connect();
  await consent();
  fireEvent.change(screen.getByRole("combobox", { name: "Summary length" }), {
    target: { value: "standard" },
  });
  expect(
    screen.getByRole("checkbox", { name: /I reviewed/ }),
  ).not.toBeChecked();
  await consent();
  fireEvent.click(screen.getByRole("button", { name: /Generate YapSummary/ }));
  await screen.findByRole("region", { name: "AI-generated result" });
  fireEvent.click(
    screen.getByRole("button", { name: "Withdraw consent & clear AI data" }),
  );
  expect(
    screen.queryByRole("region", { name: "AI-generated result" }),
  ).toBeNull();
  expect(useAIStore.getState().cacheSize).toBe(0);
  expect(
    screen.getByRole("checkbox", { name: /I reviewed/ }),
  ).not.toBeChecked();
});
it("shows safe backend failure and keeps deterministic navigation available", async () => {
  fetcher.mockRejectedValue(new TypeError("Sensitive connection details"));
  mount();
  await screen.findByRole("button", { name: "Check AI availability" });
  fireEvent.click(
    screen.getByRole("button", { name: "Check AI availability" }),
  );
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "backend could not be reached",
    ),
  );
  expect(screen.queryByText("Sensitive connection details")).toBeNull();
  expect(
    screen.getByRole("link", { name: "Back to deterministic analytics" }),
  ).toHaveAttribute("href", "/app/dashboard");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("blocks unsupported large groups explicitly rather than truncating identities", async () => {
  const r = sample(),
    first = r.participants[0];
  useAppStore.setState({
    report: {
      ...r,
      participants: Array.from({ length: 101 }, (_, i) => ({
        ...first,
        participantId: `synthetic-${i}` as typeof first.participantId,
      })),
    },
  });
  mount();
  await screen.findByRole("heading", {
    name: "A little perspective. With permission.",
  });
  expect(screen.getByRole("alert")).toHaveTextContent(
    "No participants will be silently dropped",
  );
  expect(
    screen.getByRole("button", { name: /Generate YapSummary/ }),
  ).toBeDisabled();
  expect(fetcher).not.toHaveBeenCalled();
});

it("offers cancellation while a request is pending and never displays a late result", async () => {
  mount();
  await connect();
  let resolve!: (value: Response) => void;
  fetcher.mockImplementation((url: string) =>
    url.endsWith("capabilities")
      ? Promise.resolve(jsonResponse(capabilityEnvelope()))
      : new Promise<Response>((r) => {
          resolve = r;
        }),
  );
  await consent();
  fireEvent.click(screen.getByRole("button", { name: /Generate YapSummary/ }));
  await screen.findByRole("button", { name: "Cancel request" });
  fireEvent.click(screen.getByRole("button", { name: "Cancel request" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Cancelled locally");
  if (resolve) resolve(jsonResponse(envelope("summary")));
  expect(
    screen.queryByRole("region", { name: "AI-generated result" }),
  ).toBeNull();
});

it("explains a release-disabled feature and disables generation while deterministic navigation works", async () => {
  fetcher.mockResolvedValue(
    jsonResponse({
      ...capabilityEnvelope(),
      data: {
        ...capabilityEnvelope().data,
        features: capabilityEnvelope().data.features.map((f) => ({
          ...f,
          enabled: f.id !== "summary",
        })),
      },
    }),
  );
  mount();
  await connect();
  expect(
    screen.getByText(/YapSummary is disabled by the release configuration/),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: /Generate YapSummary/ }),
  ).toBeDisabled();
  expect(
    screen.getByText(/AI chooses approved facts and reviewed editorial frames/),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Back to deterministic analytics" }),
  ).toBeInTheDocument();
});

it("previews and separately consents to redacted samples, then renders developed chapters with local names", async () => {
  const r = reportSample();
  useAppStore.setState({ report: r, participantDisplay: { [r.participants[0].participantId]: "Synthetic Aster", [r.participants[1].participantId]: "Synthetic Birch" } });
  mount();
  fireEvent.click(screen.getByRole("button", { name: "YapRoast" }));
  expect(screen.getByLabelText("Roast format")).toHaveValue("report");
  fireEvent.click(screen.getByRole("button", { name: "Add an excerpt" }));
  fireEvent.change(screen.getByLabelText("Excerpt 1"), { target: { value: "Synthetic Aster says the plan has a plan. someone@example.com https://synthetic.invalid" } });
  expect(fetcher).not.toHaveBeenCalled();
  await connect();
  fireEvent.click(screen.getByRole("checkbox", { name: /I separately reviewed/ }));
  expect(useAIStore.getState().shareExcerpts).toBe(true);
  expect(useAIStore.getState().excerpts[0].text).toBe("p1 says the plan has a plan. [email] [link]");
  expect(screen.getByRole("checkbox", { name: /I reviewed the outgoing data/ })).not.toBeChecked();
  await consent();
  fireEvent.click(screen.getByRole("button", { name: "Generate YapRoast / show cached" }));
  const output = await screen.findByRole("region", { name: "AI-generated result" });
  expect(within(output).getByRole("heading", { name: "Synthetic Aster" })).toBeInTheDocument();
  expect(within(output).getByText(/Imagine Synthetic Aster/)).toBeInTheDocument();
  expect(within(output).getByText(/Selected excerpt \(Synthetic Aster\)/)).toBeInTheDocument();
  expect(within(output).getByText("OPENING VERDICT")).toBeInTheDocument();
  expect(within(output).getByText("THE FINAL WORD")).toBeInTheDocument();
  const post = fetcher.mock.calls.find(([, init]) => init?.method === "POST");
  expect(post).toBeDefined();
  const sent = JSON.parse(String(post![1].body));
  expect(sent.consent.shareExcerpts).toBe(true);
  expect(JSON.stringify(sent)).not.toMatch(/Synthetic Aster|someone@example.com|synthetic.invalid/);
  fireEvent.change(screen.getByLabelText("Excerpt 1"), { target: { value: "An edited synthetic sample." } });
  expect(useAIStore.getState()).toMatchObject({ consent: false, shareExcerpts: false, cacheSize: 0, entries: {} });
  expect(screen.queryByRole("region", { name: "AI-generated result" })).not.toBeInTheDocument();
});

it("disables adding excerpts when a report has no participants", async () => {
  const r = sample();
  useAppStore.setState({ report: { ...r, participants: [] } });
  mount();
  fireEvent.click(screen.getByRole("button", { name: "YapRoast" }));
  const add = screen.getByRole("button", { name: "Add an excerpt" });
  expect(add).toBeDisabled();
  expect(() => fireEvent.click(add)).not.toThrow();
  expect(useAIStore.getState().excerpts).toEqual([]);
});
