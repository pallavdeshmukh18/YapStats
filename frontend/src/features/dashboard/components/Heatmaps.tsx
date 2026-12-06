import { memo, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import type { TemporalStatistics } from "../../analytics/types";
import { hour, number, WEEKDAYS } from "../presentation";
import { Empty } from "./Shared";
function move(
  event: KeyboardEvent<HTMLButtonElement>,
  index: number,
  columns: number,
  length: number,
  setIndex: (value: number) => void,
  root: HTMLDivElement | null,
) {
  const offset = (
    {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: columns,
      ArrowUp: -columns,
      Home: -index,
      End: length - index - 1,
    } as Record<string, number>
  )[event.key];
  if (offset === undefined) return;
  event.preventDefault();
  const next = Math.max(0, Math.min(length - 1, index + offset));
  setIndex(next);
  root?.querySelectorAll<HTMLButtonElement>("button")[next]?.focus();
}
export const HourHeatmap = memo(function HourHeatmap({
  activity,
}: {
  activity: TemporalStatistics;
}) {
  const ref = useRef<HTMLDivElement>(null),
    [active, setActive] = useState(0),
    [selected, setSelected] = useState<string | null>(null),
    max = Math.max(...activity.heatmap.flat());
  if (!activity.eligibleMessages)
    return <Empty>No valid local timestamps for a heatmap.</Empty>;
  return (
    <>
      <div className="heatmap-touch-controls">
        <label className="inline-select">Inspect weekday<select value={Math.floor(active / 24)} onChange={e => { const day = Number(e.target.value), h = active % 24; setActive(day * 24 + h); setSelected(`${WEEKDAYS[day]} ${hour(h)}: ${number(activity.heatmap[day][h])} messages`) }}>{WEEKDAYS.map((day, i) => <option key={day} value={i}>{day}</option>)}</select></label>
        <label className="inline-select">Inspect local hour<select value={active % 24} onChange={e => { const h = Number(e.target.value), day = Math.floor(active / 24); setActive(day * 24 + h); setSelected(`${WEEKDAYS[day]} ${hour(h)}: ${number(activity.heatmap[day][h])} messages`) }}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hour(h)}</option>)}</select></label>
      </div>
      <div className="hour-key">
        <span>Local hour</span>
        <span>00</span>
        <span>06</span>
        <span>12</span>
        <span>18</span>
        <span>23</span>
      </div>
      <div
        className="hour-heatmap"
        ref={ref}
        aria-label="Hour by weekday. Use arrow keys to move between cells."
      >
        {activity.heatmap.map((row, day) => (
          <div className="heatmap-row" key={day}>
            <span>{WEEKDAYS[day]}</span>
            {row.map((count, h) => {
              const i = day * 24 + h,
                label = `${WEEKDAYS[day]} ${hour(h)}: ${number(count)} messages`;
              return (
                <button
                  key={h}
                  aria-label={label}
                  title={label}
                  tabIndex={active === i ? 0 : -1}
                  onFocus={() => {
                    setActive(i);
                    setSelected(label);
                  }}
                  onClick={() => setSelected(label)}
                  onKeyDown={(e) => move(e, i, 24, 168, setActive, ref.current)}
                  style={{
                    background: count
                      ? `rgba(196,248,42,${0.18 + (count / max) * 0.82})`
                      : "#252525",
                  }}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="heatmap-legend">
        <span>Less</span>
        {[0, 0.25, 0.5, 0.75, 1].map((a) => (
          <i
            key={a}
            style={{ background: a ? `rgba(196,248,42,${a})` : "#252525" }}
          />
        ))}
        <span>More</span>
      </div>
      <p className="heatmap-selection" role="status">
        {selected ?? "Focus or tap a cell to inspect the exact count."}
      </p>
    </>
  );
});
export const CalendarHeatmap = memo(function CalendarHeatmap({
  activity,
}: {
  activity: TemporalStatistics;
}) {
  const years = useMemo(
      () => [...new Set(activity.trends.map((d) => d.date.slice(0, 4)))],
      [activity],
    ),
    [year, setYear] = useState(""),
    chosen = years.includes(year) ? year : years.at(-1),
    [active, setActive] = useState(0),
    [selected, setSelected] = useState<string | null>(null),
    ref = useRef<HTMLDivElement>(null);
  const days = useMemo(
      () => activity.trends.filter((d) => d.date.startsWith(chosen ?? "none")),
      [activity, chosen],
    ),
    max = Math.max(0, ...days.map((d) => d.count));
  if (!days.length)
    return <Empty>No observed calendar window to display.</Empty>;
  const [y, m, d] = days[0].date.split("-").map(Number),
    offset = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return (
    <>
      <label className="inline-select">
        Observed year
        <select
          value={chosen}
          onChange={(e) => {
            setYear(e.target.value);
            setActive(0);
            setSelected(null);
          }}
        >
          {years.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </label>
      <div className="calendar-weekdays">
        {WEEKDAYS.map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div
        className="calendar-grid"
        ref={ref}
        aria-label="Calendar activity. Arrow keys move between observed dates."
      >
        {Array.from({ length: offset }, (_, i) => (
          <span key={`pad${i}`} />
        ))}
        {days.map((day, i) => (
          <button
            key={day.date}
            title={`${day.date}: ${number(day.count)} messages`}
            aria-label={`${day.date}: ${number(day.count)} messages`}
            tabIndex={active === i ? 0 : -1}
            onClick={() =>
              setSelected(`${day.date}: ${number(day.count)} messages`)
            }
            onFocus={() => {
              setActive(i);
              setSelected(`${day.date}: ${number(day.count)} messages`);
            }}
            onKeyDown={(e) =>
              move(e, i, 7, days.length, setActive, ref.current)
            }
            style={{
              background: day.count
                ? `rgba(196,248,42,${0.15 + (day.count / max) * 0.65})`
                : "#242424",
            }}
          >
            <span>{day.date.slice(5)}</span>
            <strong>{number(day.count)}</strong>
          </button>
        ))}
      </div>
      <p className="heatmap-selection" role="status">
        {selected ??
          `${days[0].date} to ${days.at(-1)!.date}. Dates outside the observed export window are not shown.`}
      </p>
    </>
  );
});
