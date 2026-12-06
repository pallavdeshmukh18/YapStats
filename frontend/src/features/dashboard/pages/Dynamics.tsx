import { Link } from "react-router";
import { useMemo, useState } from "react";
import { useAliases, useReport } from "../hooks";
import {
  duration,
  labelFor,
  metric,
  number,
  participantColor,
  participantIndex,
  sessionHistogram,
} from "../presentation";
import { Plot } from "../components/Charts";
import {
  Empty,
  Note,
  PageHeading,
  Panel,
  ReferenceRecord,
  ScopeSelect,
  Stats,
} from "../components/Shared";
export default function Dynamics() {
  const r = useReport(),
    aliases = useAliases(),
    [scope, setScope] = useState("all"),
    [page, setPage] = useState(0),
    [sessionPage, setSessionPage] = useState(0),
    person = r.participants.find((p) => p.participantId === scope),
    d = r.dynamics,
    gaps = person?.dynamics.turnGaps ?? d.turnGaps,
    runs = person?.dynamics.consecutive ?? d.consecutive;
  const scopeSeries = useMemo(
    () => [
      {
        key: "count",
        label:
          scope === "all" ? "exact turn gaps" : labelFor(r, aliases, scope),
        color:
          scope === "all"
            ? "#C4F82A"
            : participantColor(participantIndex(r, scope)),
      },
    ],
    [r, aliases, scope],
  );
  const durationBins = useMemo(
    () =>
      sessionHistogram(
        d.sessions.flatMap((s) =>
          s.durationMs.status === "available" ? [s.durationMs.value] : [],
        ),
        [60000, 300000, 1800000, 3600000, 21600000],
        ["<1 min", "1–5 min", "5–30 min", "30–60 min", "1–6 h", "≥6 h"],
      ),
    [d],
  );
  const messageBins = useMemo(
    () =>
      sessionHistogram(
        d.sessions.map((s) => s.messages),
        [2, 5, 10, 25, 50, 100],
        ["1", "2–4", "5–9", "10–24", "25–49", "50–99", "100+"],
      ),
    [d],
  );
  const gapBins = useMemo(
      () =>
        gaps.histogram.map((bin) => ({
          name: `${duration(bin.fromMs)} – ${bin.toMs === null ? "∞" : duration(bin.toMs)}`,
          count: bin.count,
        })),
      [gaps],
    ),
    pages = Math.max(1, Math.ceil(r.participants.length / 20)),
    sessionPages = Math.max(1, Math.ceil(d.sessions.length / 15));
  return (
    <>
      <div className="celebrate-entry">
        <Link className="button secondary" to="/app/awards">
          Explore YapAwards
        </Link>
        <Link className="button secondary" to="/app/wrapped">
          Play YapWrapped
        </Link>
        <Link className="button secondary" to="/app/cards?template=streak">
          Create a share card
        </Link>
      </div>
      <PageHeading
        eyebrow="THE ART OF THE BACK-AND-FORTH."
        title="Every conversation has a flow."
        description="Source-ordered sessions, turns and pauses. These are adjacent turn gaps, never confirmed direct replies."
      />
      <Stats
        items={[
          { label: "Whole-chat sessions", value: number(d.sessions.length) },
          { label: "Conversational turns", value: number(d.turns) },
          {
            label: "Mean messages / session",
            value: metric(d.messagesPerSession.mean),
          },
          {
            label: "Median session duration",
            value: metric(d.sessionDurations.medianMs, duration),
          },
        ]}
      />
      <Note>
        A new session starts after at least{" "}
        {duration(r.options.sessionInactivityThresholdMs)} of inactivity. The
        first session and uncertain starts have no credited initiator. All gaps
        are local wall-time observations.
      </Note>
      <div className="analytics-two">
        <Panel
          title="How long did the observed sessions last?"
          description={`${number(d.sessionDurations.samples)} exact duration samples. Censored sessions describe only the visible segment.`}
        >
          <Plot
            kind="bar"
            data={durationBins}
            title="Session duration distribution"
            unit="sessions with exact duration"
          />
        </Panel>
        <Panel
          title="Short catch-up or all-day yap?"
          description="Messages in each observed session. Every session contributes once."
        >
          <Plot
            kind="bar"
            data={messageBins}
            title="Messages per session distribution"
            unit="sessions"
          />
        </Panel>
      </div>
      <Panel
        title="The space between turns."
        description="The last message of one sender’s turn to the first message of the next sender’s turn, within the same session."
      >
        <ScopeSelect
          report={r}
          aliases={aliases}
          value={scope}
          onChange={setScope}
        />
        <Stats
          items={[
            { label: "Exact gap samples", value: number(gaps.samples) },
            { label: "Mean turn gap", value: metric(gaps.meanMs, duration) },
            {
              label: "Median turn gap",
              value: metric(gaps.medianMs, duration),
            },
            { label: "90th percentile", value: metric(gaps.p90Ms, duration) },
            { label: "95th percentile", value: metric(gaps.p95Ms, duration) },
            {
              label: "Minimum / maximum",
              value: `${metric(gaps.minimumMs, duration)} / ${metric(gaps.maximumMs, duration)}`,
            },
          ]}
        />
        <Plot
          kind="bar"
          data={gapBins}
          title="Incoming conversational turn gaps"
          series={scopeSeries}
          unit="exact turn gaps"
        />
        <Note>
          Cross-session gaps, uncertain order and minute-only point estimates
          are excluded. Zero is an observed same-second gap, not proof of an
          immediate reply. Selecting a participant changes this gap/run section
          only; session summaries and comparisons remain whole-chat.
        </Note>
      </Panel>
      <div className="analytics-two">
        <Panel title="One more thing… and another.">
          <Stats
            items={[
              { label: "Same-sender runs", value: number(runs.runs) },
              {
                label: "Multi-message runs",
                value: number(runs.multiMessageRuns),
              },
              {
                label: "Extra consecutive messages",
                value: number(runs.extraMessages),
              },
              {
                label: "Longest run",
                value: runs.longest
                  ? `${number(runs.longest.value)} messages`
                  : "Unavailable",
              },
            ]}
          />
          <ReferenceRecord
            label="Longest run ties"
            value={runs.longest ? number(runs.longest.ties) : "Unavailable"}
          />
          <Note>
            Runs stop at session or uncertainty boundaries. This describes
            messaging sequence, not intent.
          </Note>
        </Panel>
        <Panel title="The boundaries we didn’t guess.">
          <Stats
            items={[
              {
                label: "Uncertainty boundaries",
                value: number(d.uncertaintyBoundaries),
              },
              {
                label: "Imprecise gaps excluded",
                value: number(d.impreciseGapsExcluded),
              },
              {
                label: "Eligible dynamics messages",
                value: number(d.eligibleMessages),
              },
              {
                label: "Longest source-order run",
                value: r.records.longestConsecutiveRun
                  ? number(r.records.longestConsecutiveRun.value)
                  : "Unavailable",
              },
            ]}
          />
          <ReferenceRecord
            label="Highest individual session contribution"
            value={
              r.records.highestSessionParticipation
                ? `${number(r.records.highestSessionParticipation.value)} messages`
                : "Unavailable"
            }
            ties={r.records.highestSessionParticipation?.ties}
          />
          <Note>
            Unknown records, invalid times, source fragments and
            backward/overlapping clocks interrupt dynamics. Re-sorting never
            repairs a session.
          </Note>
        </Panel>
      </div>
      <Panel
        title="Who starts, stays, and adds one more thought."
        description="Known initiations only. Ranks in this table are not personality judgments."
      >
        {r.participants.length ? (
          <>
            <div className="table-scroll">
              <table>
                <caption>Participant dynamics comparison</caption>
                <thead>
                  <tr>
                    {[
                      "Participant",
                      "Known starts",
                      "Sessions joined",
                      "Exact gaps",
                      "Median gap",
                      "P95 gap",
                      "Extra messages",
                      "Longest run",
                    ].map((label) => (
                      <th scope="col" key={label}>
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...r.participants]
                    .sort(
                      (a, b) =>
                        b.dynamics.sessionInitiations -
                        a.dynamics.sessionInitiations,
                    )
                    .slice(page * 20, (page + 1) * 20)
                    .map((p) => (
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
                        <td>{number(p.dynamics.sessionInitiations)}</td>
                        <td>{number(p.dynamics.sessionParticipations)}</td>
                        <td>{number(p.dynamics.turnGaps.samples)}</td>
                        <td>
                          {metric(p.dynamics.turnGaps.medianMs, duration)}
                        </td>
                        <td>{metric(p.dynamics.turnGaps.p95Ms, duration)}</td>
                        <td>{number(p.dynamics.consecutive.extraMessages)}</td>
                        <td>
                          {p.dynamics.consecutive.longest?.value ??
                            "Unavailable"}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            {pages > 1 && (
              <div className="pagination">
                <button disabled={!page} onClick={() => setPage(page - 1)}>
                  Previous dynamics
                </button>
                <span>
                  Page {page + 1} / {pages}
                </span>
                <button
                  disabled={page >= pages - 1}
                  onClick={() => setPage(page + 1)}
                >
                  Next dynamics
                </button>
              </div>
            )}
          </>
        ) : (
          <Empty />
        )}
      </Panel>
      <Panel
        title="The observed sessions."
        description="Bounded pages of source-order segments. Censoring is shown rather than hidden."
      >
        {d.sessions.length ? (
          <>
            <div className="table-scroll">
              <table>
                <caption>Session records</caption>
                <thead>
                  <tr>
                    {[
                      "Session",
                      "Messages",
                      "Observed duration",
                      "Known initiator",
                      "Export boundary",
                    ].map((h) => (
                      <th key={h} scope="col">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {d.sessions
                    .slice(sessionPage * 15, (sessionPage + 1) * 15)
                    .map((s) => (
                      <tr key={s.id}>
                        <th scope="row">{s.id}</th>
                        <td>{number(s.messages)}</td>
                        <td>{metric(s.durationMs, duration)}</td>
                        <td>
                          {s.initiator
                            ? labelFor(r, aliases, s.initiator)
                            : "Uncertain / first observed"}
                        </td>
                        <td>
                          {s.leftCensored || s.rightCensored
                            ? `${s.leftCensored ? "Start incomplete" : ""}${s.leftCensored && s.rightCensored ? " · " : ""}${s.rightCensored ? "End incomplete" : ""}`
                            : "Observed inactivity boundaries"}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            {sessionPages > 1 && (
              <div className="pagination">
                <button
                  disabled={!sessionPage}
                  onClick={() => setSessionPage(sessionPage - 1)}
                >
                  Previous sessions
                </button>
                <span>
                  Page {sessionPage + 1} / {sessionPages}
                </span>
                <button
                  disabled={sessionPage >= sessionPages - 1}
                  onClick={() => setSessionPage(sessionPage + 1)}
                >
                  Next sessions
                </button>
              </div>
            )}
          </>
        ) : (
          <Empty>No eligible sessions.</Empty>
        )}
      </Panel>
    </>
  );
}
