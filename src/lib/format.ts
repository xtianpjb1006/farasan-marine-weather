import type { DataType, Status } from "./classify";

export const kn = (v: number | null | undefined) => (v == null ? "—" : `${v.toFixed(1)} kn`);
export const m = (v: number | null | undefined) => (v == null ? "—" : `${v.toFixed(2)} m`);
export const hhmm = (time: string) => time.slice(11, 16);

const DIRS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
export const compass = (deg: number | null | undefined) => (deg == null ? "—" : DIRS[Math.round(deg / 22.5) % 16]);

export const STATUS_WORD: Record<Status, string> = {
  GOOD: "GOOD",
  BAD: "BAD",
  PARTIAL: "PARTIAL DATA",
  UNAVAILABLE: "DATA UNAVAILABLE",
};

export const STATUS_HEADLINE: Record<Status, string> = {
  GOOD: "Conditions below the wind threshold",
  BAD: "Sailing not recommended",
  PARTIAL: "Some points have no data — no point reached the threshold",
  UNAVAILABLE: "No wind data for this window",
};

export const DATA_TYPE_LABEL: Record<DataType, string> = {
  forecast: "Forecast",
  "past-forecast": "Past forecast",
  reanalysis: "Reanalysis",
};

export const DATA_SOURCE: Record<DataType, string> = {
  forecast: "Open-Meteo forecast (best-match weather models) and Open-Meteo Marine forecast",
  "past-forecast": "Archived model runs: ECMWF IFS 9 km (wind, from 2017) and Météo-France 8 km (waves, from Oct 2021)",
  reanalysis: "Reanalysis: ERA5 0.25° (wind, before 2017) and ERA5-Ocean 0.5° (waves, before Oct 2021)",
};

export const clock =(ms: number, tz: string) =>
  new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: tz });
