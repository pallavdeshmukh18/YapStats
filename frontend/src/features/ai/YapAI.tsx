import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { PageHeading, ScopeSelect } from "../dashboard/components/Shared";
import { useAliases, useReport } from "../dashboard/hooks";
import type { AIFeature, FeatureOptions } from "../analytics/ai-payload";
import { FEATURES } from "./contracts";
import { apiBase } from "./client";
import { prepare, useAIStore } from "./state";
import { ExcerptEditor } from "./ExcerptEditor";
import { AIResults } from "./Results";
import "./ai.css";
const copy: Record<
  AIFeature,
  { title: string; tag: string; intro: string; symbol: string }
> = {
  summary: {
    title: "YapSummary",
    tag: "THE BIG PICTURE",
    intro: "An evidence-linked reading of the aggregate snapshot.",
    symbol: "✳",
  },
  participants: {
    title: "YapProfiles",
    tag: "THE VOICES",
    intro: "Observable contributions, without personality diagnoses.",
    symbol: "◒",
  },
  awards: {
    title: "AI Awards",
    tag: "CREATIVE CREDIT",
    intro:
      "Playful titles grounded in supplied counts. Separate from measured YapAwards.",
    symbol: "✦",
  },
  roast: {
    title: "YapRoast",
    tag: "A LITTLE HEAT",
    intro:
      "Opt-in jokes about chat activity. No sensitive inferences or personal attacks.",
    symbol: "✹",
  },
  lore: {
    title: "YapLore",
    tag: "THE QUALIFIED LORE",
    intro:
      "Honest highlights from aggregates. Real topics and expressions remain unknown.",
    symbol: "✎",
  },
  wrapped: {
    title: "AI Wrapped",
    tag: "A DIFFERENT TELLING",
    intro:
      "A narrative layer beside your deterministic recap, never a replacement.",
    symbol: "〰",
  },
};
const defaults: { [F in AIFeature]: FeatureOptions[F] } = {
  summary: { length: "short" },
  participants: { focus: "balanced" },
  awards: { count: 3 },
  roast: { intensity: "gentle", format: "report" },
  lore: { maxThemes: 3 },
  wrapped: { maxSlides: 4, style: "warm" },
};
export default function YapAI() {
  const r = useReport(),
    aliases = useAliases(),
    state = useAIStore(),
    [feature, setFeature] = useState<AIFeature>("summary"),
    [options, setOptions] = useState(defaults),
    [selected, setSelected] = useState("all"),
    [now, setNow] = useState(() => Date.now()),
    prepared = useMemo(
      () => prepare(feature, options[feature], r, state.excerpts, feature === "roast" && state.shareExcerpts),
      [feature, options, r, state.excerpts, state.shareExcerpts],
    ),
    entry = state.entries[feature],
    caps = state.capabilities,
    busy = Object.values(state.entries).some((e) => e?.status === "loading"),
    title = copy[feature];
  useEffect(() => {
    if (!entry?.error?.retryAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [entry?.error?.retryAt]);
  const cooldown = Math.max(
    0,
    Math.ceil(((entry?.error?.retryAt ?? 0) - now) / 1000),
  );
  let destination: string;
  try {
    destination = apiBase() || "This application’s origin (/api)";
  } catch {
    destination = "Invalid API URL configuration";
  }
  const change = (value: FeatureOptions[AIFeature]) => {
    setOptions((o) => ({ ...o, [feature]: value }));
    state.allow(false);
  };
  const canSend =
    !!caps &&
    caps.status === "configured" &&
    caps.features.some((f) => f.id === feature && f.enabled) &&
    prepared.status === "ready" &&
    state.consent &&
    !busy &&
    !cooldown;
  return (
    <>
      <PageHeading
        eyebrow="OPTIONAL AI. ALWAYS YOUR CALL."
        title="A little perspective. With permission."
        description="Your deterministic report is already complete. YapAI sends anonymous statistics and only the excerpts you separately approve to the identified provider when you explicitly ask."
      />
      <section className="ai-connect">
        <div>
          <span className="eyebrow">CHECK FIRST. SEND LATER.</span>
          <h2>
            {caps
              ? `${caps.provider} / ${caps.model ?? "no model"}`
              : "AI is off until you ask."}
          </h2>
          <p>
            {caps
              ? `Backend status: ${caps.status}. Configured does not guarantee provider availability.`
              : "Checking availability sends no conversation statistics. It does not generate insights."}
          </p>
          <p className="ai-destination">Backend destination: {destination}</p>
        </div>
        <button
          className="button secondary"
          disabled={state.checking || busy}
          onClick={() => void state.check()}
        >
          {state.checking
            ? "Checking…"
            : caps
              ? "Refresh provider information"
              : "Check AI availability"}
        </button>
      </section>
      {state.connectionError && (
        <p className="ai-error" role="alert">
          {state.connectionError} Use the check button to retry; nothing retries
          automatically.
        </p>
      )}
      <div className="ai-feature-tabs" role="group" aria-label="YapAI features">
        {FEATURES.map((f) => (
          <button
            key={f}
            aria-pressed={feature === f}
            onClick={() => {
              setFeature(f);
              state.allow(false);
            }}
          >
            <span aria-hidden="true">{copy[f].symbol}</span>
            {copy[f].title}
          </button>
        ))}
      </div>
      <section className={`ai-feature-intro ai-intro-${feature}`}>
        <span aria-hidden="true">{title.symbol}</span>
        <div>
          <p className="eyebrow">{title.tag}</p>
          <h2>{title.title}</h2>
          <p>{title.intro}</p>
        </div>
      </section>
      {caps && !caps.features.find((f) => f.id === feature)?.enabled && (
        <p className="session-note" role="status">
          {title.title} is disabled by the release configuration. No generation
          request can be sent. Deterministic analytics remain available.
        </p>
      )}
      <details className="ai-method-note">
        <summary>How these insights are made</summary>
        <p className="ai-scope-note">
        {feature === "roast" && options.roast.format === "report"
          ? "Report edition: verified facts and optional exact excerpts anchor AI-written hypothetical comic scenes. Commentary is entertainment, not a personality assessment. Message samples do not establish recurring behavior or real-world events."
          : "Evidence-selected edition: AI chooses approved facts and reviewed editorial frames. Exact numbers and factual wording are resolved programmatically; this is not free-form model-written analysis."}
        </p>
      </details>
      <div className="ai-options" aria-label="Feature options">
        {feature === "roast" && (
          <label className="field">
            Roast format
            <select value={options.roast.format} onChange={e => change({ ...options.roast, format: e.target.value as "brief" | "report" })}>
              <option value="report">Full report</option>
              <option value="brief">Quick one-liners</option>
            </select>
          </label>
        )}
        {feature === "summary" && (
          <label className="field">
            Summary length
            <select
              value={options.summary.length}
              onChange={(e) =>
                change({ length: e.target.value as "short" | "standard" })
              }
            >
              <option value="short">Short</option>
              <option value="standard">Standard</option>
            </select>
          </label>
        )}
        {feature === "participants" && (
          <label className="field">
            Profile focus
            <select
              value={options.participants.focus}
              onChange={(e) =>
                change({
                  focus: e.target.value as "activity" | "sharing" | "balanced",
                })
              }
            >
              <option value="balanced">Balanced</option>
              <option value="activity">Activity</option>
              <option value="sharing">
                Sharing · limited to global counts
              </option>
            </select>
          </label>
        )}
        {feature === "awards" && (
          <label className="field">
            Maximum creative awards
            <input
              type="number"
              min={1}
              max={10}
              value={options.awards.count}
              onChange={(e) => change({ count: Number(e.target.value) })}
            />
          </label>
        )}
        {feature === "roast" && (
          <label className="field">
            Roast intensity
            <select
              value={options.roast.intensity}
              onChange={(e) =>
                change({ intensity: e.target.value as "gentle" | "playful" })
              }
            >
              <option value="gentle">Gentle</option>
              <option value="playful">Playful</option>
            </select>
          </label>
        )}
        {feature === "lore" && (
          <label className="field">
            Maximum themes
            <input
              type="number"
              min={1}
              max={8}
              value={options.lore.maxThemes}
              onChange={(e) => change({ maxThemes: Number(e.target.value) })}
            />
          </label>
        )}
        {feature === "wrapped" && (
          <>
            <label className="field">
              Maximum narrative slides
              <input
                type="number"
                min={1}
                max={10}
                value={options.wrapped.maxSlides}
                onChange={(e) =>
                  change({
                    ...options.wrapped,
                    maxSlides: Number(e.target.value),
                  })
                }
              />
            </label>
            <label className="field">
              Narrative style
              <select
                value={options.wrapped.style}
                onChange={(e) =>
                  change({
                    ...options.wrapped,
                    style: e.target.value as "warm" | "playful",
                  })
                }
              >
                <option value="warm">Warm</option>
                <option value="playful">Playful</option>
              </select>
            </label>
          </>
        )}
        {(feature === "participants" || feature === "roast") && (
          <ScopeSelect
            report={r}
            aliases={aliases}
            value={selected}
            onChange={setSelected}
          />
        )}
      </div>
      {(feature === "participants" || feature === "roast") && (
        <p className="ai-scope-note">
          Participant selection filters received items locally. The outgoing
          payload still contains the full anonymous roster and aggregate counts;
          it does not request an invented participant-specific statistic.
        </p>
      )}
      {feature === "roast" && options.roast.format === "report" && (
        <ExcerptEditor busy={busy} />
      )}
      <section
        className="ai-consent"
        aria-label="AI consent and payload review"
      >
        <div>
          <p className="eyebrow">BEFORE ANY GENERATION</p>
          <h3>Know what leaves this device.</h3>
          <ul>
            <li>
              Anonymous IDs p1…p{r.participants.length} and authored counts.
            </li>
            <li>
              Conversation type, total authored messages, media messages and
              link-containing messages.
            </li>
            <li>
              Conversation-wide active days, only when timestamp coverage
              supports them.
            </li>
            <li>
              The selected feature’s options and explicit consent declaration.
            </li>
          </ul>
          <p>
            Source names, aliases and filenames are not included in the aggregate snapshot. Only excerpts you separately approve are added; review their redacted preview and exact outgoing JSON. Provider interpretations can still be wrong.
          </p>
        </div>
        <div className="ai-privacy-explainer">
          <h3>External processing, explicit permission.</h3>
          <p>
            {caps?.externalProcessing === false
              ? "This backend reports a local/mock provider; results will be labeled accordingly."
              : "Your backend forwards this snapshot to the identified external provider. Its policies and account settings govern retention; YapStats cannot verify account-level settings."}
          </p>
          {caps?.provider === "groq" ? (
            <p>
              Groq documents default non-retention of inference content, with
              reliability/abuse exceptions up to 30 days and separate usage
              metadata retention. Account-level zero-retention settings are not
              verified here.{" "}
              <a
                href="https://console.groq.com/docs/your-data"
                target="_blank"
                rel="noreferrer"
              >
                Read Groq’s data policy
              </a>
              .
            </p>
          ) : (
            <p>
              Review the active provider’s retention policy before sending.{" "}
              <a
                href={
                  caps?.provider === "openai"
                    ? "https://platform.openai.com/docs/guides/your-data"
                    : caps?.provider === "gemini"
                      ? "https://ai.google.dev/gemini-api/terms"
                      : "https://console.groq.com/docs/your-data"
                }
                target="_blank"
                rel="noreferrer"
              >
                Provider data policy
              </a>
              .
            </p>
          )}
          <p>
            The backend declares no server persistence. Withdraw consent to
            cancel pending work and clear session responses; withdrawal cannot
            undo a transmission already made.
          </p>
          {feature !== "roast" && <><label className="ai-excerpts-disabled">
            <input type="checkbox" disabled checked={false} readOnly /> Separate
            excerpt consent · unavailable
          </label>
          <p>
            Raw messages are not retained by this interface. Excerpt-based
            analysis stays unavailable for this feature.
          </p></>}
        </div>
        {prepared.status === "ready" ? (
          <details className="ai-payload">
            <summary>
              Inspect exact outgoing JSON · {prepared.byteLength} bytes
            </summary>
            <pre>{JSON.stringify(prepared.request, null, 2)}</pre>
            <p>
              The consent flag describes the request that would be sent. This
              local preview sends nothing.
            </p>
          </details>
        ) : (
          <p role="alert">
            {prepared.code === "INVALID_OPTIONS"
              ? "Choose valid options before generating."
              : "This report cannot be sent under the existing contract: 1–100 labels, with supported conversation type and valid totals. No participants will be silently dropped."}
          </p>
        )}
        <label className="ai-consent-check">
          <input
            type="checkbox"
            checked={state.consent}
            disabled={
              !caps ||
              caps.status !== "configured" ||
              !caps.features.some((f) => f.id === feature && f.enabled) ||
              busy ||
              prepared.status !== "ready"
            }
            onChange={(e) => state.allow(e.target.checked)}
          />{" "}
          I reviewed the outgoing data and consent to{" "}
          {caps?.provider ?? "the identified provider"} /{" "}
          {caps?.model ?? "the identified model"} processing this request.
        </label>
        <div className="button-row">
          <button
            className="button primary"
            disabled={!canSend}
            onClick={() => void state.generate(feature, options[feature])}
          >
            Generate {title.title} / show cached
          </button>
          {entry?.result && (
            <button
              className="button secondary"
              disabled={!canSend}
              onClick={() =>
                void state.generate(feature, options[feature], true)
              }
            >
              Regenerate · new request
            </button>
          )}
          <button className="button ghost" onClick={() => state.withdraw()}>
            Withdraw consent & clear AI data
          </button>
          <button
            className="button ghost"
            disabled={!state.cacheSize && !busy}
            onClick={() => state.clear()}
          >
            Clear cached responses ({state.cacheSize})
          </button>
        </div>
        <p className="ai-small">
          Consent is cleared after every generation action. Identical saved
          results may be reused from this session; regeneration sends a new
          request. No automatic generation or frontend retries.
        </p>
      </section>
      {entry?.status === "loading" && (
        <div className="ai-loading" role="status">
          <span className="ai-orbit" aria-hidden="true">
            ✳
          </span>
          <div>
            <h3>Waiting for an AI interpretation…</h3>
            <p>Your local analytics remain available.</p>
          </div>
          <button
            className="button secondary"
            onClick={() => state.cancel(feature)}
          >
            Cancel request
          </button>
        </div>
      )}
      {(entry?.status === "failure" || entry?.status === "cancelled") && (
        <div className="ai-error" role="alert">
          <h3>
            {entry.status === "cancelled"
              ? "Request cancelled."
              : "No AI result accepted."}
          </h3>
          <p>{entry.error?.message}</p>
          {entry.error?.requestId && (
            <p>
              Request ID: <code>{entry.error.requestId}</code>
            </p>
          )}
          {cooldown > 0 && (
            <p>
              Retry available in approximately {cooldown} seconds. There is no
              automatic retry.
            </p>
          )}
          <p>Review consent and use Generate to retry explicitly.</p>
        </div>
      )}
      {entry?.status === "success" && (
        <AIResults entry={entry} selected={selected} />
      )}
      <div className="celebrate-entry">
        <Link className="button secondary" to="/app/dashboard">
          Back to deterministic analytics
        </Link>
        <Link className="button secondary" to="/app/awards">
          Measured YapAwards
        </Link>
        <Link className="button secondary" to="/app/wrapped">
          Local YapWrapped
        </Link>
      </div>
    </>
  );
}
