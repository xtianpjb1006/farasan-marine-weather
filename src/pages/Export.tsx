import { useState } from "react";
import { windowHours } from "../lib/classify";
import { loadRange } from "../lib/weather";
import { buildWorkbook, reportFileName } from "../lib/excel";
import { addDays, daysBetween, longDate, monthEnd, monthStart, todayIn } from "../lib/dates";
import { enabledPoints, useSettings } from "../state/settings";
import { cache } from "../state/useWeather";
import { Tabs } from "../components/Tabs";
import { REPORT_TABS } from "./Reports";

type Scope = "today" | "month" | "year" | "range" | "bad" | "all";
const SCOPES: { id: Scope; label: string; hint: string }[] = [
  { id: "today", label: "Today", hint: "Today's report (forecast)" },
  { id: "month", label: "Month", hint: "Every day of one month" },
  { id: "year", label: "Year", hint: "Every day of one year" },
  { id: "range", label: "Custom range", hint: "Any dates, up to 3 years" },
  { id: "bad", label: "BAD days only", hint: "Only BAD days in a range" },
  { id: "all", label: "All records", hint: "From Jan 1 of a year to today" },
];
const MIN = "1950-01-01";
const MAX_DAYS = 3 * 366;
const isDate = (s: string | null) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

export function ExportPage({ query }: { query: URLSearchParams }) {
  const s = useSettings();
  const today = todayIn(s.timezone);
  const horizon = addDays(today, 6);
  const q = (k: string) => query.get(k);
  const [scope, setScope] = useState<Scope>((SCOPES.find((x) => x.id === q("scope"))?.id ?? "month") as Scope);
  const [month, setMonth] = useState(/^\d{4}-\d{2}$/.test(q("month") ?? "") ? q("month")! : today.slice(0, 7));
  const [year, setYear] = useState(today.slice(0, 4));
  const [from, setFrom] = useState(isDate(q("from")) ? q("from")! : `${today.slice(0, 4)}-01-01`);
  const [to, setTo] = useState(isDate(q("to")) ? q("to")! : today);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const cap = (d: string) => (d > horizon ? horizon : d);
  const range = (): [string, string] => {
    switch (scope) {
      case "today": return [today, today];
      case "month": return [monthStart(month), cap(monthEnd(month))];
      case "year": return [`${year}-01-01`, cap(`${year}-12-31`)];
      case "all": return [`${year}-01-01`, today];
      default: return [from, cap(to)];
    }
  };
  const [rf, rt] = range();
  const n = rf <= rt ? daysBetween(rf, rt).length : 0;
  const problem = !n ? "Start date is after end date." : rf < MIN ? "Data starts in 1950." : n > MAX_DAYS ? "Maximum 3 years per export." : null;
  const years = Array.from({ length: Number(today.slice(0, 4)) - 1950 + 1 }, (_, i) => String(Number(today.slice(0, 4)) - i));

  async function run() {
    setMsg(null);
    setBusy(`Fetching ${n} day${n > 1 ? "s" : ""} of weather data…`);
    try {
      const points = enabledPoints(s);
      const res = await loadRange(points, rf, rt, { tz: s.timezone, today, maxAgeMs: s.refreshMinutes * 60_000, cache });
      // Never turn a failed download into "DATA UNAVAILABLE" rows.
      if (res.failedDates.length) {
        const f = res.failedDates;
        setMsg({ ok: false, text: `Could not download ${f.length} day${f.length > 1 ? "s" : ""} (${f[0]}${f.length > 1 ? ` … ${f[f.length - 1]}` : ""}). Nothing was exported — try again when online.` });
        return;
      }
      setBusy("Building the workbook…");
      const title =
        scope === "month" ? new Date(rf + "T00:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })
        : scope === "year" ? year
        : rf === rt ? longDate(rf)
        : `${longDate(rf)} – ${longDate(rt)}${scope === "bad" ? " (BAD days)" : ""}`;
      const wb = await buildWorkbook({
        title, from: rf, to: rt, dates: daysBetween(rf, rt), readings: res.readings, points,
        rules: s, hours: windowHours(s), lastDataDay: horizon, badOnly: scope === "bad", generatedAt: new Date(),
      });
      const buf = await wb.xlsx.writeBuffer();
      const name = reportFileName(scope, rf, rt);
      const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      const a = Object.assign(document.createElement("a"), { href: url, download: name });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setMsg({ ok: true, text: `Saved ${name}${res.stale ? " — some months came from saved data because a refresh failed" : ""}.` });
    } catch (e) {
      setMsg({ ok: false, text: `Export failed: ${(e as Error).message}` });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="page">
      <Tabs items={REPORT_TABS} current="export" />
      <h1 className="page-title">Excel export</h1>

      <fieldset className="card scopes">
        <legend className="card-title">What to export</legend>
        {SCOPES.map((x) => (
          <label key={x.id} className="scope">
            <input type="radio" name="scope" value={x.id} checked={scope === x.id} onChange={() => setScope(x.id)} />
            <span><strong>{x.label}</strong><span className="scope-hint">{x.hint}</span></span>
          </label>
        ))}
      </fieldset>

      <section className="card range" aria-label="Period">
        <div className="range-inputs">
          {scope === "month" && (
            <label className="date-field">Month <input type="month" value={month} min="1950-01" max={today.slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)} /></label>
          )}
          {(scope === "year" || scope === "all") && (
            <label className="date-field">{scope === "all" ? "From January 1 of" : "Year"}{" "}
              <select value={year} onChange={(e) => setYear(e.target.value)}>
                {(scope === "all" ? years.slice(0, 3) : years).map((y) => <option key={y}>{y}</option>)}
              </select>
            </label>
          )}
          {(scope === "range" || scope === "bad") && (
            <>
              <label className="date-field">From <input type="date" value={from} min={MIN} max={horizon} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
              <label className="date-field">To <input type="date" value={to} min={from} max={horizon} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
            </>
          )}
        </div>
        <p className="range-now">
          {n ? <>Period: {longDate(rf)}{rf !== rt && ` – ${longDate(rt)}`} ({n} days). File: <code>{reportFileName(scope, rf, rt)}</code></> : null}
          {problem && <strong className="t-bad"> {problem}</strong>}
        </p>
        <p className="range-now">Sheets: Monthly Summary · Daily Weather Records{scope === "bad" ? " (BAD days only)" : ""} · Bad Weather Summary · Hourly Details · Location Summary.</p>
        <div>
          <button className="btn-primary" disabled={!!busy || !!problem} onClick={run}>{busy ? "Working…" : "Download Excel (.xlsx)"}</button>
        </div>
        <p className="range-now" role="status" aria-live="polite">
          {busy}
          {msg && <strong className={msg.ok ? "t-good" : "t-bad"}>{msg.text}</strong>}
        </p>
      </section>
    </div>
  );
}
