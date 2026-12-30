import { useAliases, useReport } from "../dashboard/hooks";
import { useAIStore } from "./state";
import { redactExcerpt } from "./excerpts";

export function ExcerptEditor({ busy }: { busy: boolean }) {
  const state = useAIStore(), r = useReport(), aliases = useAliases();
  const mapping = Object.fromEntries(r.participants.map((p, i) => [p.participantId, `p${i + 1}`]));
  const redact = (text: string) => redactExcerpt(text, aliases, mapping);
  const share = (value: boolean) => {
    if (value) state.editExcerpts(state.excerpts.map(item => ({ ...item, text: redact(item.text) })));
    state.allowExcerpts(value);
  };
  return (
    <section className="ai-excerpt-editor" aria-label="Optional message excerpts">
      <div className="ai-excerpt-heading">
        <div>
          <span className="eyebrow">OPTIONAL · YOU CHOOSE WHAT LEAVES</span>
          <h3>Give the roast something to work with.</h3>
        </div>
        <button className="button secondary" disabled={busy || state.excerpts.length >= 6 || !r.participants.length}
          onClick={() => {
            if (!r.participants.length) return;
            state.editExcerpts([...state.excerpts, { participantId: r.participants[0].participantId, text: "" }]);
          }}>
          Add an excerpt
        </button>
      </div>
      <p>
        Add up to six short, representative messages manually. Nothing is read from your export
        automatically. Known display names, links, emails and phone numbers are redacted locally;
        review for nicknames, addresses and other identifying details before sharing.
        Anonymization is best-effort.
      </p>
      {state.excerpts.map((excerpt, i) => (
        <div className="ai-excerpt-row" key={i}>
          <label>
            Speaker for excerpt {i + 1}
            <select disabled={busy} value={excerpt.participantId}
              onChange={e => state.editExcerpts(state.excerpts.map((item, j) => j === i ? {
                ...item,
                participantId: r.participants.find(p => p.participantId === e.target.value)?.participantId ?? item.participantId,
              } : item))}>
              {r.participants.map((p, j) => (
                <option key={p.participantId} value={p.participantId}>
                  {aliases[p.participantId] || `Participant ${j + 1}`}
                </option>
              ))}
            </select>
          </label>
          <label>
            Excerpt {i + 1}
            <textarea disabled={busy} rows={3} maxLength={1000}
              placeholder="Paste a short message, then remove any identifying details."
              value={excerpt.text}
              onChange={e => state.editExcerpts(state.excerpts.map((item, j) => j === i ? { ...item, text: e.target.value } : item))} />
          </label>
          <button className="button ghost" disabled={busy}
            onClick={() => state.editExcerpts(state.excerpts.filter((_, j) => j !== i))}>
            Remove excerpt {i + 1}
          </button>
          <div className="ai-excerpt-preview">
            <strong>Redacted preview · e{i + 1}</strong>
            <p>{redact(excerpt.text) || "No text yet."}</p>
          </div>
        </div>
      ))}
      <label className="ai-consent-check">
        <input type="checkbox" checked={state.shareExcerpts}
          disabled={busy || !state.excerpts.length || state.excerpts.some(e => !e.text.trim())}
          onChange={e => share(e.target.checked)} />
        I separately reviewed the redacted excerpts and consent to sending them to
        {" "}{state.capabilities?.provider ?? "the identified provider"} for this roast.
      </label>
      <p className="ai-small">
        Editing an excerpt revokes both consents and clears cached AI results. Without excerpt
        consent, only anonymous statistics are sent. Full reports cover up to six participants,
        in export order. Each chapter uses the first approved excerpt for that speaker.
      </p>
    </section>
  );
}
