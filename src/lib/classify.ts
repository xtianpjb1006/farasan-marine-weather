// The ONLY place the sailing rule lives. Dashboard, map, calendar, history, charts
// and Excel all call classify(); nothing else decides GOOD/BAD.

export type DataType = "forecast" | "past-forecast" | "reanalysis";
export type Status = "GOOD" | "BAD" | "PARTIAL" | "UNAVAILABLE";
export type Trigger = "sustained" | "gust" | "both";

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
  windThresholdKn: number; // BAD when sustained OR gust >= this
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
  trigger: Trigger | null;
  maxSustained: Peak | null;
  maxGust: Peak | null;
  avgSustainedKn: number | null;
  maxWave: Peak | null;
  avgWaveM: number | null;
  waveWarning: boolean;
  affectedHours: string[]; // "HH:00", sorted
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
  const badSustained = rs.filter((x) => x.sustainedKn != null && x.sustainedKn >= t);
  const badGust = rs.filter((x) => x.gustKn != null && x.gustKn >= t);
  const bad = [...badSustained, ...badGust];

  const have = new Set(rs.filter((x) => x.sustainedKn != null).map((x) => `${x.pointId}|${hourOf(x.time)}`));
  const expected = pointIds.length * hours.filter((h) => h >= rules.windowStartHour && h <= rules.windowEndHour).length;
  const missingSlots = expected - have.size;

  const status: Status = bad.length ? "BAD" : have.size === 0 ? "UNAVAILABLE" : missingSlots > 0 ? "PARTIAL" : "GOOD";
  const trigger: Trigger | null = !bad.length ? null : badSustained.length && badGust.length ? "both" : badSustained.length ? "sustained" : "gust";

  const maxWave = peak(rs, "waveM");
  return {
    status,
    trigger,
    maxSustained: peak(rs, "sustainedKn"),
    maxGust: peak(rs, "gustKn"),
    avgSustainedKn: mean(rs.map((x) => x.sustainedKn)),
    maxWave,
    avgWaveM: mean(rs.map((x) => x.waveM)),
    waveWarning: maxWave != null && maxWave.value >= rules.waveThresholdM,
    affectedHours: [...new Set(bad.map((x) => `${x.time.slice(11, 13)}:00`))].sort(),
    affectedPointIds: [...new Set(bad.map((x) => x.pointId))].sort(),
    missingSlots,
    dataTypes: [...new Set(rs.flatMap((x) => [x.sustainedKn != null ? x.windType : null, x.waveType]).filter((t): t is DataType => t != null))],
  };
}

export const windowHours = (r: Rules) =>
  Array.from({ length: r.windowEndHour - r.windowStartHour + 1 }, (_, i) => r.windowStartHour + i);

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
