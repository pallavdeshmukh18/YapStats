import { Link } from "react-router";
import { useMemo, useState } from "react";
import { useAppStore } from "../../../app/store";
import { useAliases, useReport } from "../hooks";
import {
  duration,
  labelFor,
  metric,
  metricReason,
  number,
  participantColor,
  participantIndex,
  peakHours,
} from "../presentation";
import {
  Empty,
  Note,
  PageHeading,
  Panel,
  ReferenceRecord,
  ScopeSelect,
  Stats,
} from "../components/Shared";
import { Plot } from "../components/Charts";
export default function Participants() {
  const r = useReport(),
    aliases = useAliases(),
    rename = useAppStore((s) => s.rename),
    [selected, setSelected] = useState<string>(
      r.participants[0]?.participantId ?? "all",
    ),
    [search, setSearch] = useState(""),
    [sort, setSort] = useState("messages"),
    [page, setPage] = useState(0);
  const ordered = useMemo(
    () =>
      r.participants
        .filter((p) =>
          labelFor(r, aliases, p.participantId)
            .toLowerCase()
            .includes(search.toLowerCase()),
        )
        .sort((a, b) => {
          const value = (p: typeof a) =>
            sort === "words"
              ? p.text.words
              : sort === "media"
                ? p.media.total
                : sort === "emoji"
                  ? p.emoji.occurrences
                  : sort === "links"
                    ? p.links.occurrences
                    : p.messages;
          return (
            value(b) - value(a) ||
            participantIndex(r, a.participantId) -
              participantIndex(r, b.participantId)
          );
        }),
    [r, aliases, search, sort],
  );
  const pages = Math.max(1, Math.ceil(ordered.length / 20)),
    current = Math.min(page, pages - 1),
    person = r.participants.find((p) => p.participantId === selected),
    color = person
      ? participantColor(participantIndex(r, person.participantId))
      : "#C4F82A";
  const compare = useMemo(
    () =>
      ordered.slice(0, 12).map((p) => ({
        id: p.participantId,
        name: labelFor(r, aliases, p.participantId),
        count: p.messages,
        color: participantColor(participantIndex(r, p.participantId)),
      })),
    [ordered, r, aliases],
  );
  return (
    <>
      <div className="celebrate-entry">
        <Link
          className="button secondary"
          to={`/app/awards?participant=${encodeURIComponent(selected)}`}
        >
          Explore YapAwards
        </Link>
        <Link className="button secondary" to="/app/wrapped">
          Play YapWrapped
        </Link>
        <Link
          className="button secondary"
          to={`/app/cards?template=contribution&participant=${encodeURIComponent(selected)}`}
        >
          Create a share card
        </Link>
      </div>
      <PageHeading
        eyebrow="THE PEOPLE BEHIND THE PINGS."
        title="Every voice, counted."
        description="Compare the labels in your export. Equal message totals share a rank; aliases never change source identity."
      />
      <Panel
        title="Who’s bringing the yap?"
        description="Choose a sort and inspect the full comparison. Search changes this list only, not the report totals."
      >
        <div className="analytics-toolbar">
          <label className="inline-select">
            Find a participant
            <input
              value={search}
              placeholder="Search display names"
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
          </label>
          <label className="inline-select">
            Sort comparison
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(0);
              }}
            >
              <option value="messages">Messages</option>
              <option value="words">Words</option>
              <option value="media">Media</option>
              <option value="emoji">Emoji</option>
              <option value="links">URL occurrences</option>
            </select>
          </label>
        </div>
        {ordered.length ? (
          <>
            <div className="table-scroll">
              <table className="participant-table">
                <caption>
                  Participant comparison · {number(ordered.length)} matching
                  labels
                </caption>
                <thead>
                  <tr>
                    {[
                      "Rank",
                      "Participant",
                      "Messages",
                      "Contribution",
                      "Words",
                      "Graphemes",
                      "Avg. graphemes",
                      "Emoji",
                      "Media",
                      "Link messages",
                      "URL occurrences",
                      "Active days",
                      "Initiations",
                      "Median turn gap",
                    ].map((label) => (
                      <th key={label} scope="col">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ordered.slice(current * 20, (current + 1) * 20).map((p) => (
                    <tr
                      key={p.participantId}
                      className={
                        selected === p.participantId ? "selected-row" : ""
                      }
                    >
                      <td>{p.activityRank ?? "—"}</td>
                      <th scope="row">
                        <button
                          className="participant-pick"
                          onClick={() => setSelected(p.participantId)}
                        >
                          <i
                            style={{
                              background: participantColor(
                                participantIndex(r, p.participantId),
                              ),
                            }}
                          />
                          {labelFor(r, aliases, p.participantId)}
                        </button>
                      </th>
                      <td>{number(p.messages)}</td>
                      <td>
                        {p.contributionPercent.status === "available"
                          ? `${metric(p.contributionPercent)}%`
                          : "Unavailable"}
                      </td>
                      <td>{number(p.text.words)}</td>
                      <td>{number(p.text.characters)}</td>
                      <td>{metric(p.text.averageCharacters)}</td>
                      <td>{number(p.emoji.occurrences)}</td>
                      <td>{number(p.media.total)}</td>
                      <td>{number(p.links.messages)}</td>
                      <td>{number(p.links.occurrences)}</td>
                      <td>{number(p.activity.daily.length)}</td>
                      <td>{number(p.dynamics.sessionInitiations)}</td>
                      <td>{metric(p.dynamics.turnGaps.medianMs, duration)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination">
              <button disabled={!current} onClick={() => setPage(current - 1)}>
                Previous participants
              </button>
              <span>
                Page {current + 1} / {pages}
              </span>
              <button
                disabled={current === pages - 1}
                onClick={() => setPage(current + 1)}
              >
                Next participants
              </button>
            </div>
            <Note>
              Contributions use all authored messages. Turn gaps are incoming
              adjacent-turn observations, never confirmed direct replies.
            </Note>
          </>
        ) : (
          <Empty>No matching participants.</Empty>
        )}
      </Panel>
      <div className="analytics-two">
        <Panel
          title="Message contribution comparison"
          description="Up to 12 matching labels in the current sort. The table contains everyone."
        >
          <div className="participant-comparison">
            {compare.map((p) => (
              <div key={p.id}>
                <span>{p.name}</span>
                <div>
                  <i
                    style={{
                      width: `${r.overview.totalMessages ? (p.count / r.overview.totalMessages) * 100 : 0}%`,
                      background: p.color,
                    }}
                  />
                </div>
                <strong>{number(p.count)}</strong>
              </div>
            ))}
          </div>
          {!compare.length && <Empty />}
        </Panel>
        <Panel title="Take a closer look.">
          <ScopeSelect
            report={r}
            aliases={aliases}
            value={selected}
            onChange={setSelected}
          />
          {person ? (
            <>
              <label className="field">
                Local display alias
                <input
                  maxLength={60}
                  value={aliases[person.participantId] ?? ""}
                  placeholder={labelFor(r, {}, person.participantId)}
                  onChange={(e) => rename(person.participantId, e.target.value)}
                />
              </label>
              <p className="participant-detail-name" style={{ color }}>
                {labelFor(r, aliases, person.participantId)}
              </p>
              <Stats
                items={[
                  {
                    label: "Average words / text message",
                    value: metric(person.text.averageWords),
                    note: metricReason(person.text.averageWords),
                  },
                  {
                    label: "Peak local hours",
                    value: peakHours(person.activity),
                  },
                  {
                    label: "Sessions participated",
                    value: number(person.dynamics.sessionParticipations),
                  },
                  {
                    label: "Exact turn-gap samples",
                    value: number(person.dynamics.turnGaps.samples),
                  },
                ]}
              />
              <ReferenceRecord
                label="Longest text"
                value={
                  person.text.longestMessages
                    ? `${number(person.text.longestMessages.value)} graphemes`
                    : "Unavailable"
                }
                ties={person.text.longestMessages?.ties}
              />
              <ReferenceRecord
                label="Longest same-sender run"
                value={
                  person.dynamics.consecutive.longest
                    ? `${number(person.dynamics.consecutive.longest.value)} messages`
                    : "Unavailable"
                }
                ties={person.dynamics.consecutive.longest?.ties}
              />
              <ReferenceRecord
                label="Longest active streak"
                value={`${number(person.streaks.longestDays)} days`}
              />
              <Note>
                Aliases stay in memory. Clearing or refreshing removes them.
              </Note>
            </>
          ) : (
            <Empty>Select a participant for individual records.</Empty>
          )}
        </Panel>
      </div>
      {person && (
        <Panel
          title="Their local hours."
          description={`${labelFor(r, aliases, person.participantId)} · precomputed activity, not a recalculation of the whole chat.`}
        >
          <Plot
            data={person.activity.hourly.map((count, i) => ({
              name: `${String(i).padStart(2, "0")}:00`,
              count,
            }))}
            kind="bar"
            title="Participant hourly activity"
            series={[
              {
                key: "count",
                label: labelFor(r, aliases, person.participantId),
                color,
              },
            ]}
          />
        </Panel>
      )}
    </>
  );
}
