import { reportParts } from "./report-validation";
import type { AIResponse } from "./contracts";
import type { Entry } from "./state";
import { displayName } from "../celebrate/model";
import { useAliases, useReport } from "../dashboard/hooks";
import { number } from "../dashboard/presentation";
export function AIResults({
  entry,
  selected,
}: {
  entry: Entry;
  selected: string;
}) {
  const r = useReport(),
    aliases = useAliases(),
    result = entry.result;
  if (!result) return null;
  const name = (id: string | null) =>
    id === null
      ? "The conversation"
      : entry.mapping?.[id]
        ? displayName(r, aliases, entry.mapping[id])
        : id;
  const text = (s: string) => s.replace(/\bp[1-9]\d{0,2}\b/gu, id => entry.mapping?.[id] ? name(id) : id); // React escapes provider text; never HTML/Markdown or executable links.
  const evidence = (refs: readonly string[]) => (
    <details className="ai-evidence">
      <summary>Inspect supporting evidence</summary>
      <ul>
        {refs.map((ref) => {
          const stats = entry.payload!.conversation.statistics,
            id = ref.startsWith("stats.participantCounts.")
              ? ref.slice("stats.participantCounts.".length)
              : null,
            value = id
              ? stats.participantCounts.find((p) => p.participantId === id)
                  ?.messageCount
              : stats[
                  ref.slice(6) as
                    | "totalMessages"
                    | "activeDays"
                    | "mediaMessages"
                    | "linkMessages"
                ];
          const excerpt = entry.payload?.conversation.excerpts.find(e => `excerpts.${e.id}` === ref);
          if (excerpt) return <li key={ref}><code>{ref}</code><span>{name(excerpt.participantId)} · selected sample</span><blockquote>{text(excerpt.text)}</blockquote></li>;
          return (
            <li key={ref}>
              <code>{ref}</code>
              <span>
                {id
                  ? `${name(id)} authored messages`
                  : ref === "stats.linkMessages"
                    ? "Link-containing messages (not URL occurrences)"
                    : ref === "stats.mediaMessages"
                      ? "Media message records"
                      : ref === "stats.activeDays"
                        ? "Conversation-wide active local days"
                        : "Authored messages"}
                :{" "}
                <strong>
                  {typeof value === "number" ? number(value) : "Not supplied"}
                </strong>
              </span>
            </li>
          );
        })}
      </ul>
      <p>
        References exist in the sent snapshot. This does not prove that the AI’s
        interpretation is correct.
      </p>
    </details>
  );
  const matches = (id: string | null) =>
    selected === "all" || id === null || entry.mapping?.[id] === selected;
  let body: React.ReactNode;
  switch (result.feature) {
    case "summary":
      body = (
        <>
          <div className="ai-summary-hero">
            <span className="ai-result-mark">✳</span>
            <h2>{text(result.data.overview)}</h2>
          </div>
          <div className="ai-observation-grid">
            {result.data.highlights.map((o, i) => (
              <article key={i}>
                <span className="eyebrow">OBSERVED PATTERN</span>
                <p>{text(o.text)}</p>
                {evidence(o.evidence)}
              </article>
            ))}
          </div>
          {!result.data.highlights.length && (
            <p>No evidence-backed highlights were returned.</p>
          )}
        </>
      );
      break;
    case "participants": {
      const shown = result.data.participants.filter((p) =>
        matches(p.participantId),
      );
      body = (
        <div className="ai-profile-grid">
          {shown.map((p) => (
            <article key={p.participantId}>
              <span className="eyebrow">
                ACTIVITY PORTRAIT · {p.participantId}
              </span>
              <h2>{name(p.participantId)}</h2>
              {p.observations.map((o, i) => (
                <div key={i}>
                  <p>{text(o.text)}</p>
                  {evidence(o.evidence)}
                </div>
              ))}
              {!p.observations.length && (
                <p>No supported observations were returned for this label.</p>
              )}
            </article>
          ))}
          {!shown.length && (
            <p>
              No profile was returned for this selection. No missing insight has
              been invented.
            </p>
          )}
        </div>
      );
      break;
    }
    case "awards":
      body = (
        <>
          <p className="session-note">
            AI creative titles are entertainment. They are separate from
            deterministic YapAwards and never replace measured winners.
          </p>
          <div className="ai-creative-awards">
            {result.data.awards.map((a, i) => (
              <article key={i}>
                <span className="eyebrow">AN AI-IMAGINED TITLE</span>
                <h2>{text(a.title)}</h2>
                <strong>{name(a.participantId)}</strong>
                <p>{text(a.description)}</p>
                {evidence(a.evidence)}
              </article>
            ))}
          </div>
          {!result.data.awards.length && (
            <p>No supported creative awards were returned.</p>
          )}
        </>
      );
      break;
    case "roast":
      body = (
        <>
          <div className="ai-roast-intro">
            <span aria-hidden="true">✹</span>
            <h2>{text(result.data.intro)}</h2>
          </div>
          <div className={`ai-roast-lines ${(entry.payload?.options as { format?: string })?.format === "report" ? "ai-roast-report" : ""}`}>
            {result.data.lines
              .filter((l) => matches(l.participantId))
              .map((l, i) => (
                <article key={i}>
                  <span className="eyebrow">{l.participantId === null ? (i === 0 ? "OPENING VERDICT" : "THE FINAL WORD") : "THE PARTICIPANT CHAPTER"}</span>
                  <h3>{l.participantId === null ? (i === 0 ? "Setting the scene." : "Curtain call.") : name(l.participantId)}</h3>
                  {((entry.payload?.options as { format?: string })?.format === "report" && entry.payload ? (() => { const parts = reportParts(l.text, l.participantId, entry.payload!); return parts ? [parts.fact, ...(parts.quote ? [parts.quote.text] : []), ...parts.paragraphs] : [l.text]; })() : l.text.split(/\n\n/u)).map((paragraph, j) => <p key={j} className={j === 0 ? "ai-roast-fact" : paragraph.startsWith("Selected excerpt") ? "ai-roast-quote" : undefined}>{text(paragraph)}</p>)}
                  {evidence(l.evidence)}
                </article>
              ))}
          </div>
          {!result.data.lines.filter((l) => matches(l.participantId))
            .length && <p>No supported roast lines for this selection.</p>}
        </>
      );
      break;
    case "lore":
      body = (
        <>
          <p className="session-note">
            Aggregate-only edition: recurring expressions, real topics, events
            and relationship narratives are not established by these counts. An
            empty result is valid.
          </p>
          <div className="ai-lore-grid">
            {result.data.themes.map((t, i) => (
              <article key={i}>
                <span className="eyebrow">A QUALIFIED OBSERVATION</span>
                <h2>{text(t.title)}</h2>
                <p>{text(t.description)}</p>
                {evidence(t.evidence)}
              </article>
            ))}
          </div>
          {!result.data.themes.length && (
            <div className="ai-honest-empty">
              <h2>The lore stays between you.</h2>
              <p>
                These aggregates cannot establish recurring expressions or
                topics. No themes were invented.
              </p>
            </div>
          )}
        </>
      );
      break;
    case "wrapped":
      body = (
        <>
          <header className="ai-wrapped-heading">
            <p className="eyebrow">AI NARRATIVE · OBSERVED EXPORT ONLY</p>
            <h2>{text(result.data.headline)}</h2>
          </header>
          <div className="ai-wrapped-slides">
            {result.data.slides.map((s, i) => (
              <article key={i}>
                <span className="eyebrow">{name(s.participantId)}</span>
                <h3>{text(s.title)}</h3>
                <p>{text(s.body)}</p>
                {evidence(s.evidence)}
              </article>
            ))}
          </div>
          {!result.data.slides.length && (
            <p>No supported narrative slides were returned.</p>
          )}
        </>
      );
      break;
  }
  return (
    <section
      className={`ai-results ai-result-${result.feature}`}
      aria-label="AI-generated result"
    >
      <div className="ai-result-meta">
        <span className="badge purple">
          {result.meta.mock
            ? "MOCK DEVELOPMENT RESULT"
            : result.feature === "roast" && (entry.payload?.options as { format?: string })?.format === "report" ? "AI-WRITTEN · EVIDENCE-ANCHORED" : "AI-SELECTED · REVIEWED FRAMES"}
        </span>
        <span>
          {result.meta.provider} / {result.meta.model} · prompt{" "}
          {result.meta.promptVersion}
        </span>
        <span>
          {entry.cached
            ? "From session cache · no new generation"
            : `${number(result.latencyMs)} ms client round trip`}
        </span>
      </div>
      <details className="ai-snapshot">
        <summary>Request details and sent options</summary>
        <p>
          Request ID: <code>{result.requestId}</code>
        </p>
        <p>
          Options: <code>{JSON.stringify(entry.payload?.options)}</code>
        </p>
        {result.rateLimit && (
          <p>
            Backend rate limit: <code>{result.rateLimit}</code>
          </p>
        )}
        <p>Token usage is not exposed by the current API.</p>
        <ul>
          {Object.entries(entry.mapping ?? {})
            .slice(0, 100)
            .map(([id]) => (
              <li key={id}>
                {id} = {name(id)}
              </li>
            ))}
        </ul>
      </details>
      {body}
      <aside className="ai-limitations">
        <h3>What this cannot tell you</h3>
        <ul>
          {(result.data as AIResponse["data"]).limitations.map((s, i) => (
            <li key={i}>{text(s)}</li>
          ))}
        </ul>
      </aside>
    </section>
  );
}
