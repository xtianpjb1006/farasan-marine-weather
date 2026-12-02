// Open-Meteo data layer. Source per date was measured in docs/DATA_PROBE.md:
//   wind:  >= today forecast | 2017-01-01.. past-forecast (ECMWF IFS 9 km) | before: ERA5 reanalysis
//   waves: >= today forecast | 2021-10-01.. past-forecast (Météo-France 8 km) | before: ERA5-Ocean reanalysis
import type { DataType, Reading } from "./classify";
import type { MonitoringPoint } from "../config/points";
import { addDays, daysBetween } from "./dates";

export type Kind = "wind" | "wave";
interface Source {
  id: string;
  type: DataType;
  url: string;
}

const WIND_IFS_FROM = "2017-01-01";
const WAVE_MF_FROM = "2021-10-01";

export function sourceFor(kind: Kind, date: string, today: string): Source {
  if (kind === "wind") {
    if (date >= today) return { id: "wind-fc", type: "forecast", url: "https://api.open-meteo.com/v1/forecast?" };
    if (date >= WIND_IFS_FROM) return { id: "wind-ifs", type: "past-forecast", url: "https://archive-api.open-meteo.com/v1/archive?models=ecmwf_ifs&" };
    return { id: "wind-era5", type: "reanalysis", url: "https://archive-api.open-meteo.com/v1/archive?models=era5&" };
  }
  if (date >= today) return { id: "wave-fc", type: "forecast", url: "https://marine-api.open-meteo.com/v1/marine?" };
  if (date >= WAVE_MF_FROM) return { id: "wave-mf", type: "past-forecast", url: "https://marine-api.open-meteo.com/v1/marine?" };
  return { id: "wave-era5", type: "reanalysis", url: "https://marine-api.open-meteo.com/v1/marine?models=era5_ocean&" };
}

export interface Chunk {
  kind: Kind;
  source: Source;
  from: string;
  to: string;
}

/** Split a date range into requests: one per (source, calendar month). */
export function planChunks(kind: Kind, from: string, to: string, today: string): Chunk[] {
  const out: Chunk[] = [];
  for (const d of daysBetween(from, to)) {
    const s = sourceFor(kind, d, today);
    const last = out[out.length - 1];
    if (last && last.source.id === s.id && last.to.slice(0, 7) === d.slice(0, 7)) last.to = d;
    else out.push({ kind, source: s, from: d, to: d });
  }
  return out;
}

const HOURLY: Record<Kind, string> = {
  wind: "wind_speed_10m,wind_gusts_10m,wind_direction_10m&wind_speed_unit=kn",
  wave: "wave_height,wave_direction",
};

export function chunkUrl(c: Chunk, points: MonitoringPoint[], tz: string): string {
  const lat = points.map((p) => p.lat).join(",");
  const lon = points.map((p) => p.lon).join(",");
  return `${c.source.url}latitude=${lat}&longitude=${lon}&hourly=${HOURLY[c.kind]}&timezone=${encodeURIComponent(tz)}&start_date=${c.from}&end_date=${c.to}`;
}

// Spec asks for knots; we request knots, but convert defensively if a source ignores the unit.
const TO_KN: Record<string, number> = { kn: 1, "m/s": 1.94384, "km/h": 1 / 1.852, mph: 0.868976 };

type Partial1 = Pick<Reading, "pointId" | "time"> & Partial<Reading>;

/** Open-Meteo returns an object for one location and an array for several. */
export function normalise(c: Chunk, json: unknown, points: MonitoringPoint[]): Partial1[] {
  const list = (Array.isArray(json) ? json : [json]) as Array<{ hourly?: Record<string, (number | null)[] | string[]>; hourly_units?: Record<string, string> }>;
  if (list.length !== points.length) throw new Error(`Expected ${points.length} locations, got ${list.length}`);
  const out: Partial1[] = [];
  list.forEach((loc, i) => {
    const h = loc.hourly;
    if (!h) return;
    const time = h.time as string[];
    const num = (k: string) => (h[k] ?? []) as (number | null)[];
    if (c.kind === "wind") {
      const unit = loc.hourly_units?.wind_speed_10m ?? "kn";
      const f = TO_KN[unit];
      if (f == null) throw new Error(`Unknown wind unit "${unit}"`);
      const conv = (v: number | null | undefined) => (v == null ? null : Math.round(v * f * 10) / 10);
      const ws = num("wind_speed_10m"), wg = num("wind_gusts_10m"), wd = num("wind_direction_10m");
      time.forEach((t, j) =>
        out.push({ pointId: points[i].id, time: t, sustainedKn: conv(ws[j]), gustKn: conv(wg[j]), windDir: wd[j] ?? null, windType: c.source.type }),
      );
    } else {
      const wh = num("wave_height"), wdir = num("wave_direction");
      time.forEach((t, j) =>
        out.push({ pointId: points[i].id, time: t, waveM: wh[j] ?? null, waveDir: wdir[j] ?? null, waveType: wh[j] == null ? null : c.source.type }),
      );
    }
  });
  return out;
}

