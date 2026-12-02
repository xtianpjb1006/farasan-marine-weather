import type { DataType, Status } from "../lib/classify";
import { DATA_TYPE_LABEL, STATUS_WORD, m } from "../lib/format";
import { longDate } from "../lib/dates";

export function StatusChip({ status, size = "md" }: { status: Status; size?: "sm" | "md" | "lg" }) {
  return <span className={`chip chip-${status.toLowerCase()} chip-${size}`}>{STATUS_WORD[status]}</span>;
}

export function DataTypeTags({ types, stale }: { types: DataType[]; stale?: boolean }) {
  return (
    <span className="tags">
      {types.map((t) => (
        <span key={t} className={`tag tag-${t}`}>{DATA_TYPE_LABEL[t]}</span>
      ))}
      {stale && <span className="tag tag-stale">Outdated</span>}
    </span>
  );
}

/** Shown instead of a verdict when the download failed: never guess, never call it DATA UNAVAILABLE. */
export function NotLoaded({ date, w }: { date: string; w: { refresh: () => void; loading: boolean } }) {
  return (
    <section className="card not-loaded" role="alert">
      <h1 className="card-title">Couldn't download the weather for {longDate(date)}</h1>
      <p>Open-Meteo could not be reached and there is no saved copy of this day, so no verdict is shown rather than a guess. It retries automatically every minute.</p>
      <button className="btn-primary" onClick={w.refresh} disabled={w.loading}>{w.loading ? "Retrying…" : "Retry now"}</button>
    </section>
  );
}

export function WaveBadge({ maxWave, threshold }: { maxWave: number | null; threshold: number }) {
  if (maxWave == null || maxWave < threshold) return null;
  return (
    <div className="wave-badge" role="note">
      <strong>Wave warning</strong> — max {m(maxWave)} ≥ {m(threshold)}. Separate from the wind verdict; it does not change GOOD/BAD.
    </div>
  );
}
