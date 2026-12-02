import { useState } from "react";
import { hourRanges, windowHours } from "../lib/classify";
import { classifyDays, periodStats } from "../lib/stats";
import { DATA_TYPE_LABEL, kn, m } from "../lib/format";
import { addDays, daysBetween, longDate, monthEnd, monthStart, todayIn, weekday } from "../lib/dates";
import { enabledPoints, useSettings } from "../state/settings";
import { useWeather } from "../state/useWeather";
import { StatusBar } from "../components/StatusBar";
import { Tabs } from "../components/Tabs";
import { StatusChip } from "../components/ui";
import { PeriodStatsCard } from "../components/PeriodStatsCard";
import { SeriesChart } from "../components/SeriesChart";
import { BarsChart } from "../components/BarsChart";
import { HISTORY_TABS } from "./History";
import { href } from "../router";

type Mode = "date" | "month" | "year" | "custom";
const MIN = "1950-01-01";
const MAX_DAYS = 3 * 366; // ~1 request per source per month; 3 years ≈ 72 requests

const isDate = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));

export function HistoryTable({ query }: { query: URLSearchParams }) {
  const s = useSettings();
  const today = todayIn(s.timezone);
  const horizon = addDays(today, 6);
  const qf = query.get("from"), qt = query.get("to");
  const valid = isDate(qf) && isDate(qt) && qf <= qt && qf >= MIN && qt <= horizon && daysBetween(qf, qt).length <= MAX_DAYS;
  const from = valid ? qf! : monthStart(today.slice(0, 7));
  const to = valid ? qt! : today;
  const w = useWeather(from, to);
  const points = enabledPoints(s);
  const ids = points.map((p) => p.id);
  const hours = windowHours(s);
  const rs = w.result?.readings ?? [];
  const dates = daysBetween(from, to);
  const failed = w.result?.failedDates ?? [];
  const days = classifyDays(rs, dates, ids, hours, s, horizon, failed);
  const st = periodStats(days);
  const loading = !w.result && w.loading;
  const multiYear = from.slice(0, 4) !== to.slice(0, 4);
  const span = dates.length;

  // Monthly BAD frequency
  const months = [...new Set(dates.map((d) => d.slice(0, 7)))];
  const monthly = months.map((ym) => {
    const ms = periodStats(days.filter((d) => d.date.startsWith(ym)));
    const name = new Date(ym + "-01T00:00:00Z").toLocaleDateString("en-US", { month: "short", year: multiYear ? "2-digit" : undefined, timeZone: "UTC" });
    return { label: name, value: ms.bad, tip: `${name}: ${ms.bad} BAD of ${ms.analysed} days${ms.pctBad != null ? ` (${ms.pctBad.toFixed(0)}%)` : ""}` };
  });
  // Location comparison: each point classified on its own, per day
  const byPoint = points
    .map((p) => ({ label: p.name, value: periodStats(classifyDays(rs, dates, [p.id], hours, s, horizon, failed)).bad }))
    .sort((a, b) => b.value - a.value);

  const daily = days.map((d) => ({ x: d.date, wind: d.res?.maxSustained?.value ?? null, gust: d.res?.maxGust?.value ?? null, wave: d.res?.maxWave?.value ?? null }));
  const monthTicks = span > 62 ? months.map((ym) => `${ym}-01`).filter((d) => d >= from) : undefined;
  const tick = (x: string, compact: boolean) =>
    monthTicks ? new Date(x + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }).slice(0, compact ? 1 : 3) : String(Number(x.slice(8)));
  const tip = (x: string) => `${weekday(x)}, ${longDate(x)}`;

  return (
    <div className="page">
      <Tabs items={HISTORY_TABS} current="table" />
      <StatusBar w={w} pointsWithData={new Set(rs.filter((r) => r.sustainedKn != null).map((r) => r.pointId)).size} pointsTotal={points.length} />
      <RangePicker from={from} to={to} today={today} horizon={horizon} invalid={!valid && (qf != null || qt != null)} />

      <PeriodStatsCard st={st} loading={loading} label="Period statistics" withYear={multiYear} />

      {!loading && (
        <>
          <SeriesChart
            title="Daily maximum wind"
            data={daily}
            series={[
              { key: "wind", label: "Sustained", color: "var(--color-chart-wind)", unit: "kn", digits: 1 },
              { key: "gust", label: "Gust", color: "var(--color-chart-gust)", unit: "kn", digits: 1 },
            ]}
            threshold={s.windThresholdKn}
            thresholdLabel={`${s.windThresholdKn} kn threshold`}
            ticks={monthTicks}
            xTick={tick}
            xTooltip={tip}
            summary={`Daily maximum sustained wind and gust in the monitoring window, ${longDate(from)} to ${longDate(to)}. ${st.bad} BAD days.`}
          />
          <SeriesChart
            title="Daily maximum wave height"
            data={daily}
            series={[{ key: "wave", label: "Wave height", color: "var(--color-chart-wave)", unit: "m", digits: 2 }]}
            threshold={s.waveThresholdM}
            thresholdLabel={`${s.waveThresholdM} m wave warning`}
            ticks={monthTicks}
            xTick={tick}
            xTooltip={tip}
            height={200}
            summary={`Daily maximum significant wave height in the monitoring window.`}
          />
          <div className="chart-pair">
            <BarsChart
              title="BAD days per month"
              data={monthly}
              color="var(--color-status-bad)"
              unit="BAD days"
              summary={monthly.map((x) => x.tip).join("; ")}
            />
            <BarsChart
              title="BAD days by location"
              sub="Each point classified on its own"
              data={byPoint}
              color="var(--color-chart-wind)"
              unit="BAD days"
              horizontal
              summary={byPoint.map((x) => `${x.label}: ${x.value}`).join("; ")}
            />
          </div>

          <section className="card" aria-labelledby="days-h">
            <div className="card-head">
              <h2 id="days-h" className="card-title">Daily records</h2>
              <a className="btn-link btn-inline" href={href("/reports/export", { scope: "range", from, to })}>Export this range</a>
            </div>
            <div className="scroll-x" tabIndex={0}>
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="num">Max wind</th>
                    <th scope="col" className="num">Max gust</th>
                    <th scope="col" className="num">Avg wind</th>
                    <th scope="col" className="num">Max wave</th>
                    <th scope="col">Affected hours</th>
                    <th scope="col">Data</th>
                  </tr>
                </thead>
                <tbody>
                  {days.map(({ date, res: r, failed: notLoaded }) => (
                    <tr key={date} className={r ? `row-${r.status.toLowerCase()}` : ""}>
                      <th scope="row"><a href={href(`/day/${date}`)}>{weekday(date)} {longDate(date)}</a></th>
                      {r ? (
                        <>
                          <td><StatusChip status={r.status} size="sm" /></td>
                          <td className="num">{kn(r.maxSustained?.value)}</td>
                          <td className="num">{kn(r.maxGust?.value)}</td>
                          <td className="num">{kn(r.avgSustainedKn)}</td>
                          <td className="num">{m(r.maxWave?.value)}{r.waveWarning && " ⚠"}</td>
                          <td>{r.affectedHours.length ? hourRanges(r.affectedHours) : "None"}</td>
                          <td>{r.dataTypes.map((t) => DATA_TYPE_LABEL[t]).join(", ") || "—"}</td>
                        </>
                      ) : (
                        <td colSpan={7} className={notLoaded ? "t-bad" : "muted"}>{notLoaded ? "Not loaded — download failed, use Retry" : "Not forecast yet"}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <p className="note">Past days are model data (archived forecasts or reanalysis), not measurements, and may understate peak winds and gusts.</p>
        </>
      )}
      {loading && <div className="card skeleton" aria-busy="true">Loading {span} days… a full year takes about 10–20 seconds the first time.</div>}
    </div>
  );
}

function RangePicker({ from, to, today, horizon, invalid }: { from: string; to: string; today: string; horizon: string; invalid: boolean }) {
  const ends = (full: string) => to === full || to === today;
  const guess: Mode =
    from === to ? "date"
    : from.endsWith("-01-01") && ends(`${from.slice(0, 4)}-12-31`) ? "year"
    : from.endsWith("-01") && ends(monthEnd(from.slice(0, 7))) ? "month"
    : "custom";
  const [mode, setMode] = useState<Mode>(guess);
  const [cf, setCf] = useState(from);
  const [ct, setCt] = useState(to);
  const go = (f: string, t: string) => (location.hash = href("/history/table", { from: f, to: t < horizon ? t : horizon }));
  const capToday = (d: string) => (d > today ? today : d);
  const years = Array.from({ length: Number(today.slice(0, 4)) - 1950 + 1 }, (_, i) => String(Number(today.slice(0, 4)) - i));

  return (
    <section className="card range" aria-label="Choose period">
      <div className="segmented" role="group" aria-label="Period type">
        {(["date", "month", "year", "custom"] as Mode[]).map((md) => (
          <button key={md} className="seg" aria-pressed={mode === md} onClick={() => setMode(md)}>
            {md === "date" ? "Date" : md === "month" ? "Month" : md === "year" ? "Year" : "Custom"}
          </button>
        ))}
      </div>
      <div className="range-inputs">
        {mode === "date" && (
          <label className="date-field">Date{" "}
            <input type="date" value={from === to ? from : ""} min={MIN} max={horizon} onChange={(e) => e.target.value && go(e.target.value, e.target.value)} />
          </label>
        )}
        {mode === "month" && (
          <label className="date-field">Month{" "}
            <input type="month" value={from.slice(0, 7)} min="1950-01" max={today.slice(0, 7)} onChange={(e) => e.target.value && go(monthStart(e.target.value), capToday(monthEnd(e.target.value)))} />
          </label>
        )}
        {mode === "year" && (
          <label className="date-field">Year{" "}
            <select value={from.slice(0, 4)} onChange={(e) => go(`${e.target.value}-01-01`, capToday(`${e.target.value}-12-31`))}>
              {years.map((y) => <option key={y}>{y}</option>)}
            </select>
          </label>
        )}
        {mode === "custom" && (
          <form className="range-custom" onSubmit={(e) => { e.preventDefault(); if (cf && ct && cf <= ct) go(cf, ct); }}>
            <label className="date-field">From <input type="date" value={cf} min={MIN} max={horizon} onChange={(e) => setCf(e.target.value)} /></label>
            <label className="date-field">To <input type="date" value={ct} min={cf || MIN} max={horizon} onChange={(e) => setCt(e.target.value)} /></label>
            <button className="btn-link" type="submit" disabled={!cf || !ct || cf > ct}>Show</button>
          </form>
        )}
      </div>
      <p className="range-now">
        Showing {longDate(from)}{from !== to && ` – ${longDate(to)}`} ({daysBetween(from, to).length} days).
        {invalid && <strong className="t-bad"> That range was invalid (max 3 years, from 1950, to {longDate(horizon)}) — showing this month instead.</strong>}
      </p>
    </section>
  );
}
