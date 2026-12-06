import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Info, Sparkles } from "lucide-react";
import { Card } from "../../../components/ui";
import type { AnalyticsReport, Frequency } from "../../analytics/types";
import { labelFor, number, participantColor } from "../presentation";
export function PageHeading({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [title])
  return (
    <div className="analytics-heading">
      <div>
        <p className="eyebrow lime">{eyebrow}</p>
        <h1 ref={heading} id="route-heading" tabIndex={-1}>
          {title}
        </h1>
        <p>{description}</p>
      </div>
      {children}
    </div>
  );
}
export function Panel({
  title,
  description,
  link,
  children,
  className = "",
}: {
  title: string;
  description?: string;
  link?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={`analytics-panel ${className}`}>
      <div className="panel-heading">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {link && (
          <Link to={link} className="panel-link">
            Explore
          </Link>
        )}
      </div>
      {children}
    </Card>
  );
}
export function Stats({
  items,
}: {
  items: readonly { label: string; value: ReactNode; note?: string }[];
}) {
  return (
    <div className="analytics-stats">
      {items.map((item) => (
        <div key={item.label}>
          <span>{item.label}</span>
          <strong>{item.value}</strong>
          {item.note && <small>{item.note}</small>}
        </div>
      ))}
    </div>
  );
}
export function Empty({
  children = "No eligible observations in this export.",
}: {
  children?: ReactNode;
}) {
  return (
    <div className="analytics-empty">
      <Sparkles size={23} />
      <p>{children}</p>
    </div>
  );
}
export function Note({ children }: { children: ReactNode }) {
  return (
    <p className="analytics-note">
      <Info size={15} />
      <span>{children}</span>
    </p>
  );
}
export function ScopeSelect({
  report,
  aliases,
  value,
  onChange,
}: {
  report: AnalyticsReport;
  aliases: Record<string, string>;
  value: string;
  onChange: (id: string) => void;
}) {
  const id = useId();
  return (
    <label className="scope-select" htmlFor={id}>
      Show statistics for
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="all">Whole conversation</option>
        {report.participants.map((p) => (
          <option key={p.participantId} value={p.participantId}>
            {labelFor(report, aliases, p.participantId)}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Ranking({
  data,
  unit = "occurrences",
  limit = 10,
}: {
  data: readonly Frequency[];
  unit?: string;
  limit?: number;
}) {
  const [expanded, setExpanded] = useState(false),
    maximum = data[0]?.count ?? 1;
  return data.length ? (
    <>
      <ol className="ranked-list">
        {data.slice(0, expanded ? 100 : limit).map((row, i) => (
          <li key={row.value}>
            <span className="rank-index">{i + 1}</span>
            <div className="ranking-content">
              <span className="rank-text" dir="auto">
                {row.value}
              </span>
              <span className="rank-track" aria-hidden="true">
                <span style={{ width: `${(row.count / maximum) * 100}%` }} />
              </span>
            </div>
            <strong>
              {number(row.count)}
              <span className="visually-hidden"> {unit}</span>
            </strong>
          </li>
        ))}
      </ol>
      {data.length > limit && (
        <button
          className="text-button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded
            ? "Show less"
            : `Show available ranking (${Math.min(data.length, 100)})`}
        </button>
      )}
      <p className="ranking-limit">
        Rankings show up to the report’s top {data.length} available entries;
        equal counts retain deterministic ordering.
      </p>
    </>
  ) : (
    <Empty />
  );
}
export function ParticipantLegend({
  report,
  aliases,
  ids,
}: {
  report: AnalyticsReport;
  aliases: Record<string, string>;
  ids: readonly string[];
}) {
  return (
    <div className="participant-legend">
      {ids.map((id) => {
        const index = report.participants.findIndex(
          (p) => p.participantId === id,
        );
        return (
          <span key={id}>
            <i style={{ background: participantColor(index) }} />
            {labelFor(report, aliases, id)}
          </span>
        );
      })}
    </div>
  );
}
export function ReferenceRecord({
  label,
  value,
  ties,
}: {
  label: string;
  value: ReactNode;
  ties?: number;
}) {
  return (
    <div className="record-row">
      <span>{label}</span>
      <strong>
        {value}
        {ties && ties > 1 ? (
          <small>{number(ties)} tied observations</small>
        ) : null}
      </strong>
    </div>
  );
}
