import { Link } from "react-router";
import { useMemo, useState } from "react";
import { useAliases, useReport } from "../hooks";
import {
  compareActivity,
  duration,
  hour,
  labelFor,
  metric,
  number,
  participantColor,
  participantIndex,
  peakHours,
  timePoints,
  WEEKDAYS,
} from "../presentation";
import type { Aggregation } from "../presentation";
import { CalendarHeatmap, HourHeatmap } from "../components/Heatmaps";
import { Plot } from "../components/Charts";
import {
  Note,
  PageHeading,
  Panel,
  ParticipantLegend,
  ReferenceRecord,
  ScopeSelect,
  Stats,
} from "../components/Shared";
export default function Activity() {
  const r = useReport(),
    aliases = useAliases(),
    [scope, setScope] = useState("all"),
    [aggregation, setAggregation] = useState<Aggregation>("daily"),
    [compared, setCompared] = useState<string[]>(
      r.participants.slice(0, 3).map((p) => p.participantId),
    );
  const scopeSeries = useMemo(
    () => [
      {
        key: "count",
        label: scope === "all" ? "messages" : labelFor(r, aliases, scope),
        color:
          scope === "all"
            ? "#C4F82A"
            : participantColor(participantIndex(r, scope)),
      },
    ],
    [r, aliases, scope],
  );
  const p = r.participants.find((p) => p.participantId === scope),
    activity = p?.activity ?? r.temporal,
    streak = p?.streaks ?? r.streaks;
  const points = useMemo(
      () => timePoints(activity, aggregation),
      [activity, aggregation],
    ),
    comparison = useMemo(
      () => compareActivity(r, compared, aggregation),
      [r, compared, aggregation],
    );
  return (
    <>
      <div className="celebrate-entry">
        <Link className="button secondary" to="/app/awards">
          Explore YapAwards
        </Link>
        <Link className="button secondary" to="/app/wrapped">
          Play YapWrapped
        </Link>
        <Link className="button secondary" to="/app/cards?template=peak">
          Create a share card
        </Link>
      </div>
      <PageHeading
        eyebrow="THE RHYTHM OF THE CONVERSATION."
        title="When the chat comes alive."
        description="Local hours, calendar patterns and the occasional very quiet day. Only valid authored timestamps enter these views."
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
          {
            label: "Eligible messages",
            value: number(activity.eligibleMessages),
          },
          {
            label: "Excluded timestamps",
            value: number(activity.excludedMessages),
          },
          { label: "Active days", value: number(activity.daily.length) },
          { label: "Peak local hours", value: peakHours(activity) },
        ]}
      />
      <Panel
        title="The conversation, over time."
        description="Aggregation changes this chart only. Non-daily charts show report buckets with activity; gaps between labels are not to scale."
      >
        <div
          className="segmented aggregation"
          role="group"
          aria-label="Timeline aggregation"
        >
          {(["daily", "weekly", "monthly", "yearly"] as const).map((value) => (
            <button
              key={value}
              aria-pressed={aggregation === value}
              onClick={() => setAggregation(value)}
            >
              {value}
            </button>
          ))}
        </div>
        <Plot
          data={points}
          title={`${aggregation} message activity`}
          series={scopeSeries}
        />
      </Panel>
      <div className="analytics-two">
        <Panel title="The hours doing the heavy lifting.">
          <Plot
            kind="bar"
            title="Local hourly activity"
            series={scopeSeries}
            data={activity.hourly.map((count, h) => ({ name: hour(h), count }))}
          />
        </Panel>
        <Panel title="A week in the life of this chat.">
          <Plot
            kind="bar"
            title="Weekday activity"
            series={scopeSeries}
            data={activity.weekdays.map((count, d) => ({
              name: WEEKDAYS[d],
              count,
            }))}
          />
        </Panel>
        <Panel
          title="Same time, different day."
          description="Hour × weekday. Arrow keys move through exact counts; tap to inspect."
        >
          <HourHeatmap key={scope} activity={activity} />
        </Panel>
        <Panel
          title="One day at a time."
          description="Only the observed export window. A zero is an observed empty date, not missing history."
        >
          <CalendarHeatmap key={scope} activity={activity} />
        </Panel>
      </div>
      <Panel
        title="Different people. Different rhythms."
        description="Choose up to six series. This comparison is independent of the participant selector above."
      >
        <fieldset className="compare-people">
          <legend>Participants to compare</legend>
          {r.participants.length <= 12 ? (
            r.participants.map((person, i) => (
              <label key={person.participantId}>
                <input
                  type="checkbox"
                  checked={compared.includes(person.participantId)}
                  disabled={
                    compared.length >= 6 &&
                    !compared.includes(person.participantId)
                  }
                  onChange={(e) =>
                    setCompared(
                      e.target.checked
                        ? [...compared, person.participantId]
                        : compared.filter((id) => id !== person.participantId),
                    )
                  }
                />
                <i style={{ background: participantColor(i) }} />
                {labelFor(r, aliases, person.participantId)}
              </label>
            ))
          ) : (
            <>
              <label>
                Add a series
                <select
                  aria-label="Add participant series"
                  value=""
                  disabled={compared.length >= 6}
                  onChange={(e) => {
                    if (e.target.value && !compared.includes(e.target.value))
                      setCompared([...compared, e.target.value]);
                  }}
                >
                  <option value="">Choose participant</option>
                  {r.participants
                    .filter(
                      (person) => !compared.includes(person.participantId),
                    )
                    .map((person) => (
                      <option
                        key={person.participantId}
                        value={person.participantId}
                      >
                        {labelFor(r, aliases, person.participantId)}
                      </option>
                    ))}
                </select>
              </label>
              {compared.map((id) => (
                <button
                  key={id}
                  onClick={() =>
                    setCompared(compared.filter((value) => value !== id))
                  }
                >
                  Remove {labelFor(r, aliases, id)}
                </button>
              ))}
            </>
          )}
        </fieldset>
        <ParticipantLegend report={r} aliases={aliases} ids={compared} />
        <Plot
          title={`Selected participants · ${aggregation}`}
          data={comparison}
          series={compared.map((id, i) => ({
            key: `s${i}`,
            label: labelFor(r, aliases, id),
            color: participantColor(
              r.participants.findIndex((p) => p.participantId === id),
            ),
          }))}
        />
        <Note>
          Series totals cover the selected participants only. Unselected people
          are not relabelled as zero activity.
        </Note>
      </Panel>
      <div className="analytics-two">
        <Panel title="The busiest bits.">
          <ReferenceRecord
            label="Busiest days"
            value={
              activity.busiestDays
                ? `${activity.busiestDays.winners.slice(0, 3).join(", ")}${activity.busiestDays.winners.length > 3 ? ` + ${activity.busiestDays.winners.length - 3} tied dates` : ""}`
                : "Unavailable"
            }
          />
          <ReferenceRecord
            label="Busiest week"
            value={
              activity.busiestWeeks?.winners.slice(0, 3).join(", ") ??
              "Unavailable"
            }
            ties={activity.busiestWeeks?.winners.length}
          />
          <ReferenceRecord
            label="Busiest month"
            value={
              activity.busiestMonths?.winners.slice(0, 3).join(", ") ??
              "Unavailable"
            }
            ties={activity.busiestMonths?.winners.length}
          />
          <ReferenceRecord
            label="Longest between-message inactivity"
            value={
              activity.longestInactivity
                ? metric(activity.longestInactivity.milliseconds, duration)
                : "Unavailable"
            }
          />
          <Note>
            Inactivity is chronological; it does not establish that no
            communication occurred elsewhere.
          </Note>
        </Panel>
        <Panel title="Consistency has its moments.">
          <Stats
            items={[
              {
                label: "Longest streak",
                value: `${number(streak.longestDays)} days`,
              },
              { label: "Current streak", value: metric(streak.current) },
              {
                label: "Longest inactive run",
                value: metric(streak.longestInactiveDays),
              },
              {
                label: "Reference date",
                value: streak.referenceDate ?? "Unavailable",
              },
            ]}
          />
          <div className="streak-ranges">
            {streak.longestRanges.slice(0, 5).map((range) => (
              <p key={range.start}>
                {range.start} — {range.end}
              </p>
            ))}
          </div>
          {streak.longestRanges.length > 5 && (
            <p className="small muted">
              {number(streak.longestRanges.length)} tied ranges; first five
              shown.
            </p>
          )}
          <Note>
            The current streak ends on the report’s explicit reference date,
            never the browser clock. Import-edge streaks may be truncated.
          </Note>
        </Panel>
      </div>
    </>
  );
}
