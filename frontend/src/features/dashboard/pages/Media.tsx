import { Link } from "react-router";
import { useMemo, useState } from "react";
import { useAliases, useReport } from "../hooks";
import {
  frequencyPoints,
  labelFor,
  number,
  PALETTE,
  participantColor,
  participantIndex,
} from "../presentation";
import {
  Empty,
  Note,
  PageHeading,
  Panel,
  Ranking,
  ScopeSelect,
  Stats,
} from "../components/Shared";
import { Plot } from "../components/Charts";
export default function Media() {
  const r = useReport(),
    aliases = useAliases(),
    [scope, setScope] = useState("all"),
    [page, setPage] = useState(0),
    person = r.participants.find((p) => p.participantId === scope),
    media = person?.media ?? r.media,
    links = person?.links ?? r.links;
  const scopeSeries = useMemo(
    () => [
      {
        key: "count",
        label: scope === "all" ? "media messages" : labelFor(r, aliases, scope),
        color:
          scope === "all"
            ? "#C4F82A"
            : participantColor(participantIndex(r, scope)),
      },
    ],
    [r, aliases, scope],
  );
  const types = useMemo(
      () => Object.entries(media.byType).filter(([, count]) => count > 0),
      [media],
    ),
    timeline = useMemo(() => frequencyPoints(media.daily), [media]),
    pages = Math.max(1, Math.ceil(r.participants.length / 20));
  return (
    <>
      <div className="celebrate-entry">
        <Link className="button secondary" to="/app/awards">
          Explore YapAwards
        </Link>
        <Link className="button secondary" to="/app/wrapped">
          Play YapWrapped
        </Link>
        <Link className="button secondary" to="/app/cards">
          Create a share card
        </Link>
      </div>
      <PageHeading
        eyebrow="THE THINGS YOU SEND ALONG."
        title="More than words."
        description="Media envelopes and accepted URLs. No remote attachment, link preview, or external content is loaded."
      >
        <ScopeSelect
          report={r}
          aliases={aliases}
          value={scope}
          onChange={setScope}
        />
      </PageHeading>
      <Stats
        items={[
          { label: "Media messages", value: number(media.total) },
          { label: "Messages with links", value: number(links.messages) },
          { label: "URL occurrences", value: number(links.occurrences) },
          { label: "Unique URLs", value: number(links.unique) },
        ]}
      />
      <div className="analytics-two">
        <Panel
          title="What made it into the chat."
          description="The known subtype on each authored media envelope."
        >
          {types.length ? (
            <>
              <div
                className="media-stack"
                role="img"
                aria-label={types
                  .map(([type, count]) => `${type}: ${number(count)}`)
                  .join(", ")}
              >
                {types.map(([type, count], i) => (
                  <span
                    key={type}
                    style={{
                      flex: count,
                      background: PALETTE[i % PALETTE.length],
                    }}
                    title={`${type}: ${count}`}
                  />
                ))}
              </div>
              <ul className="media-types">
                {types.map(([type, count], i) => (
                  <li key={type}>
                    <i style={{ background: PALETTE[i % PALETTE.length] }} />
                    <span>{type}</span>
                    <strong>{number(count)}</strong>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <Empty>No classified media envelopes.</Empty>
          )}
          <Note>
            Audio stays audio, not an inferred voice note. Omitted contents
            cannot be reconstructed. Captions contribute text separately.
          </Note>
        </Panel>
        <Panel title="The media timeline.">
          <Plot
            data={timeline}
            title="Daily classified media"
            series={scopeSeries}
            unit="media messages"
          />
        </Panel>
        <Panel
          title="Where the links point."
          description="Hostname frequency by accepted URL occurrence. These are plain text, not clickable previews."
        >
          <Ranking data={links.domains} unit="URL occurrences" />
          <Note>
            Different paths/queries can be unique URLs on one domain. Multiple
            URLs in one message count once as a link message.
          </Note>
        </Panel>
        <Panel title="Link sharing, with context.">
          <div className="link-metric-art">
            <strong>{number(links.occurrences)}</strong>
            <span>
              URLs across <b>{number(links.messages)}</b> link-containing
              messages.
            </span>
          </div>
          <Note>
            Normalization handles host case, common trailing punctuation and
            www. Bare domains, emails and invalid candidates are excluded. A URL
            occurrence is not a unique page visit or endorsement.
          </Note>
        </Panel>
      </div>
      <Panel
        title="Who shares what."
        description="Whole-conversation participant comparison. The selector above does not change this table."
      >
        {r.participants.length ? (
          <>
            <div className="table-scroll">
              <table>
                <caption>Participant media and link contributions</caption>
                <thead>
                  <tr>
                    {[
                      "Participant",
                      "Media",
                      "Link messages",
                      "URL occurrences",
                      "Unique URLs",
                    ].map((h) => (
                      <th scope="col" key={h}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {r.participants.slice(page * 20, (page + 1) * 20).map((p) => (
                    <tr key={p.participantId}>
                      <th scope="row">
                        <span className="participant-label">
                          <i
                            style={{
                              background: participantColor(
                                participantIndex(r, p.participantId),
                              ),
                            }}
                          />
                          {labelFor(r, aliases, p.participantId)}
                        </span>
                      </th>
                      <td>{number(p.media.total)}</td>
                      <td>{number(p.links.messages)}</td>
                      <td>{number(p.links.occurrences)}</td>
                      <td>{number(p.links.unique)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pages > 1 && (
              <div className="pagination">
                <button disabled={!page} onClick={() => setPage(page - 1)}>
                  Previous sharing
                </button>
                <span>
                  Page {page + 1} / {pages}
                </span>
                <button
                  disabled={page >= pages - 1}
                  onClick={() => setPage(page + 1)}
                >
                  Next sharing
                </button>
              </div>
            )}
          </>
        ) : (
          <Empty />
        )}
      </Panel>
    </>
  );
}
