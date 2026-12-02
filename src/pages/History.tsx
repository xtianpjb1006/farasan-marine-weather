import { hourRanges, windowHours } from "../lib/classify";
import { classifyDays, periodStats, type DayRow } from "../lib/stats";
import { STATUS_WORD, kn } from "../lib/format";
import { addDays, daysBetween, longDate, monthEnd, monthStart, nextMonth, todayIn } from "../lib/dates";
import { enabledPoints, useSettings } from "../state/settings";
import { useWeather } from "../state/useWeather";
import { StatusBar } from "../components/StatusBar";
import { Tabs } from "../components/Tabs";
import { PeriodStatsCard } from "../components/PeriodStatsCard";
import { href } from "../router";

export const HISTORY_TABS = [
  { id: "calendar", label: "Calendar", href: href("/history") },
  { id: "table", label: "Table", href: href("/history/table") },
];
const MIN_MONTH = "1950-01";
const SHORT: Record<string, string> = { GOOD: "G", BAD: "B", PARTIAL: "P", UNAVAILABLE: "–" };

export function HistoryCalendar({ query }: { query: URLSearchParams }) {
  const s = useSettings();
  const today = todayIn(s.timezone);
  const horizon = addDays(today, 6); // last forecast day we load
  const q = query.get("month") ?? "";
  const month = /^\d{4}-\d{2}$/.test(q) && q >= MIN_MONTH && q <= today.slice(0, 7) ? q : today.slice(0, 7);
  const from = monthStart(month);
  const to = monthEnd(month) < horizon ? monthEnd(month) : horizon;
  const w = useWeather(from, to);
  const points = enabledPoints(s);
  const ids = points.map((p) => p.id);
  const days = classifyDays(w.result?.readings ?? [], daysBetween(from, monthEnd(month)), ids, windowHours(s), s, horizon, w.result?.failedDates);
  const st = periodStats(days);
  const label = new Date(from + "T00:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  const lead = new Date(from + "T00:00:00Z").getUTCDay(); // Sunday-first weeks
  const go = (ym: string) => href("/history", { month: ym });
  const loading = !w.result && w.loading;

  return (
    <div className="page">
      <Tabs items={HISTORY_TABS} current="calendar" />
      <StatusBar w={w} pointsWithData={new Set((w.result?.readings ?? []).filter((r) => r.sustainedKn != null).map((r) => r.pointId)).size} pointsTotal={points.length} />

      <div className="month-nav">
        <a className="btn-link" href={go(nextMonth(month, -1))} aria-disabled={month <= MIN_MONTH} aria-label="Previous month">←</a>
        <h1 className="page-title month-title">{label}</h1>
        <a className="btn-link" href={go(nextMonth(month))} aria-disabled={month >= today.slice(0, 7)} aria-label="Next month"
          onClick={(e) => month >= today.slice(0, 7) && e.preventDefault()}>→</a>
        <label className="date-field">
          <span className="sr-only">Go to month</span>
          <input type="month" value={month} min={MIN_MONTH} max={today.slice(0, 7)} onChange={(e) => e.target.value && (location.hash = go(e.target.value))} />
        </label>
        <a className="btn-link btn-inline" href={href("/reports/export", { scope: "month", month })}>Export this month</a>
      </div>

      <PeriodStatsCard st={st} loading={loading} label="Monthly statistics" />

      <section className="card" aria-labelledby="cal-h">
        <h2 id="cal-h" className="sr-only">{label} calendar</h2>
        <div className="cal" aria-busy={loading}>
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div key={d} className="cal-dow" aria-hidden>{d}</div>
          ))}
          {Array.from({ length: lead }, (_, i) => <div key={"pad" + i} aria-hidden />)}
          {days.map((d) => <DayCell key={d.date} d={d} loading={loading} today={today} />)}
        </div>
        <p className="cal-key">
          <b>B</b> BAD · <b>G</b> GOOD · <b>P</b> PARTIAL DATA · <b>–</b> DATA UNAVAILABLE · blank = not forecast yet · "not loaded" = download failed (Retry above). Each cell: peak sustained wind, peak gust (g), in kn, and max wave (m) in the {String(s.windowStartHour).padStart(2, "0")}:00–{String(s.windowEndHour).padStart(2, "0")}:00 window.
        </p>
      </section>

      <p className="note">Past days are model data (archived forecasts or reanalysis), not measurements, and may understate peak winds and gusts.</p>
    </div>
  );
}

function DayCell({ d, loading, today }: { d: DayRow; loading: boolean; today: string }) {
  const threshold = useSettings().windThresholdKn;
  const n = Number(d.date.slice(8));
  if (!d.res || loading)
    return (
      <div className="cal-cell cal-none" aria-label={`${longDate(d.date)}: ${loading ? "loading" : d.failed ? "not loaded, download failed" : "not forecast yet"}`}>
        <span className="cal-n">{n}</span>
        {d.failed && !loading && <span className="cal-failed">not loaded</span>}
      </div>
    );
  const r = d.res;
  return (
    <a className={`cal-cell cal-${r.status.toLowerCase()}`} href={href(`/day/${d.date}`)} aria-current={d.date === today ? "date" : undefined}
      aria-label={`${longDate(d.date)}: ${STATUS_WORD[r.status]}, peak wind ${kn(r.maxSustained?.value)}`}>
      <span className="cal-top">
        <span className="cal-n">{n}</span>
        <span className="cal-code" aria-hidden>{SHORT[r.status]}</span>
        <span className={`chip chip-${r.status.toLowerCase()} chip-sm cal-chip`}>{STATUS_WORD[r.status]}</span>
      </span>
      {/* 1 decimal: whole knots would show a GOOD 19.6 as "20" */}
      {r.maxSustained && <span className="cal-fig">{r.maxSustained.value.toFixed(1)}</span>}
      {/* gust shown too: most BAD days here are gust-triggered with low sustained wind */}
      {r.maxGust && <span className={`cal-gust ${r.maxGust.value >= threshold ? "t-bad" : ""}`}>g {r.maxGust.value.toFixed(1)}</span>}
      {r.maxWave && <span className="cal-sub">{r.maxWave.value.toFixed(1)} m{r.waveWarning ? " ⚠" : ""}</span>}
      {r.status === "BAD" && <span className="cal-hours">{hourRanges(r.affectedHours)}</span>}
    </a>
  );
}
