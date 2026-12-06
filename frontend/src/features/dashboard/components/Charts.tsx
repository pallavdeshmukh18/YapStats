import { memo, useId, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { boundPoints, number, PALETTE } from "../presentation";
import type { Point } from "../presentation";
import { Empty } from "./Shared";
export interface Series {
  key: string;
  label: string;
  color: string;
}
export const Plot = memo(function Plot({
  data,
  title,
  kind = "area",
  series,
  unit = "messages",
}: {
  data: readonly Point[];
  title: string;
  kind?: "area" | "bar";
  series?: readonly Series[];
  unit?: string;
}) {
  const id = useId(),
    [page, setPage] = useState(0),
    bounded = useMemo(() => boundPoints(data), [data]),
    values = series ?? [{ key: "count", label: unit, color: PALETTE[0] }];
  const total = bounded.reduce((sum, p) => sum + p.count, 0),
    pages = Math.max(1, Math.ceil(bounded.length / 30)),
    current = Math.min(page, pages - 1);
  if (!data.length || !total)
    return (
      <Empty>
        No {unit} to chart in this view. Zero observations are preserved in the
        report.
      </Empty>
    );
  const chart =
    kind === "area" ? (
      <AreaChart
        data={bounded}
        accessibilityLayer
        margin={{ left: 0, right: 12, top: 15, bottom: 5 }}
      >
        <CartesianGrid
          vertical={false}
          stroke="#303030"
          strokeDasharray="3 5"
        />
        <XAxis
          dataKey="name"
          minTickGap={40}
          tick={{ fill: "#a3a3a3", fontSize: 11 }}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          width={45}
          allowDecimals={false}
          tick={{ fill: "#a3a3a3", fontSize: 11 }}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip
          contentStyle={{
            background: "#202020",
            border: "1px solid #555",
            borderRadius: 8,
            color: "#f5f5f5",
            maxWidth: "min(320px,80vw)",
          }}
          labelStyle={{ color: "#f5f5f5" }}
        />
        {values.map((s) => (
          <Area
            key={s.key}
            dataKey={s.key}
            name={s.label}
            type="linear"
            stroke={s.color}
            fill={s.color}
            fillOpacity={0.09}
            strokeWidth={2}
            dot={bounded.length === 1 ? { r: 4, fill: s.color } : false}
            isAnimationActive={false}
            connectNulls={false}
          />
        ))}
      </AreaChart>
    ) : (
      <BarChart
        data={bounded}
        accessibilityLayer
        margin={{ left: 0, right: 12, top: 15, bottom: 5 }}
      >
        <CartesianGrid
          vertical={false}
          stroke="#303030"
          strokeDasharray="3 5"
        />
        <XAxis
          dataKey="name"
          minTickGap={20}
          tick={{ fill: "#a3a3a3", fontSize: 11 }}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          width={45}
          allowDecimals={false}
          tick={{ fill: "#a3a3a3", fontSize: 11 }}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip
          contentStyle={{
            background: "#202020",
            border: "1px solid #555",
            borderRadius: 8,
            color: "#f5f5f5",
          }}
          cursor={{ fill: "#ffffff08" }}
        />
        {values.map((s) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.label}
            fill={s.color}
            radius={[3, 3, 0, 0]}
            maxBarSize={40}
            isAnimationActive={false}
          />
        ))}
      </BarChart>
    );
  return (
    <figure className="plot" aria-labelledby={id}>
      <div className="chart-canvas">
        <ResponsiveContainer
          width="100%"
          height={260}
          initialDimension={{ width: 700, height: 260 }}
          minWidth={0}
        >
          {chart}
        </ResponsiveContainer>
      </div>
      <figcaption id={id}>
        <strong>
          {number(total)} {unit}
        </strong>{" "}
        · {title}.{" "}
        {data.length > 240
          ? "Adjacent periods are combined; all counts are preserved."
          : "Hover, tap, or use chart arrow keys to inspect."}
      </figcaption>
      <details className="chart-data">
        <summary>View accessible data table</summary>
        <div className="table-scroll">
          <table>
            <caption>{title} · chart data</caption>
            <thead>
              <tr>
                <th scope="col">Period / category</th>
                {values.map((s) => (
                  <th scope="col" key={s.key}>
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bounded.slice(current * 30, (current + 1) * 30).map((p, i) => (
                <tr key={`${p.name}-${i}`}>
                  <th scope="row">{p.name}</th>
                  {values.map((s) => (
                    <td key={s.key}>{number(Number(p[s.key] ?? 0))}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <div className="pagination">
            <button disabled={!current} onClick={() => setPage(current - 1)}>
              Previous
            </button>
            <span>
              Page {current + 1} / {pages}
            </span>
            <button
              disabled={current === pages - 1}
              onClick={() => setPage(current + 1)}
            >
              Next
            </button>
          </div>
        )}
      </details>
    </figure>
  );
});
