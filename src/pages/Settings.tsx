import { useState } from "react";
import { DEFAULT_SETTINGS, useSettings, useUpdateSettings } from "../state/settings";
import { POINT_BOX, pointProblem, validTimezone, type Theme } from "../lib/settingsStore";
import type { MonitoringPoint } from "../config/points";
import { Tabs } from "../components/Tabs";
import { href } from "../router";

const TABS = [
  { id: "general", label: "General", href: href("/settings") },
  { id: "points", label: "Monitoring points", href: href("/settings/points") },
];
const pad = (h: number) => `${String(h).padStart(2, "0")}:00`;

export function SettingsPage({ path }: { path: string }) {
  const tab = path === "/settings/points" ? "points" : "general";
  return (
    <div className="page">
      <Tabs items={TABS} current={tab} />
      {tab === "general" ? <General /> : <Points />}
      <p className="note">Settings are saved on this device only. Another phone or PC keeps its own settings.</p>
    </div>
  );
}

function General() {
  const s = useSettings();
  const save = useUpdateSettings();
  const [d, setD] = useState({
    wind: String(s.windThresholdKn), wave: String(s.waveThresholdM), start: s.windowStartHour, end: s.windowEndHour,
    tz: s.timezone, refresh: String(s.refreshMinutes),
  });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const wind = Number(d.wind), wave = Number(d.wave), refresh = Number(d.refresh);
  const errs = {
    wind: !(wind >= 1 && wind <= 100) ? "1–100 kn" : null,
    wave: !(wave >= 0.1 && wave <= 10) ? "0.1–10 m" : null,
    window: d.start > d.end ? "Start must be before end" : null,
    tz: !validTimezone(d.tz) ? "Unknown timezone" : null,
    refresh: !(Number.isInteger(refresh) && refresh >= 5 && refresh <= 360) ? "5–360 whole minutes" : null,
  };
  const bad = Object.values(errs).some(Boolean);
  const zones = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : ["Asia/Riyadh", "UTC"];

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (bad) return;
    const ok = save({ ...s, windThresholdKn: wind, waveThresholdM: wave, windowStartHour: d.start, windowEndHour: d.end, timezone: d.tz, refreshMinutes: refresh });
    setMsg(ok ? { ok: true, text: "Saved. Every screen and export now uses these settings." } : { ok: false, text: "Applied for now, but this browser would not save it (private mode?)." });
  }
  function reset() {
    save({ ...DEFAULT_SETTINGS, points: s.points, theme: s.theme });
    setD({ wind: "19", wave: "0.6", start: 6, end: 12, tz: "Asia/Riyadh", refresh: "30" });
    setMsg({ ok: true, text: "Defaults restored (19 kn, 0.6 m, 06:00–12:00, Asia/Riyadh, 30 min). Points unchanged." });
  }

  return (
    <form className="card form" onSubmit={submit} noValidate>
      <h1 className="page-title">General</h1>
      <Field label="Theme" help="Applies straight away. Auto follows this device's light/dark setting.">
        <select value={s.theme} onChange={(e) => save({ ...s, theme: e.target.value as Theme })}>
          <option value="system">Auto (device)</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </Field>
      <Field label="Wind threshold (kn)" help="An hour is BAD when sustained wind reaches this at any point; the day is BAD when more than half of the window hours are BAD. Gusts are not counted." err={errs.wind}>
        <input type="number" inputMode="decimal" step="0.5" min={1} max={100} value={d.wind} onChange={(e) => setD({ ...d, wind: e.target.value })} />
      </Field>
      <Field label="Wave warning (m)" help="Separate amber warning; never changes GOOD/BAD." err={errs.wave}>
        <input type="number" inputMode="decimal" step="0.1" min={0.1} max={10} value={d.wave} onChange={(e) => setD({ ...d, wave: e.target.value })} />
      </Field>
      <Field label="Monitoring window" help="Both ends included." err={errs.window}>
        <span className="inline-fields">
          <select aria-label="Start hour" value={d.start} onChange={(e) => setD({ ...d, start: Number(e.target.value) })}>
            {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{pad(h)}</option>)}
          </select>
          <span>to</span>
          <select aria-label="End hour" value={d.end} onChange={(e) => setD({ ...d, end: Number(e.target.value) })}>
            {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{pad(h)}</option>)}
          </select>
        </span>
      </Field>
      <Field label="Timezone" help="The window hours are read in this timezone." err={errs.tz}>
        <select value={d.tz} onChange={(e) => setD({ ...d, tz: e.target.value })}>
          {(zones.includes(d.tz) ? zones : [d.tz, ...zones]).map((z) => <option key={z}>{z}</option>)}
        </select>
      </Field>
      <Field label="Refresh every (minutes)" help="While the app is open. It also refreshes when you come back to it." err={errs.refresh}>
        <input type="number" inputMode="numeric" step="5" min={5} max={360} value={d.refresh} onChange={(e) => setD({ ...d, refresh: e.target.value })} />
      </Field>
      <Field label="Weather data" help="No API key needed. Calls go straight from this browser.">
        <span className="readonly">Open-Meteo: Forecast, Marine, Historical Weather (ECMWF IFS / ERA5) — free non-commercial tier. <a href="https://open-meteo.com/" target="_blank" rel="noopener">Weather data by Open-Meteo.com</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>).</span>
      </Field>
      <div className="form-actions">
        <button className="btn-primary" type="submit" disabled={bad}>Save</button>
        <button className="btn-link" type="button" onClick={reset}>Restore defaults</button>
      </div>
      <p role="status" aria-live="polite" className="range-now">{msg && <strong className={msg.ok ? "t-good" : "t-bad"}>{msg.text}</strong>}</p>
    </form>
  );
}

