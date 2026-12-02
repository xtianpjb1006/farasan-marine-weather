import type { WeatherState } from "../state/useWeather";
import { clock } from "../lib/format";
import { useSettings } from "../state/settings";

/** API / freshness indicator. Never presents old or missing data as current. */
export function StatusBar({ w, pointsWithData, pointsTotal }: { w: WeatherState; pointsWithData: number; pointsTotal: number }) {
  const s = useSettings();
  const r = w.result;
  const failed = r?.failedDates.length ?? 0;
  const outdated = !!r && (r.stale || (r.fetchedAt != null && Date.now() - r.fetchedAt > 2 * s.refreshMinutes * 60_000));
  const state = !r ? (w.loading ? "loading" : "down") : !r.readings.length && r.errors.length ? "down" : outdated || r.errors.length ? "warn" : "ok";
  const prog = w.progress ? ` ${Math.round((100 * w.progress.done) / w.progress.total)}%` : "";
  const text =
    state === "loading"
      ? `Loading weather data…${prog}`
      : state === "down"
        ? "Can't reach Open-Meteo — no saved data for this period"
        : failed
          ? `Couldn't download ${failed} day${failed > 1 ? "s" : ""} — shown as NOT LOADED`
          : outdated
            ? `Outdated — last updated ${clock(r!.fetchedAt!, s.timezone)}`
            : `Updated ${r!.fetchedAt ? clock(r!.fetchedAt, s.timezone) : "—"}`;

  return (
    <div className={`statusbar statusbar-${state}`} role="status" aria-live="polite">
      <span className="dot" aria-hidden />
      <span className="statusbar-text">{text}</span>
      {w.progress && <progress className="statusbar-progress" max={w.progress.total} value={w.progress.done} aria-label="Download progress" />}
      {r && <span className="statusbar-points">{pointsWithData}/{pointsTotal} points</span>}
      {/* CC BY 4.0 attribution required by Open-Meteo */}
      <a className="statusbar-credit" href="https://open-meteo.com/" target="_blank" rel="noopener">Data: Open-Meteo</a>
      {w.loading && r && !w.progress && state === "ok" && <span className="statusbar-text">Refreshing…</span>}
      {state !== "ok" && state !== "loading" && (
        <button className="btn-link" onClick={w.refresh} disabled={w.loading}>
          {w.loading ? "Retrying…" : "Retry"}
        </button>
      )}
    </div>
  );
}
