import { classify, displayHours, hourOf, hourRules, windowHours, type Reading } from "../lib/classify";
import { STATUS_HEADLINE, STATUS_WORD, kn, m } from "../lib/format";
import { addDays, daysBetween, longDate, todayIn, weekday } from "../lib/dates";
import { enabledPoints, useSettings } from "../state/settings";
import { useWeather } from "../state/useWeather";
import { StatusBar } from "../components/StatusBar";
import { StatusChip } from "../components/ui";
import { SeriesChart, type Row } from "../components/SeriesChart";
import { href } from "../router";

const pad = (h: number) => `${String(h).padStart(2, "0")}:00`;

/** Wind and gust: max across points; wave: average across points, for each timestamp. */
function hourlyMax(rs: Reading[]): Row[] {
  const by = new Map<string, Row>();
  const waves = new Map<string, number[]>();
  for (const r of rs) {
    const row = by.get(r.time) ?? { x: r.time, wind: null, gust: null, wave: null };
    const up = (k: "wind" | "gust", v: number | null) => {
      if (v != null && (row[k] == null || v > (row[k] as number))) row[k] = v;
    };
    up("wind", r.sustainedKn);
    up("gust", r.gustKn);
    if (r.waveM != null) waves.set(r.time, [...(waves.get(r.time) ?? []), r.waveM]);
    by.set(r.time, row);
  }
  for (const [t, v] of waves) by.get(t)!.wave = v.reduce((a, b) => a + b, 0) / v.length;
  return [...by.values()].sort((a, b) => a.x.localeCompare(b.x));
}

export function Forecast() {
  const s = useSettings();
  const today = todayIn(s.timezone);
  const dates = daysBetween(today, addDays(today, 6));
  const w = useWeather(today, addDays(today, 6));
  const points = enabledPoints(s);
  const ids = points.map((p) => p.id);
  const hours = windowHours(s);
  const all = w.result?.readings ?? [];
  const rows = hourlyMax(all);
  const results = dates.map((d) => ({ d, res: classify(all.filter((r) => r.time.startsWith(d)), ids, hours, s) }));
  const bad = results.filter((x) => x.res.status === "BAD");
  const after = displayHours(s).filter((h) => h > s.windowEndHour);
  const cells = (d: string, hs: number[], label: string, extra = "") => (
    <ol className={`hour-cells ${extra}`} aria-label={label}>
      {hs.map((h) => {
        const hr = classify(all.filter((r) => r.time.startsWith(d) && hourOf(r.time) === h), ids, [h], hourRules(s, h));
        return (
          <li key={h} className={`hc hc-${hr.status.toLowerCase()}`} title={`${pad(h)} ${STATUS_WORD[hr.status]}`} aria-label={`${pad(h)} ${STATUS_WORD[hr.status]}`}>
            <span>{String(h).padStart(2, "0")}</span>
          </li>
        );
      })}
    </ol>
  );
  const withData = new Set(all.filter((r) => r.time.startsWith(today) && r.sustainedKn != null).map((r) => r.pointId)).size;
  const bands = dates.map((d) => ({ from: `${d}T${pad(s.windowStartHour)}`, to: `${d}T${pad(s.windowEndHour)}` }));
  const dayTicks = dates.map((d) => `${d}T00:00`);
  const tick = (x: string, compact: boolean) => (compact ? weekday(x.slice(0, 10)) : `${weekday(x.slice(0, 10))} ${Number(x.slice(8, 10))}`);
  const tip = (x: string) => `${weekday(x.slice(0, 10))} ${longDate(x.slice(0, 10)).replace(/, \d{4}$/, "")} · ${x.slice(11, 16)}`;

  return (
    <div className="page">
      <StatusBar w={w} pointsWithData={withData} pointsTotal={points.length} />
      <header className="page-head">
        <h1 className="page-title">7-day forecast</h1>
        <p className="card-sub">Monitoring window {pad(s.windowStartHour)}–{pad(s.windowEndHour)} each day. {bad.length ? `${bad.length} of 7 days BAD.` : "No BAD days forecast."}</p>
      </header>

      {!w.result && w.loading ? (
        <div className="card skeleton" aria-busy="true">Loading forecast…</div>
      ) : (
        <>
          <ol className="day-cards">
            {results.map(({ d, res }) => w.result?.failedDates.includes(d) ? (
              <li key={d}>
                <a className="card day-card" href={href(`/day/${d}`)}>
                  <div className="day-card-head"><span><strong>{weekday(d)}</strong> {longDate(d).replace(/, \d{4}$/, "")}</span></div>
                  <p className="day-card-sub t-bad">Not loaded — download failed. Use Retry above.</p>
                </a>
              </li>
            ) : (
              <li key={d}>
                <a className={`card day-card day-card-${res.status.toLowerCase()}`} href={href(`/day/${d}`)}>
                  <div className="day-card-head">
                    <span><strong>{weekday(d)}</strong> {longDate(d).replace(/, \d{4}$/, "")}</span>
                    <StatusChip status={res.status} size="sm" />
                  </div>
                  <p className="day-card-sub">{STATUS_HEADLINE[res.status]}</p>
                  <dl className="day-card-figs">
                    <div><dt>Wind</dt><dd>{kn(res.maxSustained?.value)}</dd></div>
                    <div><dt>Avg wave</dt><dd>{m(res.avgWaveM)}{res.waveWarning && <span className="wave-dot" title="Wave warning" aria-label="Wave warning"> ⚠</span>}</dd></div>
                  </dl>
                  {cells(d, hours, "Status by hour")}
                  <p className="hour-after-label">After the window — not counted</p>
                  {cells(d, after, "Status by hour after the window, not counted", "hour-cells-after")}
                </a>
              </li>
            ))}
          </ol>

          <SeriesChart
            title="Wind — highest across all points"
            data={rows}
            series={[
              { key: "wind", label: "Sustained", color: "var(--color-chart-wind)", unit: "kn", digits: 1 },
              { key: "gust", label: "Gust", color: "var(--color-chart-gust)", unit: "kn", digits: 1 },
            ]}
            threshold={s.windThresholdKn}
            thresholdLabel={`${s.windThresholdKn} kn threshold`}
            bands={bands}
            ticks={dayTicks}
            xTick={tick}
            xTooltip={tip}
            summary={`Hourly wind for the next 7 days. ${bad.length} days reach ${s.windThresholdKn} knots in the monitoring window.`}
          />
          <SeriesChart
            title="Wave height — average across all points"
            data={rows}
            series={[{ key: "wave", label: "Average wave height", color: "var(--color-chart-wave)", unit: "m", digits: 2 }]}
            threshold={s.waveThresholdM}
            thresholdLabel={`${s.waveThresholdM} m wave warning`}
            bands={bands}
            ticks={dayTicks}
            xTick={tick}
            xTooltip={tip}
            summary={`Hourly significant wave height, averaged across the points, for the next 7 days; warning level ${s.waveThresholdM} m.`}
            height={200}
          />
          <p className="map-legend">Shaded bands are the {pad(s.windowStartHour)}–{pad(s.windowEndHour)} monitoring window. Values outside it are shown for context and do not affect the verdict.</p>
        </>
      )}
    </div>
  );
}
