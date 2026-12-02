import type { PeriodStats } from "../lib/stats";
import { kn, m } from "../lib/format";
import { longDate } from "../lib/dates";

/** Totals for a period (History calendar + table). Highest-value dates include the year when the span crosses years. */
export function PeriodStatsCard({ st, loading, label, withYear = false }: { st: PeriodStats; loading: boolean; label: string; withYear?: boolean }) {
  const when = (d?: string) => (d ? (withYear ? longDate(d) : longDate(d).replace(/, \d{4}$/, "")) : undefined);
  const n = (v: number) => (loading ? "…" : String(v));
  return (
    <section className="card" aria-label={label}>
      <dl className="stats-row">
        <Stat label="Days analysed" v={n(st.analysed)} />
        <Stat label="BAD" v={n(st.bad)} cls="t-bad" />
        <Stat label="GOOD" v={n(st.good)} cls="t-good" />
        <Stat label="Partial" v={n(st.partial)} cls="t-partial" />
        <Stat label="Unavailable" v={n(st.unavailable)} />
        <Stat label="% BAD" v={loading || st.pctBad == null ? "—" : `${st.pctBad.toFixed(0)}%`} sub="of days with data" />
        <Stat label="Highest wind" v={kn(st.maxWind?.value)} sub={when(st.maxWind?.date)} />
        <Stat label="Highest wave" v={m(st.maxWave?.value)} sub={when(st.maxWave?.date)} />
      </dl>
    </section>
  );
}

function Stat({ label, v, sub, cls }: { label: string; v: string; sub?: string; cls?: string }) {
  return (
    <div className="fig">
      <dt>{label}</dt>
      <dd>
        <span className={`fig-value fig-value-sm ${cls ?? ""}`}>{v}</span>
        {sub && <span className="fig-sub">{sub}</span>}
      </dd>
    </div>
  );
}
