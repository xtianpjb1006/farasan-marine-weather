import { Fragment } from "react";
import { classify, hourOf, hourRules, type Reading } from "../lib/classify";
import { compass, kn, m } from "../lib/format";
import { useSettings } from "../state/settings";
import { StatusChip } from "./ui";

/** Hours for one date: max across points per hour, status from the shared classifier. Hours after the window are shown but not counted. */
export function HourlyTable({ readings, pointIds, hours }: { readings: Reading[]; pointIds: string[]; hours: number[] }) {
  const s = useSettings();
  return (
    <section className="card" aria-labelledby="hourly-h">
      <h2 id="hourly-h" className="card-title">Hour by hour</h2>
      <p className="card-sub">Wind and gust: highest across all {pointIds.length} points each hour. Wave: average across the points. An hour is BAD when sustained wind reaches {s.windThresholdKn} kn; gusts are shown but not counted.</p>
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Time</th>
            <th scope="col" className="num">Wind</th>
            <th scope="col">Dir</th>
            <th scope="col" className="num">Gust</th>
            <th scope="col" className="num">Avg wave</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {hours.map((h) => {
            const res = classify(readings, pointIds, [h], hourRules(s, h));
            const after = h > s.windowEndHour;
            const dir = readings.find((r) => r.pointId === res.maxSustained?.pointId && hourOf(r.time) === h)?.windDir;
            const bad = (v: number | undefined) => (v != null && v >= s.windThresholdKn ? "over" : undefined);
            return (
              <Fragment key={h}>
              {after && h === s.windowEndHour + 1 && (
                <tr className="row-divider"><th scope="rowgroup" colSpan={6}>After the monitoring window — shown for information, not counted in the day's verdict</th></tr>
              )}
              <tr className={`row-${res.status.toLowerCase()}${after ? " row-after" : ""}`}>
                <th scope="row">{String(h).padStart(2, "0")}:00</th>
                <td className={`num ${bad(res.maxSustained?.value) ?? ""}`}>{kn(res.maxSustained?.value)}</td>
                <td>{compass(dir)}</td>
                <td className="num">{kn(res.maxGust?.value)}</td>
                <td className={`num ${res.avgWaveM != null && res.avgWaveM >= s.waveThresholdM ? "wave-over" : ""}`}>{m(res.avgWaveM)}</td>
                <td><StatusChip status={res.status} size="sm" /></td>
              </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
