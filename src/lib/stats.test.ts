import { classifyDays, periodStats } from "./stats";
import { DEFAULT_RULES as R, windowHours, type Reading } from "./classify";

const H = windowHours(R);
const rd = (date: string, hour: number, kn: number | null, wave = 0.3): Reading => ({
  pointId: "a", time: `${date}T${String(hour).padStart(2, "0")}:00`, sustainedKn: kn, gustKn: null, windDir: 0,
  waveM: wave, waveDir: 0, windType: "past-forecast", waveType: "past-forecast",
});
const full = (date: string, kn: number, peakKn = kn, wave = 0.3) => H.map((h) => rd(date, h, h === 9 ? peakKn : kn, wave));

test("August 2026: every day classified, not-yet excluded, % of days with data", () => {
  const dates = Array.from({ length: 31 }, (_, i) => `2026-08-${String(i + 1).padStart(2, "0")}`);
  const rs = [
    ...full("2026-08-01", 10),
    ...full("2026-08-02", 10, 23, 1.4), // BAD
    ...full("2026-08-03", 12, 19.9), // GOOD
    ...full("2026-08-04", 10).slice(0, 3), // PARTIAL
    // 05 has no data → UNAVAILABLE
  ];
  const days = classifyDays(rs, dates, ["a"], H, R, "2026-08-05"); // 06..31 are "not yet"
  expect(days).toHaveLength(31);
  expect(days.filter((d) => d.res == null)).toHaveLength(26);
  const s = periodStats(days);
  expect(s).toMatchObject({ analysed: 5, good: 2, bad: 1, partial: 1, unavailable: 1 });
  expect(s.pctBad).toBeCloseTo(25); // 1 BAD of 4 days with data
  expect(s.maxWind).toEqual({ value: 23, date: "2026-08-02" });
  expect(s.maxWave).toEqual({ value: 1.4, date: "2026-08-02" });
});

test("failed downloads are 'not loaded', never DATA UNAVAILABLE, and excluded from counts", () => {
  const dates = ["2026-08-01", "2026-08-02", "2026-08-03"];
  const days = classifyDays(full("2026-08-01", 10), dates, ["a"], H, R, "2026-12-31", ["2026-08-02", "2026-08-03"]);
  expect(days.map((d) => [d.res?.status ?? null, !!d.failed])).toEqual([["GOOD", false], [null, true], [null, true]]);
  expect(periodStats(days)).toMatchObject({ analysed: 1, good: 1, unavailable: 0, notLoaded: 2, pctBad: 0 });
});

test("no data at all → pctBad null, not 0", () => {
  const s = periodStats(classifyDays([], ["2026-08-01"], ["a"], H, R, "2026-08-31"));
  expect(s.unavailable).toBe(1);
  expect(s.pctBad).toBeNull();
});
