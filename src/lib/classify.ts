// The ONLY place the sailing rule lives. Dashboard, map, calendar, history, charts
// and Excel all call classify(); nothing else decides GOOD/BAD.

export type DataType = "forecast" | "past-forecast" | "reanalysis";
export type Status = "GOOD" | "BAD" | "PARTIAL" | "UNAVAILABLE";

/** One point at one hour. `time` is local wall-clock "YYYY-MM-DDTHH:mm" (API asked for the settings timezone). */
export interface Reading {
  pointId: string;
  time: string;
  sustainedKn: number | null;
  gustKn: number | null;
  windDir: number | null;
  waveM: number | null;
  waveDir: number | null;
  windType: DataType;
  waveType: DataType | null;
}

export interface Rules {
  windThresholdKn: number; // an hour is BAD when sustained wind >= this at any point (gusts not counted)
  waveThresholdM: number; // wave warning when >= this; never changes status
  windowStartHour: number; // inclusive
  windowEndHour: number; // inclusive
}

export const DEFAULT_RULES: Rules = { windThresholdKn: 20, waveThresholdM: 0.6, windowStartHour: 6, windowEndHour: 12 };

export interface Peak {
  value: number;
  time: string;
  pointId: string;
}

export interface Result {
  status: Status;
  maxSustained: Peak | null;
  maxGust: Peak | null;
  avgSustainedKn: number | null;
  maxWave: Peak | null;
  avgWaveM: number | null;
  waveWarning: boolean;
  affectedHours: string[]; // BAD hours "HH:00", sorted
  hoursInWindow: number; // window hours asked about; day is BAD when affectedHours > half of these
  affectedPointIds: string[];
  missingSlots: number; // expected point-hours with no sustained wind
  dataTypes: DataType[];
}

export const hourOf = (time: string) => Number(time.slice(11, 13));
export const inWindow = (time: string, r: Rules) => hourOf(time) >= r.windowStartHour && hourOf(time) <= r.windowEndHour;

function peak(rs: Reading[], key: "sustainedKn" | "gustKn" | "waveM"): Peak | null {
  let best: Peak | null = null;
  for (const x of rs) {
    const v = x[key];
    if (v != null && (best == null || v > best.value)) best = { value: v, time: x.time, pointId: x.pointId };
  }
  return best;
}

function mean(vals: (number | null)[]): number | null {
  const v = vals.filter((x): x is number => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

/**
 * Classify a set of readings against the expected point-hour slots.
 * Day: pass the day's readings for all enabled points (expected = points × window hours).
 * One hour across points, or one point across the window: same function, smaller expectation.
 * Readings outside the window are ignored.
 */
export function classify(readings: Reading[], pointIds: string[], hours: number[], rules: Rules): Result {
  const want = new Set(pointIds);
  const hourSet = new Set(hours);
  const rs = readings.filter((x) => want.has(x.pointId) && hourSet.has(hourOf(x.time)) && inWindow(x.time, rules));

  const t = rules.windThresholdKn;
  const bad = rs.filter((x) => x.sustainedKn != null && x.sustainedKn >= t);
  const badHours = [...new Set(bad.map((x) => hourOf(x.time)))];
  const nHours = hours.filter((h) => h >= rules.windowStartHour && h <= rules.windowEndHour).length;

  const have = new Set(rs.filter((x) => x.sustainedKn != null).map((x) => `${x.pointId}|${hourOf(x.time)}`));
  const expected = pointIds.length * nHours;
  const missingSlots = expected - have.size;

  // Majority rule: BAD only when BAD hours outnumber the rest of the window (missing hours can't rescue it).
  const status: Status = badHours.length * 2 > nHours ? "BAD" : have.size === 0 ? "UNAVAILABLE" : missingSlots > 0 ? "PARTIAL" : "GOOD";

  const maxWave = peak(rs, "waveM");
  return {
    status,
    maxSustained: peak(rs, "sustainedKn"),
    maxGust: peak(rs, "gustKn"),
    avgSustainedKn: mean(rs.map((x) => x.sustainedKn)),
    maxWave,
    avgWaveM: mean(rs.map((x) => x.waveM)),
    waveWarning: maxWave != null && maxWave.value >= rules.waveThresholdM,
    affectedHours: badHours.map((h) => `${String(h).padStart(2, "0")}:00`).sort(),
    hoursInWindow: nHours,
    affectedPointIds: [...new Set(bad.map((x) => x.pointId))].sort(),
    missingSlots,
    dataTypes: [...new Set(rs.flatMap((x) => [x.sustainedKn != null ? x.windType : null, x.waveType]).filter((t): t is DataType => t != null))],
  };
}

export const windowHours = (r: Rules) =>
  Array.from({ length: r.windowEndHour - r.windowStartHour + 1 }, (_, i) => r.windowStartHour + i);

/** Hour-by-hour views: the window plus the rest of the day to 23:00 (display only, never classified as part of the day). */
export const displayHours = (r: Rules) => Array.from({ length: 24 - r.windowStartHour }, (_, i) => r.windowStartHour + i);

/** Rules for classifying one display hour on its own, even outside the window. */
export const hourRules = (r: Rules, h: number): Rules => ({ ...r, windowStartHour: h, windowEndHour: h });

/** "07:00–09:00, 11:00" from sorted "HH:00" list. */
export function hourRanges(hours: string[]): string {
  const n = hours.map((h) => Number(h.slice(0, 2)));
  const out: string[] = [];
  for (let i = 0; i < n.length; i++) {
    let j = i;
    while (j + 1 < n.length && n[j + 1] === n[j] + 1) j++;
    const f = (h: number) => `${String(h).padStart(2, "0")}:00`;
    out.push(i === j ? f(n[i]) : `${f(n[i])}–${f(n[j])}`);
    i = j;
  }
  return out.join(", ");
}
