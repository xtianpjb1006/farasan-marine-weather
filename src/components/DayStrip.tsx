import { classify, type Reading } from "../lib/classify";
import { kn } from "../lib/format";
import { longDate, weekday } from "../lib/dates";
import { useSettings } from "../state/settings";
import { href } from "../router";
import { StatusChip } from "./ui";

/** One tile per day; each opens that day's report. */
export function DayStrip({ dates, readings, pointIds, hours, current, failed = [] }: { dates: string[]; readings: Reading[]; pointIds: string[]; hours: number[]; current: string; failed?: string[] }) {
  const s = useSettings();
  return (
    <section className="card strip-card" aria-labelledby="strip-h">
      <div className="card-head">
        <h2 id="strip-h" className="card-title">Next 7 days</h2>
        <a href={href("/history", { month: current.slice(0, 7) })} className="text-link">Month view →</a>
      </div>
      <ol className="strip">
        {dates.map((d) => {
          const res = classify(readings.filter((r) => r.time.startsWith(d)), pointIds, hours, s);
          if (failed.includes(d))
            return (
              <li key={d}>
                <a href={href(`/day/${d}`)} className="tile" aria-current={d === current ? "date" : undefined}>
                  <span className="tile-day">{weekday(d)}</span>
                  <span className="tile-date">{longDate(d).replace(/, \d{4}$/, "")}</span>
                  <span className="tile-sub">Not loaded</span>
                </a>
              </li>
            );
          return (
            <li key={d}>
              <a href={href(`/day/${d}`)} className={`tile tile-${res.status.toLowerCase()}`} aria-current={d === current ? "date" : undefined}>
                <span className="tile-day">{weekday(d)}</span>
                <span className="tile-date">{longDate(d).replace(/, \d{4}$/, "")}</span>
                <StatusChip status={res.status} size="sm" />
                <span className="tile-fig">{kn(res.maxSustained?.value)}</span>
                <span className="tile-sub">{res.affectedHours.length} of {res.hoursInWindow} h ≥ {s.windThresholdKn} kn</span>
              </a>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