/** Merge wind and wave rows into full Readings (wind defines the row; missing wind stays null). */
export function merge(rows: Partial1[]): Reading[] {
  const m = new Map<string, Reading>();
  for (const r of rows) {
    const k = r.pointId + "|" + r.time;
    const cur = m.get(k) ?? {
      pointId: r.pointId, time: r.time, sustainedKn: null, gustKn: null, windDir: null,
      waveM: null, waveDir: null, windType: "forecast", waveType: null,
    };
    m.set(k, { ...cur, ...Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined)) } as Reading);
  }
  return [...m.values()];
}

export interface Cache {
  get(key: string): Promise<{ at: number; data: unknown } | undefined>;
  set(key: string, value: { at: number; data: unknown }): Promise<void>;
}

export async function fetchJson(url: string, tries = 3, fetchFn: typeof fetch = fetch): Promise<unknown> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetchFn(url);
      if (res.ok) return await res.json();
      const body = await res.text();
      last = new Error(`HTTP ${res.status}: ${body.slice(0, 200)}`);
      if (res.status < 500 && res.status !== 429) break; // 4xx is our bug; retrying won't help
    } catch (e) {
      last = e;
    }
    if (i < tries - 1) await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
  }
  throw last;
}

export interface LoadResult {
  readings: Reading[];
  fetchedAt: number | null; // oldest data among chunks used
  stale: boolean; // some chunk came from cache after a failed refresh
  errors: string[];
  failedDates: string[]; // wind download failed with nothing cached: "not loaded", never "DATA UNAVAILABLE"
}

export interface LoadOptions {
  tz: string;
  today: string;
  maxAgeMs: number; // refresh interval for chunks that can still change
  cache: Cache;
  now?: number;
  fetchFn?: typeof fetch;
  onProgress?: (done: number, total: number) => void;
  cacheOnly?: boolean; // return whatever is saved, never download (instant first paint)
}

/** Load readings for all points over [from, to] (inclusive local dates). */
export async function loadRange(points: MonitoringPoint[], from: string, to: string, o: LoadOptions): Promise<LoadResult> {
  const now = o.now ?? Date.now();
  const settled = addDays(o.today, -2); // archive data this old no longer changes
  const pointsKey = points.map((p) => `${p.lat},${p.lon}`).join(";");
  const chunks = (["wind", "wave"] as Kind[]).flatMap((k) => planChunks(k, from, to, o.today));
  const res: LoadResult = { readings: [], fetchedAt: null, stale: false, errors: [], failedDates: [] };
  const rows: Partial1[] = [];
  let done = 0;

  // Open-Meteo answers 429 "Too many concurrent requests" at ~24 parallel calls; 3 workers is safe.
  const queue = [...chunks];
  await Promise.all(
    Array.from({ length: Math.min(3, queue.length) }, async () => {
      for (let c = queue.shift(); c; c = queue.shift()) {
        await loadChunk(c);
        o.onProgress?.(++done, chunks.length);
      }
    }),
  );
  res.readings = merge(rows);
  res.failedDates.sort();
  return res;

  async function loadChunk(c: Chunk) {
    {
      const key = `${c.source.id}|${c.from}|${c.to}|${o.tz}|${pointsKey}`;
      const hit = await o.cache.get(key);
      const fresh = hit && (c.to <= settled || now - hit.at < o.maxAgeMs);
      let used = hit;
      if (!fresh && !o.cacheOnly) {
        try {
          const data = await fetchJson(chunkUrl(c, points, o.tz), 3, o.fetchFn);
          normalise(c, data, points); // validate before caching
          used = { at: now, data };
          await o.cache.set(key, used);
        } catch (e) {
          res.errors.push(`${c.source.id} ${c.from}..${c.to}: ${(e as Error).message}`);
          if (hit) res.stale = true;
          else if (c.kind === "wind") res.failedDates.push(...daysBetween(c.from, c.to));
        }
      }
      if (used) {
        rows.push(...normalise(c, used.data, points));
        res.fetchedAt = res.fetchedAt == null ? used.at : Math.min(res.fetchedAt, used.at);
      }
    }
  }
}
