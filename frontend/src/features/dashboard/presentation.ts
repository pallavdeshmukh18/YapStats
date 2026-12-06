import type {
  AnalyticsReport,
  Frequency,
  Metric,
  TemporalStatistics,
} from "../analytics/types";
export const PALETTE = [
  "#C4F82A",
  "#A78BFA",
  "#FB7185",
  "#38BDF8",
  "#FDBA74",
  "#5EEAD4",
  "#F0ABFC",
  "#FDE047",
] as const;
export const participantColor = (index: number) =>
  PALETTE[index] ?? `hsl(${(index * 137.508) % 360} 72% 70%)`;
export const number = (value: number) =>
  new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(value);
export function duration(ms: number): string {
  if (ms < 1000) return `${number(ms)} ms`;
  if (ms < 60000) return `${number(ms / 1000)} s`;
  if (ms < 3600000) return `${number(ms / 60000)} min`;
  if (ms < 86400000) return `${number(ms / 3600000)} h`;
  return `${number(ms / 86400000)} days`;
}
export const metric = (
  value: Metric<number>,
  formatter: (n: number) => string = number,
) => (value.status === "available" ? formatter(value.value) : "Unavailable");
export const metricReason = (value: Metric<number>) =>
  value.status === "available"
    ? undefined
    : {
        "no-data": "No eligible observations.",
        "zero-denominator": "No eligible messages for this average.",
        "no-valid-timestamps": "No valid local dates.",
        "minute-precision": "The export does not supply exact seconds.",
        "reference-outside-export":
          "Reference date is outside the observed export.",
      }[value.reason];
export interface Point {
  name: string;
  count: number;
  [key: string]: string | number;
}
export type Aggregation = "daily" | "weekly" | "monthly" | "yearly";
export function timePoints(
  activity: TemporalStatistics,
  aggregation: Aggregation,
): Point[] {
  return aggregation === "daily"
    ? activity.trends.map((d) => ({ name: d.date, count: d.count }))
    : activity[aggregation].map((d) => ({ name: d.value, count: d.count }));
}
/** Lossless visual binning, not sampling: adjacent buckets are summed, never dropped. */
export function boundPoints(points: readonly Point[], limit = 240): Point[] {
  if (points.length <= limit) return [...points];
  const size = Math.ceil(points.length / limit),
    result: Point[] = [];
  for (let i = 0; i < points.length; i += size) {
    const group = points.slice(i, i + size),
      row: Point = {
        name: `${group[0].name} – ${group[group.length - 1].name}`,
        count: 0,
      };
    for (const p of group)
      for (const [key, value] of Object.entries(p))
        if (typeof value === "number") row[key] = Number(row[key] ?? 0) + value;
    result.push(row);
  }
  return result;
}
export function compareActivity(
  report: AnalyticsReport,
  ids: readonly string[],
  aggregation: Aggregation,
): Point[] {
  const rows: Point[] = timePoints(report.temporal, aggregation).map((p) => ({
    ...p,
    count: 0,
  }));
  const index = new Map(rows.map((r) => [r.name, r]));
  ids.forEach((id, i) => {
    const person = report.participants.find((p) => p.participantId === id);
    if (!person) return;
    for (const point of timePoints(person.activity, aggregation)) {
      const row = index.get(point.name);
      if (row) {
        row[`s${i}`] = point.count;
        row.count += point.count;
      }
    }
  });
  for (const row of rows)
    ids.forEach((_, i) => {
      row[`s${i}`] ??= 0;
    });
  return boundPoints(rows);
}
export const frequencyPoints = (data: readonly Frequency[]) =>
  data.map((d) => ({ name: d.value, count: d.count }));
/** Histogram of the supplied session records for visualization; precomputed summary statistics remain authoritative. */
export function sessionHistogram(
  values: readonly number[],
  edges: readonly number[],
  labels: readonly string[],
): Point[] {
  const rows = labels.map((name) => ({ name, count: 0 }));
  for (const value of values) {
    let bin = edges.findIndex((edge) => value < edge);
    if (bin < 0) bin = edges.length;
    rows[bin].count++;
  }
  return rows;
}
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const hour = (h: number) => `${String(h).padStart(2, "0")}:00`;
export const listSummary = (values: readonly string[], limit = 3) =>
  values.slice(0, limit).join(", ") +
  (values.length > limit ? ` + ${number(values.length - limit)} tied` : "");
export const peakHours = (activity: TemporalStatistics) =>
  activity.peakHours
    ? listSummary(activity.peakHours.winners.map(hour))
    : "Unavailable";
const participantIndices = new WeakMap<AnalyticsReport, Map<string, number>>()
export function participantIndex(report: AnalyticsReport, id: string): number {
  let indices = participantIndices.get(report)
  if (!indices) { indices = new Map(report.participants.map((p, i) => [p.participantId, i])); participantIndices.set(report, indices) }
  return indices.get(id) ?? -1
}
export function labelFor(
  report: AnalyticsReport,
  aliases: Readonly<Record<string, string>>,
  id: string,
) {
  const index = participantIndex(report, id);
  return aliases[id] || (index >= 0 ? `Participant ${index + 1}` : "Unknown participant label");
}
