import { hourRanges, type Result } from "./classify";
import { hhmm } from "./format";
import { longDate } from "./dates";

interface Ctx {
  date: string;
  isFuture: boolean; // date >= today → forecast wording
  windThresholdKn: number;
  waveThresholdM: number;
  windowLabel: string; // "06:00–12:00"
  pointCount: number;
  name: (id: string) => string;
}

const k = (v: number) => `${v.toFixed(1)} knots`;

/** Readable summary built only from classifier output (spec §3C / additional §5). */
export function daySummary(r: Result, c: Ctx): string[] {
  const reach = c.isFuture ? "is forecast to reach" : "reached";
  const out: string[] = [];
  const title = { BAD: "BAD WEATHER DETECTED", GOOD: "GOOD WEATHER", PARTIAL: "PARTIAL DATA", UNAVAILABLE: "DATA UNAVAILABLE" }[r.status];
  out.push(`${title} — Farasan Islands, ${longDate(c.date)}.`);

  if (r.status === "UNAVAILABLE") {
    out.push(`No wind data is available for the ${c.windowLabel} monitoring window at any of the ${c.pointCount} monitored points. The day is not classified.`);
    return out;
  }

  const ms = r.maxSustained!;
  let s = `During the monitoring window ${c.windowLabel}, the maximum wind speed ${reach} ${k(ms.value)} at ${hhmm(ms.time)} (${c.name(ms.pointId)})`;
  if (r.maxGust) s += `, with gusts up to ${k(r.maxGust.value)} at ${hhmm(r.maxGust.time)} (${c.name(r.maxGust.pointId)})`;
  out.push(s + ".");

  if (r.status === "BAD") {
    const by = r.trigger === "gust" ? "by gusts" : r.trigger === "sustained" ? "by sustained wind" : "by sustained wind and gusts";
    out.push(
      `The ${c.windThresholdKn}-knot threshold was ${c.isFuture ? "forecast to be " : ""}reached ${by} at ${r.affectedPointIds.length} of ${c.pointCount} monitored points, during ${hourRanges(r.affectedHours)}.`,
    );
  } else if (r.status === "GOOD") {
    out.push(`Sustained wind and gusts ${c.isFuture ? "are forecast to stay" : "stayed"} below the ${c.windThresholdKn}-knot threshold at all ${c.pointCount} monitored points.`);
  } else {
    out.push(
      `No point with data reached the ${c.windThresholdKn}-knot threshold, but ${r.missingSlots} point-hours have no wind data, so GOOD WEATHER cannot be confirmed.`,
    );
  }

  if (r.maxWave) {
    let w = `Maximum wave height ${c.isFuture ? "is forecast at" : "was"} ${r.maxWave.value.toFixed(2)} m at ${hhmm(r.maxWave.time)} (${c.name(r.maxWave.pointId)}).`;
    if (r.waveWarning) w += ` This is at or above the ${c.waveThresholdM.toFixed(2)} m wave warning level — a separate warning that does not change the wind classification.`;
    out.push(w);
  } else {
    out.push("No wave data is available for this window; the classification is based on wind alone.");
  }

  if (r.status === "BAD") out.push("Sailing is not recommended based on the configured wind threshold.");
  return out;
}
