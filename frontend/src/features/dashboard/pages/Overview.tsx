import { useMemo } from "react";
import { Link } from "react-router";
import { Trophy, ShieldCheck } from "lucide-react";
import { useAppStore } from "../../../app/store";
import { Tooltip } from "../../../components/ui";
import { Plot } from "../components/Charts";
import {
  Empty,
  Note,
  Panel,
  ParticipantLegend,
  Ranking,
  ReferenceRecord,
  Stats,
  PageHeading,
} from "../components/Shared";
import { useAliases, useReport } from "../hooks";
import {
  duration,
  listSummary,
  labelFor,
  metric,
  number,
  participantColor,
  participantIndex,
  peakHours,
  timePoints,
} from "../presentation";
export default function Overview() {
  const r = useReport(),
    aliases = useAliases(),
    demo = useAppStore((s) => s.source?.demo),
    notices = useAppStore((s) => s.notices);
  const timeline = useMemo(() => timePoints(r.temporal, "daily"), [r]),
    top = useMemo(
      () =>
        [...r.participants].sort((a, b) => b.messages - a.messages).slice(0, 5),
      [r],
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
        <Link className="button secondary" to="/app/cards">
          Create a share card
        </Link>
      </div>
      <PageHeading
        eyebrow="THE NUMBERS ARE IN."
        title="Well, that was a lot of yap."
        description={
          demo
            ? "Your conversation, at a glance. This is entirely synthetic demo data."
            : "A little perspective on all those “one last messages”. These numbers describe your export."
        }
      />
      {notices.filter((notice) => notice.code === "UNRESOLVED_SENDERS").map((notice) => (
        <div key={notice.code} role="status" className="notice">
          {notice.count} records have unresolved sender boundaries. They were preserved
          without attribution and excluded from analytics. You can continue exploring.
        </div>
      ))}
      <div className="dashboard-bento">
        <section className="bento-hero">
          <div className="eyebrow">
            PARTICIPANT-AUTHORED MESSAGES{" "}
            <Tooltip label="Includes media, deleted and empty authored messages. Excludes system and unknown records.">
              <span className="info-tip" aria-label="About message counts">
                i
              </span>
            </Tooltip>
          </div>
          <strong className="big-number lime">
            {number(r.overview.totalMessages)}
          </strong>
          <p>The group chat has entered the spreadsheet.</p>
          <Stats
            items={[
              {
                label: "Participants",
                value: number(r.overview.participantCount),
              },
              { label: "Active days", value: number(r.overview.activeDays) },
              {
                label: "Messages / active day",
                value: metric(r.overview.averageMessagesPerActiveDay),
              },
            ]}
          />
        </section>
        <Panel
          title="The voices in the chat."
          description="Contribution to all authored messages. Ties get equal billing."
          link="/app/participants"
          className="bento-contributions"
        >
          {top.length ? (
            <div className="contribution-bars">
              {top.map((p) => {
                const i = participantIndex(r, p.participantId);
                return (
                  <div key={p.participantId}>
                    <div>
                      <span
                        className="participant-dot"
                        style={{ background: participantColor(i) }}
                      />
                      <strong>{labelFor(r, aliases, p.participantId)}</strong>
                      <span>{metric(p.contributionPercent)}%</span>
                    </div>
                    <div className="contribution-track">
                      <span
                        style={{
                          width: `${p.contributionPercent.status === "available" ? p.contributionPercent.value : 0}%`,
                          background: participantColor(i),
                        }}
                      />
                    </div>
                    <small>
                      {number(p.messages)} messages · rank{" "}
                      {p.activityRank ?? "—"}
                    </small>
                  </div>
                );
              })}
            </div>
          ) : (
            <Empty />
          )}
          {r.participants.length > 5 && (
            <Note>
              Showing the five most active labels. All{" "}
              {number(r.participants.length)} participants remain in totals.
            </Note>
          )}
        </Panel>
        <Panel
          title="The rhythm of your chat."
          description="Daily authored messages with valid local timestamps."
          link="/app/activity"
          className="bento-timeline"
        >
          <Plot data={timeline} title="Observed message timeline" />
        </Panel>
        <Panel
          title="Your chat’s prime time."
          link="/app/activity"
          className="bento-peaks"
        >
          <span className="editorial-number purple">
            {peakHours(r.temporal)}
          </span>
          <p className="muted">
            Peak local hour
            {(r.temporal.peakHours?.winners.length ?? 0) > 1 ? "s · tied" : ""}
          </p>
          <ReferenceRecord
            label="Busiest day"
            value={
              r.temporal.busiestDays
                ? listSummary(r.temporal.busiestDays.winners)
                : "Unavailable"
            }
          />
          <ReferenceRecord
            label="Observed duration"
            value={metric(r.overview.observedDurationMs, duration)}
          />
          <Note>Local wall time. No timezone is inferred.</Note>
        </Panel>
        <Panel title="A vocabulary of your own." link="/app/words">
          <Ranking data={r.text.wordFrequency.slice(0, 5)} limit={5} />
        </Panel>
        <Panel
          title="Say it with a little feeling."
          description="Exact emoji graphemes. Skin tones and ZWJ sequences stay whole."
          link="/app/words"
        >
          <div className="emoji-preview">
            {r.emoji.ranking.slice(0, 5).map((e) => (
              <div key={e.value}>
                <span>{e.value}</span>
                <strong>{number(e.count)}</strong>
              </div>
            ))}
          </div>
          {!r.emoji.occurrences && <Empty>No emoji in available text.</Empty>}
          <Stats
            items={[
              {
                label: "Emoji occurrences",
                value: number(r.emoji.occurrences),
              },
              { label: "Unique forms", value: number(r.emoji.unique) },
            ]}
          />
        </Panel>
        <Panel title="Sent. Shared. Counted." link="/app/media">
          <Stats
            items={[
              { label: "Media messages", value: number(r.media.total) },
              { label: "Messages with links", value: number(r.links.messages) },
              { label: "URL occurrences", value: number(r.links.occurrences) },
              { label: "Unique URLs", value: number(r.links.unique) },
            ]}
          />
          <Note>
            Media is counted by envelope. Attachments and link previews are
            never loaded.
          </Note>
        </Panel>
        <Panel title="A few records for the lore." link="/app/dynamics">
          <ReferenceRecord
            label="Longest active streak"
            value={`${number(r.streaks.longestDays)} days`}
            ties={r.streaks.longestRanges.length}
          />
          <ReferenceRecord
            label="Current streak"
            value={metric(r.streaks.current)}
          />
          <ReferenceRecord
            label="Longest textual message"
            value={
              r.records.longestMessage
                ? `${number(r.records.longestMessage.value)} graphemes`
                : "Unavailable"
            }
            ties={r.records.longestMessage?.ties}
          />
          <ReferenceRecord
            label="Longest consecutive run"
            value={
              r.records.longestConsecutiveRun
                ? `${number(r.records.longestConsecutiveRun.value)} messages`
                : "Unavailable"
            }
            ties={r.records.longestConsecutiveRun?.ties}
          />
          <Note>
            Current streak ends on{" "}
            {r.streaks.referenceDate ?? "an unavailable reference date"}, not
            today.
          </Note>
        </Panel>
        <Panel
          title="A little credit where it’s due."
          description="A preview of eligible, deterministic YapAwards."
          link="/app/awards"
          className="bento-awards"
        >
          {r.awards.length ? (
            <div className="award-previews">
              {r.awards.slice(0, 3).map((a) => (
                <div key={a.id}>
                  <Trophy size={22} />
                  <div>
                    <h3>{a.title}</h3>
                    <p>
                      {listSummary(
                        a.recipients.map((id) => labelFor(r, aliases, id)),
                      )}
                      {a.recipients.length > 1 ? " · tied winners" : ""}
                    </p>
                    <small>{a.explanation}</small>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <Empty>
              No awards meet the configured evidence thresholds yet. No forced
              winners here.
            </Empty>
          )}
        </Panel>
        <Panel
          title="A snapshot. Not the whole story."
          className="bento-coverage"
        >
          <ShieldCheck className="lime" size={26} />
          <Stats
            items={[
              {
                label: "System events",
                value: number(r.overview.systemEvents),
              },
              {
                label: "Unknown records",
                value: number(r.overview.unknownRecords),
              },
              {
                label: "Excluded timestamps",
                value: number(r.temporal.excludedMessages),
              },
              {
                label: "Deleted / empty",
                value: `${number(r.overview.deletedMessages)} / ${number(r.overview.emptyMessages)}`,
              },
            ]}
          />
          <Note>
            The export may omit history. Unavailable content and clock changes
            affect the picture.
          </Note>
        </Panel>
      </div>
      <ParticipantLegend
        report={r}
        aliases={aliases}
        ids={top.map((p) => p.participantId)}
      />
      <div className="detail-links">
        <Link to="/app/participants">People</Link>
        <Link to="/app/activity">Activity</Link>
        <Link to="/app/words">Words & Emojis</Link>
        <Link to="/app/media">Media & Links</Link>
        <Link to="/app/dynamics">Conversation Dynamics</Link>
      </div>
      <details className="diagnostic-details">
        <summary>Processing & coverage notes ({notices.length})</summary>
        <ul>
          {notices.map((n, i) => (
            <li key={i}>
              {n.message}
              {n.count > 1 ? ` (${n.count})` : ""}
            </li>
          ))}
        </ul>
      </details>
    </>
  );
}
