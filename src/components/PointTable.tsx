import { classify, type Reading } from "../lib/classify";
import { kn, m } from "../lib/format";
import type { MonitoringPoint } from "../config/points";
import { useSettings } from "../state/settings";
import { StatusChip } from "./ui";

/** Each point classified on its own over the window (day report + map). */
export function PointTable({ readings, points, hours, windowLabel }: { readings: Reading[]; points: MonitoringPoint[]; hours: number[]; windowLabel: string }) {
  const s = useSettings();
  return (
    <section className="card" aria-labelledby="pts-h">
      <h2 id="pts-h" className="card-title">By point</h2>
      <p className="card-sub">Each point classified on its own over {windowLabel}.</p>
      <div className="scroll-x" tabIndex={0}>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Point</th>
              <th scope="col">Status</th>
              <th scope="col" className="num">Max wind</th>
              <th scope="col" className="num">Max gust</th>
              <th scope="col" className="num">Max wave</th>
              <th scope="col">Hours ≥ {s.windThresholdKn} kn</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => {
              const pr = classify(readings, [p.id], hours, s);
              return (
                <tr key={p.id} className={`row-${pr.status.toLowerCase()}`}>
                  <th scope="row">{p.name}</th>
                  <td><StatusChip status={pr.status} size="sm" /></td>
                  <td className="num">{kn(pr.maxSustained?.value)}</td>
                  <td className="num">{kn(pr.maxGust?.value)}</td>
                  <td className="num">{m(pr.maxWave?.value)}</td>
                  <td>{pr.affectedHours.length ? pr.affectedHours.map((h) => h.slice(0, 2)).join(", ") : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
