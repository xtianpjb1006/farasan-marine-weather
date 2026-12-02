import { useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/** True on phone widths: charts drop line-end labels (the legend names lines) and use short ticks. */
function useCompact() {
  const q = "(max-width: 767px)";
  const [c, setC] = useState(() => matchMedia(q).matches);
  useEffect(() => {
    const mq = matchMedia(q);
    const f = () => setC(mq.matches);
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  return c;
}

export interface Series {
  key: string;
  label: string;
  color: string; // CSS var, e.g. "var(--color-chart-wind)"
  unit: string;
  digits: number;
}

export type Row = { x: string } & Record<string, number | string | null>;

/**
 * One y-axis line chart (never dual-axis). Threshold is a neutral dashed line with a text label
 * (red is reserved for BAD). Optional shaded bands mark the monitoring window.
 */
export function SeriesChart({
  title, data, series, threshold, thresholdLabel, bands = [], ticks, xTick, xTooltip, summary, height = 240,
}: {
  ticks?: string[]; // explicit x ticks (e.g. one per day); otherwise Recharts picks
  title: string;
  data: Row[];
  series: Series[];
  threshold?: number;
  thresholdLabel?: string;
  bands?: { from: string; to: string }[];
  xTick: (x: string, compact: boolean) => string;
  xTooltip: (x: string) => string;
  summary: string; // text alternative for screen readers
  height?: number;
}) {
  const compact = useCompact();
  const endLabels = series.length > 1 && !compact;
  const last = data.length - 1;
  const max = Math.max(threshold ?? 0, ...data.flatMap((d) => series.map((s) => (typeof d[s.key] === "number" ? (d[s.key] as number) : 0))));
  return (
    <figure className="card chart" aria-label={title}>
      <figcaption className="chart-head">
        <h2 className="card-title">{title}</h2>
        <ul className="chart-legend">
          {series.length > 1 && series.map((s) => (
            <li key={s.key}><span className="swatch" style={{ background: s.color }} />{s.label}</li>
          ))}
          {threshold != null && <li><span className="swatch swatch-dashed" />{thresholdLabel}</li>}
        </ul>
      </figcaption>
      <p className="sr-only">{summary}</p>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: endLabels ? 72 : 16, bottom: 0, left: -12 }}>
            <CartesianGrid stroke="var(--color-chart-grid)" vertical={false} />
            {bands.map((b) => (
              <ReferenceArea key={b.from} x1={b.from} x2={b.to} fill="var(--color-bg-tertiary)" fillOpacity={0.7} ifOverflow="hidden" />
            ))}
            <XAxis dataKey="x" tickFormatter={(x: string) => xTick(x, compact)} ticks={ticks} interval={ticks ? 0 : "preserveStartEnd"} minTickGap={ticks ? 0 : 24} tick={{ fill: "var(--color-chart-axis)", fontSize: 12 }} stroke="var(--color-chart-grid)" />
            <YAxis domain={[0, Math.ceil(max * 1.1)]} tick={{ fill: "var(--color-chart-axis)", fontSize: 12 }} stroke="var(--color-chart-grid)" width={44} allowDecimals={series[0].digits > 0} />
            {threshold != null && (
              <ReferenceLine y={threshold} stroke="var(--color-chart-threshold)" strokeDasharray="6 4" strokeWidth={1.5} />
            )}
            <Tooltip
              cursor={{ stroke: "var(--color-chart-axis)", strokeWidth: 1 }}
              content={({ active, label, payload }) =>
                active && payload?.length ? (
                  <div className="chart-tip">
                    <div className="chart-tip-x">{xTooltip(String(label))}</div>
                    {series.map((s) => {
                      const v = payload[0].payload[s.key];
                      return (
                        <div key={s.key}><span className="swatch" style={{ background: s.color }} />{s.label} <strong>{typeof v === "number" ? `${v.toFixed(s.digits)} ${s.unit}` : "—"}</strong></div>
                      );
                    })}
                  </div>
                ) : null
              }
            />
            {series.map((s) => (
              <Line key={s.key} dataKey={s.key} stroke={s.color} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--color-bg-secondary)" }}
                isAnimationActive={false} connectNulls={false}
                label={(p: { index?: number; x?: number | string; y?: number | string }) =>
                  endLabels && p.index === last ? (
                    <text key="l" x={Number(p.x) + 6} y={Number(p.y) + 4} fontSize={12} fill="var(--color-text-secondary)">{s.label}</text>
                  ) : <g key={p.index} />
                } />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
