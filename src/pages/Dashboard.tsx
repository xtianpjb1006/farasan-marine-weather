import { classify, displayHours, windowHours } from "../lib/classify";
import { addDays, daysBetween, nextWindowDate, todayIn } from "../lib/dates";
import { enabledPoints, useSettings } from "../state/settings";
import { useWeather } from "../state/useWeather";
import { StatusBar } from "../components/StatusBar";
import { VerdictPanel } from "../components/VerdictPanel";
import { HourlyTable } from "../components/HourlyTable";
import { DayStrip } from "../components/DayStrip";
import { href } from "../router";
import { NotLoaded } from "../components/ui";

export function Dashboard({ query }: { query: URLSearchParams }) {
  const s = useSettings();
  const today = todayIn(s.timezone);
  const auto = nextWindowDate(s.timezone, s.windowEndHour) === today ? "today" : "tomorrow";
  const which = query.get("day") === "today" || query.get("day") === "tomorrow" ? query.get("day")! : auto;
  const date = which === "today" ? today : addDays(today, 1);

  const w = useWeather(today, addDays(today, 6));
  const points = enabledPoints(s);
  const ids = points.map((p) => p.id);
  const hours = windowHours(s);
  const all = w.result?.readings ?? [];
  const dayReadings = all.filter((r) => r.time.startsWith(date));
  const res = classify(dayReadings, ids, hours, s);
  const withData = new Set(dayReadings.filter((r) => r.sustainedKn != null).map((r) => r.pointId)).size;

  return (
    <div className="page">
      <StatusBar w={w} pointsWithData={withData} pointsTotal={points.length} />
      {!w.result && w.loading ? (
        <div className="card skeleton" aria-busy="true">Loading the sailing window…</div>
      ) : (
        <div className="dash">
          <div className="dash-main">
            {w.result?.failedDates.includes(date) ? <NotLoaded date={date} w={w} /> : <>
            <VerdictPanel date={date} res={res} stale={w.result?.stale}>
              <div className="segmented" role="group" aria-label="Day">
                {(["today", "tomorrow"] as const).map((d) => (
                  <a key={d} href={href("/", { day: d })} aria-current={(which === d) ? "true" : undefined} className="seg">
                    {d === "today" ? "Today" : "Tomorrow"}
                  </a>
                ))}
              </div>
            </VerdictPanel>
            <HourlyTable readings={dayReadings} pointIds={ids} hours={displayHours(s)} />
            </>}
          </div>
          <div className="dash-side">
            <DayStrip dates={daysBetween(today, addDays(today, 6))} readings={all} pointIds={ids} hours={hours} current={date} failed={w.result?.failedDates ?? []} />
          </div>
        </div>
      )}
    </div>
  );
}
