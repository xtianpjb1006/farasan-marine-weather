import { daySummary } from "./summary";
import type { Result } from "./classify";

const base: Result = {
  status: "BAD",
  trigger: "gust",
  maxSustained: { value: 17.24, time: "2026-08-02T09:00", pointId: "p08" },
  maxGust: { value: 24, time: "2026-08-02T10:00", pointId: "p01" },
  avgSustainedKn: 12,
  maxWave: { value: 1.6, time: "2026-08-02T11:00", pointId: "p08" },
  avgWaveM: 1,
  waveWarning: true,
  affectedHours: ["09:00", "10:00", "11:00"],
  affectedPointIds: ["p01", "p08"],
  missingSlots: 0,
  dataTypes: ["past-forecast"],
};
const ctx = { date: "2026-08-02", isFuture: false, windThresholdKn: 20, waveThresholdM: 0.6, windowLabel: "06:00–12:00", pointCount: 15, name: (id: string) => ({ p01: "North-West outer", p08: "Central" })[id] ?? id };

test("BAD summary uses real values, trigger, counts and hours", () => {
  const t = daySummary(base, ctx).join(" ");
  expect(t).toContain("BAD WEATHER DETECTED — Farasan Islands, Aug 2, 2026.");
  expect(t).toContain("reached 17.2 knots at 09:00 (Central)");
  expect(t).toContain("gusts up to 24.0 knots at 10:00 (North-West outer)");
  expect(t).toContain("reached by gusts at 2 of 15 monitored points, during 09:00–11:00");
  expect(t).toContain("1.60 m");
  expect(t).toContain("does not change the wind classification");
  expect(t).toContain("Sailing is not recommended");
});

test("future dates use forecast wording", () => {
  const t = daySummary(base, { ...ctx, isFuture: true }).join(" ");
  expect(t).toContain("is forecast to reach 17.2 knots");
  expect(t).toContain("forecast to be reached");
});

test("GOOD never says sailing not recommended", () => {
  const t = daySummary({ ...base, status: "GOOD", trigger: null, affectedHours: [], affectedPointIds: [], waveWarning: false, maxWave: { ...base.maxWave!, value: 0.4 } }, ctx).join(" ");
  expect(t).toContain("stayed below the 20-knot threshold at all 15");
  expect(t).not.toContain("not recommended");
  expect(t).not.toContain("wave warning");
});

test("GOOD in the future uses forecast wording", () => {
  const t = daySummary({ ...base, status: "GOOD", trigger: null, affectedHours: [], affectedPointIds: [] }, { ...ctx, isFuture: true }).join(" ");
  expect(t).toContain("are forecast to stay below");
  expect(t).not.toContain("stayed");
});

test("PARTIAL states GOOD cannot be confirmed", () => {
  const t = daySummary({ ...base, status: "PARTIAL", trigger: null, missingSlots: 7 }, ctx).join(" ");
  expect(t).toContain("7 point-hours have no wind data, so GOOD WEATHER cannot be confirmed");
});

test("UNAVAILABLE gives no numbers", () => {
  const t = daySummary({ ...base, status: "UNAVAILABLE", maxSustained: null, maxGust: null, maxWave: null }, ctx);
  expect(t).toHaveLength(2);
  expect(t.join(" ")).toContain("not classified");
});

test("missing waves: wind alone", () => {
  expect(daySummary({ ...base, maxWave: null, waveWarning: false }, ctx).join(" ")).toContain("based on wind alone");
});
