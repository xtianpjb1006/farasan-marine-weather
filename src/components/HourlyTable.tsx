import { classify, hourOf, type Reading } from "../lib/classify";
import { compass, kn, m } from "../lib/format";
import { useSettings } from "../state/settings";
import { StatusChip } from "./ui";

/** Window hours for one date: max across points per hour, status from the shared classifier. */
export function HourlyTable({ readings, pointIds, hours }: { readings: Reading[]; pointIds: string[]; hours: number[] }) {
  const s = useSettings();
  return (
    <section className="card" aria-labelledby="hourly-h">
      <h2 id="hourly-h" className="card-title">Hour by hour</h2>
      <p className="card-sub">Highest value across all {pointIds.length} points each hour.</p>
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Time</th>
            <th scope="col" className="num">Wind</th>
            <th scope="col">Dir</th>
            <th scope="col" className="num">Gust</th>
            <th scope="col" className="num">Wave</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {hours.map((h) => {
            const res = classify(readings, pointIds, [h], s);
            const dir = readings.find((r) => r.pointId === res.maxSustained?.pointId && hourOf(r.time) === h)?.windDir;
            const bad = (v: number | undefined) => (v != null && v >= s.windThresholdKn ? "over" : undefined);
            return (
              <tr key={h} className={`row-${res.status.toLowerCase()}`}>
                <th scope="row">{String(h).padStart(2, "0")}:00</th>
                <td className={`num ${bad(res.maxSustained?.value) ?? ""}`}>{kn(res.maxSustained?.value)}</td>
                <td>{compass(dir)}</td>
                <td className={`num ${bad(res.maxGust?.value) ?? ""}`}>{kn(res.maxGust?.value)}</td>
                <td className={`num ${res.waveWarning ? "wave-over" : ""}`}>{m(res.maxWave?.value)}</td>
                <td><StatusChip status={res.status} size="sm" /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
