import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/** Single-series bar chart: title names the series (no legend), values labelled on bars. */
export function BarsChart({
  title, sub, data, color, unit, horizontal = false, summary, height,
}: {
  title: string;
  sub?: string;
  data: { label: string; value: number; tip?: string }[];
  color: string;
  unit: string;
  horizontal?: boolean; // category labels on the left (long names)
  summary: string;
  height?: number;
}) {
  const h = height ?? (horizontal ? Math.max(160, data.length * 30 + 30) : 220);
  const axis = { fill: "var(--color-chart-axis)", fontSize: 12 };
  return (
    <figure className="card chart" aria-label={title}>
      <figcaption className="chart-head">
        <h2 className="card-title">{title}</h2>
        {sub && <span className="card-sub" style={{ margin: 0 }}>{sub}</span>}
      </figcaption>
      <p className="sr-only">{summary}</p>
      <div style={{ height: h }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 16, right: 32, bottom: 0, left: horizontal ? 8 : -12 }} barCategoryGap={horizontal ? 6 : "20%"}>
            <CartesianGrid stroke="var(--color-chart-grid)" horizontal={!horizontal} vertical={horizontal} />
            {horizontal ? (
              <>
                <XAxis type="number" allowDecimals={false} tick={axis} stroke="var(--color-chart-grid)" />
                <YAxis type="category" dataKey="label" width={150} tick={axis} stroke="var(--color-chart-grid)" interval={0} />
              </>
            ) : (
              <>
                <XAxis dataKey="label" tick={axis} stroke="var(--color-chart-grid)" interval="preserveStartEnd" minTickGap={8} />
                <YAxis allowDecimals={false} tick={axis} stroke="var(--color-chart-grid)" width={44} />
              </>
            )}
            <Tooltip
              cursor={{ fill: "var(--color-bg-tertiary)" }}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <div className="chart-tip">
                    <div className="chart-tip-x">{payload[0].payload.tip ?? payload[0].payload.label}</div>
                    <strong>{payload[0].payload.value} {unit}</strong>
                  </div>
                ) : null
              }
            />
            <Bar dataKey="value" fill={color} radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]} isAnimationActive={false}>
              <LabelList dataKey="value" position={horizontal ? "right" : "top"} fill="var(--color-text-secondary)" fontSize={12} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
