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
  out.push(`During the monitoring window ${c.windowLabel}, the maximum sustained wind speed ${reach} ${k(ms.value)} at ${hhmm(ms.time)} (${c.name(ms.pointId)}).`);

  const n = r.affectedHours.length;
  const hrs = `${n} of ${r.hoursInWindow} hours (${hourRanges(r.affectedHours)})`;
  const at = `at ${r.affectedPointIds.length} of ${c.pointCount} monitored points`;
  if (r.status === "BAD") {
    out.push(`Sustained wind ${c.isFuture ? "is forecast to reach" : "reached"} the ${c.windThresholdKn}-knot threshold in ${hrs}, ${at} — more than half of the window.`);
  } else if (n) {
    out.push(
      `Sustained wind ${c.isFuture ? "is forecast to reach" : "reached"} the ${c.windThresholdKn}-knot threshold in ${hrs}, ${at} — not more than half of the window` +
        (r.status === "GOOD" ? ", so the day stays GOOD." : "."),
    );
  } else if (r.status === "GOOD") {
    out.push(`Sustained wind ${c.isFuture ? "is forecast to stay" : "stayed"} below the ${c.windThresholdKn}-knot threshold at all ${c.pointCount} monitored points.`);
  }
  if (r.status === "PARTIAL") out.push(`${r.missingSlots} point-hours have no wind data, so GOOD WEATHER cannot be confirmed.`);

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
