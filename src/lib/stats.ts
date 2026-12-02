import { classify, type Reading, type Result, type Rules } from "./classify";

export interface DayRow {
  date: string;
  res: Result | null; // null = not forecast yet, or download failed (failed: true); never counted
  failed?: boolean;
}

/** Classify every date with the shared rule. One pass over readings, grouped by date. */
export function classifyDays(
  readings: Reading[], dates: string[], pointIds: string[], hours: number[], rules: Rules, lastDataDay: string, failedDates: string[] = [],
): DayRow[] {
  const by = new Map<string, Reading[]>();
  for (const r of readings) {
    const d = r.time.slice(0, 10);
    (by.get(d) ?? by.set(d, []).get(d)!).push(r);
  }
  const failed = new Set(failedDates);
  return dates.map((date) =>
    failed.has(date) ? { date, res: null, failed: true }
    : { date, res: date > lastDataDay ? null : classify(by.get(date) ?? [], pointIds, hours, rules) },
  );
}

export interface PeriodStats {
  analysed: number; // days evaluated (excludes "not yet")
  good: number;
  bad: number;
  partial: number;
  unavailable: number;
  notLoaded: number; // download failed — excluded from every count above
  pctBad: number | null; // BAD / days with data (good+bad+partial)
  maxWind: { value: number; date: string } | null;
  maxGust: { value: number; date: string } | null;
  maxWave: { value: number; date: string } | null;
}

export function periodStats(days: DayRow[]): PeriodStats {
  const done = days.filter((d): d is { date: string; res: Result } => d.res != null);
  const n = (s: string) => done.filter((d) => d.res.status === s).length;
  const withData = done.length - n("UNAVAILABLE");
  const top = (get: (r: Result) => number | undefined) =>
    done.reduce<{ value: number; date: string } | null>((a, d) => {
      const v = get(d.res);
      return v != null && (a == null || v > a.value) ? { value: v, date: d.date } : a;
    }, null);
  return {
    analysed: done.length,
    good: n("GOOD"),
    bad: n("BAD"),
    partial: n("PARTIAL"),
    unavailable: n("UNAVAILABLE"),
    notLoaded: days.filter((d) => d.failed).length,
    pctBad: withData ? (100 * n("BAD")) / withData : null,
    maxWind: top((r) => r.maxSustained?.value),
    maxGust: top((r) => r.maxGust?.value),
    maxWave: top((r) => r.maxWave?.value),
  };
}