function Points() {
  const s = useSettings();
  const save = useUpdateSettings();
  const [edit, setEdit] = useState<MonitoringPoint | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const enabled = s.points.filter((p) => p.enabled).length;

  const put = (points: MonitoringPoint[], text: string) => {
    if (!points.some((p) => p.enabled)) return setMsg("At least one point must stay enabled.");
    save({ ...s, points });
    setMsg(text);
  };
  const toggle = (p: MonitoringPoint) => {
    if (p.enabled && enabled === 1) return setMsg("At least one point must stay enabled.");
    put(s.points.map((x) => (x.id === p.id ? { ...x, enabled: !x.enabled } : x)), `${p.name} ${p.enabled ? "disabled" : "enabled"}.`);
  };
  const remove = (p: MonitoringPoint) => {
    if (p.enabled && enabled === 1) return setMsg("At least one point must stay enabled.");
    if (!confirm(`Remove "${p.name}"? Its data stops being used in every view and export.`)) return;
    put(s.points.filter((x) => x.id !== p.id), `${p.name} removed.`);
  };

  return (
    <section className="card" aria-labelledby="pts-h">
      <div className="card-head">
        <h1 id="pts-h" className="page-title">Monitoring points</h1>
        <button className="btn-primary" onClick={() => setEdit({ id: "", name: "", lat: NaN, lon: NaN, enabled: true })}>Add point</button>
      </div>
      <p className="card-sub">
        {enabled} of {s.points.length} enabled. The weather models sample on a ~9 km grid (waves ~8 km), so points closer than about 0.1° can return the same values.
      </p>
      {edit && <PointForm p={edit} onCancel={() => setEdit(null)} onSave={(p) => {
        const isNew = !p.id;
        const pt = isNew ? { ...p, id: `u${Date.now().toString(36)}` } : p;
        put(isNew ? [...s.points, pt] : s.points.map((x) => (x.id === pt.id ? pt : x)), `${pt.name} ${isNew ? "added" : "saved"}.`);
        setEdit(null);
      }} />}
      <p role="status" aria-live="polite" className="range-now">{msg}</p>
      <div className="scroll-x" tabIndex={0}>
        <table className="table">
          <thead>
            <tr><th scope="col">Point</th><th scope="col" className="num">Lat °N</th><th scope="col" className="num">Lon °E</th><th scope="col">Enabled</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
          </thead>
          <tbody>
            {s.points.map((p) => (
              <tr key={p.id} className={p.enabled ? "" : "row-off"}>
                <th scope="row">{p.name}</th>
                <td className="num">{p.lat.toFixed(3)}</td>
                <td className="num">{p.lon.toFixed(3)}</td>
                <td><label className="switch"><input type="checkbox" checked={p.enabled} onChange={() => toggle(p)} /><span>{p.enabled ? "On" : "Off"}</span></label></td>
                <td className="actions">
                  <button className="btn-link" onClick={() => setEdit(p)}>Edit</button>
                  <button className="btn-link btn-danger" onClick={() => remove(p)}>Remove</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="form-actions">
        <button className="btn-link" onClick={() => confirm("Restore the 15 default points? Your added points are removed.") && put(DEFAULT_SETTINGS.points, "Default 15 points restored.")}>Restore default points</button>
      </div>
    </section>
  );
}

function PointForm({ p, onSave, onCancel }: { p: MonitoringPoint; onSave: (p: MonitoringPoint) => void; onCancel: () => void }) {
  const [name, setName] = useState(p.name);
  const [lat, setLat] = useState(Number.isNaN(p.lat) ? "" : String(p.lat));
  const [lon, setLon] = useState(Number.isNaN(p.lon) ? "" : String(p.lon));
  const [tried, setTried] = useState(false);
  const cand = { ...p, name: name.trim(), lat: lat === "" ? NaN : Number(lat), lon: lon === "" ? NaN : Number(lon) };
  const problem = pointProblem(cand);
  return (
    <form className="point-form" onSubmit={(e) => { e.preventDefault(); setTried(true); if (!problem) onSave(cand); }} noValidate>
      <h2 className="card-title">{p.id ? `Edit ${p.name}` : "Add a point"}</h2>
      <Field label="Name"><input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
      <Field label="Latitude (°N, decimal)"><input inputMode="decimal" value={lat} placeholder="16.75" onChange={(e) => setLat(e.target.value)} /></Field>
      <Field label="Longitude (°E, decimal)"><input inputMode="decimal" value={lon} placeholder="42.00" onChange={(e) => setLon(e.target.value)} /></Field>
      <p className="range-now">Allowed area: {POINT_BOX.latMin}–{POINT_BOX.latMax}°N, {POINT_BOX.lonMin}–{POINT_BOX.lonMax}°E. Use coordinates from a chart or GPS, not a guess.</p>
      {tried && problem && <p className="t-bad" role="alert"><strong>{problem}</strong></p>}
      <div className="form-actions">
        <button className="btn-primary" type="submit">Save point</button>
        <button className="btn-link" type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function Field({ label, help, err, children }: { label: string; help?: string; err?: string | null; children: React.ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {help && <span className="field-help">{help}</span>}
      {err && <span className="field-err t-bad" role="alert">{err}</span>}
    </label>
  );
}
