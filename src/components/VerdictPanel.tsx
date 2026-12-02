import type { Result } from "../lib/classify";
import { hourRanges } from "../lib/classify";
import { STATUS_HEADLINE, hhmm, kn, m } from "../lib/format";
import { longDate, weekday } from "../lib/dates";
import { useSettings } from "../state/settings";
import { DataTypeTags, StatusChip, WaveBadge } from "./ui";

const pad = (h: number) => `${String(h).padStart(2, "0")}:00`;

export function VerdictPanel({ date, res, stale, children }: { date: string; res: Result; stale?: boolean; children?: React.ReactNode }) {
  const s = useSettings();
  const name = (id: string) => s.points.find((p) => p.id === id)?.name ?? id;

  return (
    <section className={`card verdict verdict-${res.status.toLowerCase()}`} aria-labelledby="verdict-h">
      <div className="verdict-top">
        <p className="eyebrow">
          {weekday(date)}, {longDate(date)} · Monitoring window {pad(s.windowStartHour)}–{pad(s.windowEndHour)}
        </p>
        {children}
      </div>
      <div className="verdict-main" role="status" aria-live="polite">
        <h1 id="verdict-h" className="verdict-word">
          <StatusChip status={res.status} size="lg" />
        </h1>
        <p className="verdict-headline">{STATUS_HEADLINE[res.status]}</p>
      </div>

      {res.status === "BAD" && <WhyLine res={res} name={name} threshold={s.windThresholdKn} />}
      {res.status === "PARTIAL" && <p className="why">{res.missingSlots} point-hours have no wind data.</p>}

      <dl className="figures">
        <Fig label="Peak wind" value={kn(res.maxSustained?.value)} sub={res.maxSustained && `${hhmm(res.maxSustained.time)} · ${name(res.maxSustained.pointId)}`} />
        <Fig label="Peak gust" value={kn(res.maxGust?.value)} sub={res.maxGust && `${hhmm(res.maxGust.time)} · ${name(res.maxGust.pointId)}`} />
        <Fig label="Average wind" value={kn(res.avgSustainedKn)} />
        <Fig label="Max wave" value={m(res.maxWave?.value)} sub={res.maxWave && `${hhmm(res.maxWave.time)} · ${name(res.maxWave.pointId)}`} />
      </dl>

      <WaveBadge maxWave={res.maxWave?.value ?? null} threshold={s.waveThresholdM} />
      <div className="verdict-foot">
        <DataTypeTags types={res.dataTypes} stale={stale} />
      </div>
    </section>
  );
}

function WhyLine({ res, name, threshold }: { res: Result; name: (id: string) => string; threshold: number }) {
  const cause = res.trigger === "gust" ? "Gusts" : res.trigger === "sustained" ? "Sustained wind" : "Sustained wind and gusts";
  const pts = res.affectedPointIds.map(name);
  const shown = pts.slice(0, 3).join(", ") + (pts.length > 3 ? ` +${pts.length - 3} more` : "");
  return (
    <p className="why">
      <strong>{cause} ≥ {threshold} kn</strong> at {shown} · {hourRanges(res.affectedHours)}
    </p>
  );
}

function Fig({ label, value, sub }: { label: string; value: string; sub?: string | null }) {
  return (
    <div className="fig">
      <dt>{label}</dt>
      <dd>
        <span className="fig-value">{value}</span>
        {sub && <span className="fig-sub">{sub}</span>}
      </dd>
    </div>
  );
}
