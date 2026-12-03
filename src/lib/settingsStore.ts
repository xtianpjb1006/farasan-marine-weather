import { DEFAULT_RULES } from "./classify";
import { DEFAULT_POINTS, type MonitoringPoint } from "../config/points";

export interface Settings {
  windThresholdKn: number;
  waveThresholdM: number;
  windowStartHour: number;
  windowEndHour: number;
  timezone: string;
  refreshMinutes: number;
  points: MonitoringPoint[];
  theme: Theme;
}

export type Theme = "system" | "light" | "dark";
export const THEMES: Theme[] = ["system", "light", "dark"];

export const DEFAULT_SETTINGS: Settings = { ...DEFAULT_RULES, timezone: "Asia/Riyadh", refreshMinutes: 30, points: DEFAULT_POINTS, theme: "system" };

// Southern Red Sea box: catches swapped lat/lon and typos, still allows new sailing areas.
export const POINT_BOX = { latMin: 12, latMax: 22, lonMin: 36, lonMax: 46 };

const num = (v: unknown, min: number, max: number, int = false): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max && (!int || Number.isInteger(v)) ? v : null;

export function validTimezone(tz: unknown): tz is string {
  if (typeof tz !== "string" || !tz) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Problem with one point, or null if it's fine. */
export function pointProblem(p: Partial<MonitoringPoint>): string | null {
  if (!p.name || !String(p.name).trim()) return "Name is required.";
  if (num(p.lat, -90, 90) == null || num(p.lon, -180, 180) == null) return "Latitude and longitude must be numbers.";
  const b = POINT_BOX;
  if (p.lat! < b.latMin || p.lat! > b.latMax || p.lon! < b.lonMin || p.lon! > b.lonMax)
    return `Outside the southern Red Sea (${b.latMin}–${b.latMax}°N, ${b.lonMin}–${b.lonMax}°E). Check for swapped or mistyped coordinates.`;
  return null;
}

/** Trust boundary: anything read from storage passes through here. Bad fields fall back to defaults. */
export function sanitizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_SETTINGS;
  let start = num(r.windowStartHour, 0, 23, true) ?? d.windowStartHour;
  let end = num(r.windowEndHour, 0, 23, true) ?? d.windowEndHour;
  if (start > end) [start, end] = [d.windowStartHour, d.windowEndHour];
  const pts = Array.isArray(r.points)
    ? r.points
        .filter((p): p is MonitoringPoint => !!p && typeof p === "object" && typeof (p as MonitoringPoint).id === "string" && pointProblem(p as MonitoringPoint) == null)
        .map((p) => ({ id: p.id, name: String(p.name).trim(), lat: p.lat, lon: p.lon, enabled: p.enabled !== false }))
    : [];
  const ids = new Set<string>();
  const unique = pts.filter((p) => !ids.has(p.id) && ids.add(p.id));
  return {
    windThresholdKn: num(r.windThresholdKn, 1, 100) ?? d.windThresholdKn,
    waveThresholdM: num(r.waveThresholdM, 0.1, 10) ?? d.waveThresholdM,
    windowStartHour: start,
    windowEndHour: end,
    timezone: validTimezone(r.timezone) ? r.timezone : d.timezone,
    refreshMinutes: num(r.refreshMinutes, 5, 360, true) ?? d.refreshMinutes,
    points: unique.some((p) => p.enabled) ? unique : d.points, // never zero enabled points
    theme: THEMES.includes(r.theme as Theme) ? (r.theme as Theme) : d.theme,
  };
}

const KEY = "farasan-settings-v2";
const OLD_KEY = "farasan-settings-v1";

/** v1 saved the old 20 kn default along with everything else; owner moved the default to 19 kn (2026-12-03). */
export function migrateV1(raw: unknown): Settings {
  const r = raw && typeof raw === "object" ? { ...(raw as Record<string, unknown>) } : {};
  if (r.windThresholdKn === 20) delete r.windThresholdKn;
  return sanitizeSettings(r);
}

export function loadSettings(): Settings {
  try {
    const s = localStorage.getItem(KEY);
    if (s) return sanitizeSettings(JSON.parse(s));
    const old = localStorage.getItem(OLD_KEY);
    return old ? migrateV1(JSON.parse(old)) : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(s: Settings): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
    return true;
  } catch {
    return false; // private mode / storage full: still applies for this session
  }
}
