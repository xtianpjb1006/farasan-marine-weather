import { classify, hourOf, windowHours } from "../lib/classify";
import { daySummary } from "../lib/summary";
import { DATA_SOURCE, clock, compass, kn, m } from "../lib/format";
import { addDays, todayIn } from "../lib/dates";
import { enabledPoints, useSettings } from "../state/settings";
import { useWeather } from "../state/useWeather";
import { StatusBar } from "../components/StatusBar";
import { VerdictPanel } from "../components/VerdictPanel";
import { PointTable } from "../components/PointTable";
import { NotLoaded } from "../components/ui";
import { href } from "../router";

const pad = (h: number) => `${String(h).padStart(2, "0")}:00`;

export function DayReport({ date }: { date: string }) {
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && !isNaN(Date.parse(date)) && date >= "1950-01-01";
  const s = useSettings();
  const today = todayIn(s.timezone);
  const tooFar = date > addDays(today, 15);
  const w = useWeather(valid && !tooFar ? date : today, valid && !tooFar ? date : today);

  if (!valid || tooFar)
    return (
      <div className="page">
        <BackLink />
        <div className="card empty">
          <h1>No report for this date</h1>
          <p>{!valid ? `"${date}" is not a valid date.` : "Forecasts only reach about two weeks ahead."}</p>
        </div>
      </div>
    );

  const points = enabledPoints(s);
  const ids = points.map((p) => p.id);
  const hours = windowHours(s);
  const rs = w.result?.readings.filter((r) => r.time.startsWith(date)) ?? [];
  const res = classify(rs, ids, hours, s);
  const name = (id: string) => s.points.find((p) => p.id === id)?.name ?? id;
  const windowLabel = `${pad(s.windowStartHour)}–${pad(s.windowEndHour)}`;
  const summary = daySummary(res, { date, isFuture: date >= today, windThresholdKn: s.windThresholdKn, waveThresholdM: s.waveThresholdM, windowLabel, pointCount: points.length, name });
  const at = (id: string, h: number) => rs.find((r) => r.pointId === id && hourOf(r.time) === h);
  const peakAt = (t?: string, id?: string) => rs.find((r) => r.time === t && r.pointId === id);
  const withData = new Set(rs.filter((r) => r.sustainedKn != null).map((r) => r.pointId)).size;

  return (
    <div className="page">
      <BackLink />
      <StatusBar w={w} pointsWithData={withData} pointsTotal={points.length} />
      {!w.result && w.loading ? (
        <div className="card skeleton" aria-busy="true">Loading {date}…</div>
      ) : w.result?.failedDates.includes(date) ? (
        <NotLoaded date={date} w={w} />
      ) : (
        <>
          <VerdictPanel date={date} res={res} stale={w.result?.stale}>
            <a className="btn-link btn-inline" href={href("/reports/export", { scope: "range", from: date, to: date })}>Export this day</a>
          </VerdictPanel>

          <section className="card prose" aria-labelledby="sum-h">
            <h2 id="sum-h" className="card-title">Summary</h2>
            {summary.map((p, i) => (i === 0 ? <p key={i}><strong>{p}</strong></p> : <p key={i}>{p}</p>))}
          </section>

          <section className="card" aria-labelledby="stats-h">
            <h2 id="stats-h" className="card-title">Statistics</h2>
            <dl className="figures figures-6">
              <Stat label="Max wind" v={kn(res.maxSustained?.value)} />
              <Stat label="Average wind" v={kn(res.avgSustainedKn)} />
              <Stat label="Max gust" v={kn(res.maxGust?.value)} />
              <Stat label="Wind dir. at peak" v={compass(peakAt(res.maxSustained?.time, res.maxSustained?.pointId)?.windDir)} />
              <Stat label="Max wave" v={m(res.maxWave?.value)} />
              <Stat label="Average wave" v={m(res.avgWaveM)} />
              <Stat label="Wave dir. at peak" v={compass(peakAt(res.maxWave?.time, res.maxWave?.pointId)?.waveDir)} />
              <Stat label="Points affected" v={`${res.affectedPointIds.length} / ${points.length}`} />
            </dl>
          </section>

          <PointTable readings={rs} points={points} hours={hours} windowLabel={windowLabel} />

          <section className="card" aria-labelledby="grid-h">
            <h2 id="grid-h" className="card-title">Wind by point and hour</h2>
            <p className="card-sub">Sustained / gust in knots. Red = sustained wind at or above {s.windThresholdKn} kn (gusts are not counted).</p>
            <div className="scroll-x" tabIndex={0}>
              <table className="table grid-table">
                <thead>
                  <tr>
                    <th scope="col">Point</th>
                    {hours.map((h) => <th key={h} scope="col" className="num">{pad(h)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {points.map((p) => (
                    <tr key={p.id}>
                      <th scope="row">{p.name}</th>
                      {hours.map((h) => {
                        const r = at(p.id, h);
                        const over = (v?: number | null) => v != null && v >= s.windThresholdKn;
                        return (
                          <td key={h} className={`num ${over(r?.sustainedKn) ? "cell-over" : ""}`}>
                            {/* 1 decimal: whole knots would show 19.6 as "20" without the red mark */}
                            {r?.sustainedKn == null ? "—" : `${r.sustainedKn.toFixed(1)} / ${r.gustKn?.toFixed(1) ?? "—"}`}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card source" aria-labelledby="src-h">
            <h2 id="src-h" className="card-title">Data source</h2>
            <ul>
              {res.dataTypes.map((t) => <li key={t}>{DATA_SOURCE[t]}</li>)}
            </ul>
            <p>Last update: {w.result?.fetchedAt ? clock(w.result.fetchedAt, s.timezone) : "—"} ({s.timezone}).</p>
            <p><a href="https://open-meteo.com/" target="_blank" rel="noopener">Weather data by Open-Meteo.com</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.</p>
            {date < today && <p className="note">Past values are model data, not measurements, and may understate peak winds and gusts — most so for reanalysis.</p>}
          </section>
        </>
      )}
    </div>
  );
}

function BackLink() {
  return (
    <a className="text-link back" href="#/" onClick={(e) => { if (history.length > 1) { e.preventDefault(); history.back(); } }}>
      ← Back
    </a>
  );
}

function Stat({ label, v }: { label: string; v: string }) {
  return (
    <div className="fig">
      <dt>{label}</dt>
      <dd><span className="fig-value fig-value-sm">{v}</span></dd>
    </div>
  );
}
