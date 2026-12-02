import { windowHours } from "../lib/classify";
import { classifyDays } from "../lib/stats";
import { STATUS_WORD } from "../lib/format";
import { daysBetween, longDate, nextMonth, todayIn, weekday } from "../lib/dates";
import { enabledPoints, useSettings } from "../state/settings";
import { useWeather } from "../state/useWeather";
import { StatusBar } from "../components/StatusBar";
import { Tabs } from "../components/Tabs";
import { href } from "../router";

export const REPORT_TABS = [
  { id: "log", label: "Daily Log", href: href("/reports") },
  { id: "export", label: "Export", href: href("/reports/export") },
];
const MIN_MONTH = "1950-01";

/** One line per day, newest first: date + status word only (owner decision). */
export function DailyLog({ query }: { query: URLSearchParams }) {
  const s = useSettings();
  const today = todayIn(s.timezone);
  const q = query.get("since") ?? "";
  const since = /^\d{4}-\d{2}$/.test(q) && q >= MIN_MONTH && q <= today.slice(0, 7) ? q : `${today.slice(0, 4)}-01`;
  const from = `${since}-01`;
  const w = useWeather(from, today);
  const ids = enabledPoints(s).map((p) => p.id);
  const days = classifyDays(w.result?.readings ?? [], daysBetween(from, today), ids, windowHours(s), s, today, w.result?.failedDates).reverse();
  const loading = !w.result && w.loading;
  const months = [...new Set(days.map((d) => d.date.slice(0, 7)))];
  const earlier = nextMonth(since, -3) < MIN_MONTH ? MIN_MONTH : nextMonth(since, -3);
  const monthName = (ym: string) => new Date(ym + "-01T00:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <div className="page">
      <Tabs items={REPORT_TABS} current="log" />
      <StatusBar w={w} pointsWithData={new Set((w.result?.readings ?? []).filter((r) => r.sustainedKn != null).map((r) => r.pointId)).size} pointsTotal={ids.length} />
      <div className="card-head">
        <h1 className="page-title">Daily Log</h1>
        <a className="btn-link btn-inline" href={href("/reports/export", { scope: "range", from, to: today })}>Export this list</a>
      </div>

      {loading ? (
        <div className="card skeleton" aria-busy="true">Loading {days.length} days since {monthName(since)}…</div>
      ) : (
        months.map((ym) => {
          const list = days.filter((d) => d.date.startsWith(ym));
          const bad = list.filter((d) => d.res?.status === "BAD").length;
          const loaded = list.filter((d) => d.res).length;
          return (
            <section key={ym} className="card log-month" aria-labelledby={`m-${ym}`}>
              <h2 id={`m-${ym}`} className="card-title">
                {monthName(ym)} <span className="log-count">{bad} BAD of {loaded}{loaded < list.length && `, ${list.length - loaded} not loaded`}</span>
              </h2>
              <ol className="log">
                {list.map(({ date, res }) => (
                  <li key={date}>
                    <a href={href(`/day/${date}`)} className="log-row">
                      <span className="log-date">{longDate(date)} ({weekday(date)}){date === today && <span className="log-today"> · today, forecast</span>}</span>
                      {res ? (
                        <span className={`log-status t-${res.status.toLowerCase()}`}>{STATUS_WORD[res.status]}</span>
                      ) : (
                        <span className="log-status t-unavailable">NOT LOADED</span>
                      )}
                    </a>
                  </li>
                ))}
              </ol>
            </section>
          );
        })
      )}

      {!loading && since > MIN_MONTH && (
        <a className="btn-link log-more" href={href("/reports", { since: earlier })}>Load earlier months ({monthName(earlier)} – {monthName(nextMonth(since, -1))})</a>
      )}
    </div>
  );
}
