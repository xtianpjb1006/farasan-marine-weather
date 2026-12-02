import windIfs from "./__fixtures__/wind-ifs-2026-08-02.json";
import waveMf from "./__fixtures__/wave-mf-2026-08-02.json";
import windEra5 from "./__fixtures__/wind-era5-2015-08-02.json";
import waveEra5 from "./__fixtures__/wave-era5-2015-08-02.json";
import { sourceFor, planChunks, normalise, merge, loadRange, chunkUrl, type Cache } from "./weather";
import { classify, DEFAULT_RULES, windowHours } from "./classify";
import type { MonitoringPoint } from "../config/points";

const FX: Record<string, unknown> = {
  "wind-ifs-2026-08-02": windIfs,
  "wave-mf-2026-08-02": waveMf,
  "wind-era5-2015-08-02": windEra5,
  "wave-era5-2015-08-02": waveEra5,
};
const fx = (n: string) => FX[n];
const P2: MonitoringPoint[] = [
  { id: "p08", name: "Central", lat: 16.75, lon: 42.0, enabled: true },
  { id: "p01", name: "NW outer", lat: 17.0, lon: 41.5, enabled: true },
];
const TODAY = "2026-12-02";

describe("source per date (DATA_PROBE boundaries)", () => {
  test.each([
    ["wind", "2026-12-02", "forecast"],
    ["wind", "2026-12-08", "forecast"],
    ["wind", "2026-12-01", "past-forecast"],
    ["wind", "2017-01-01", "past-forecast"],
    ["wind", "2016-12-31", "reanalysis"],
    ["wave", "2026-12-02", "forecast"],
    ["wave", "2021-10-01", "past-forecast"],
    ["wave", "2021-09-30", "reanalysis"],
  ] as const)("%s %s → %s", (k, d, t) => expect(sourceFor(k, d, TODAY).type).toBe(t));
});

test("chunks split at month and source boundaries", () => {
  const c = planChunks("wind", "2026-10-30", "2026-12-04", TODAY);
  expect(c.map((x) => `${x.source.id} ${x.from}..${x.to}`)).toEqual([
    "wind-ifs 2026-10-30..2026-10-31",
    "wind-ifs 2026-11-01..2026-11-30",
    "wind-ifs 2026-12-01..2026-12-01",
    "wind-fc 2026-12-02..2026-12-04",
  ]);
});

test("URL requests knots, timezone and all points", () => {
  const u = chunkUrl(planChunks("wind", "2026-08-01", "2026-08-31", TODAY)[0], P2, "Asia/Riyadh");
  expect(u).toContain("wind_speed_unit=kn");
  expect(u).toContain("latitude=16.75,17&longitude=42,41.5");
  expect(u).toContain("timezone=Asia%2FRiyadh");
  expect(u).toContain("models=ecmwf_ifs");
});

describe("normalise real responses", () => {
  const day = "2026-08-02";
  const wind = normalise(planChunks("wind", day, day, TODAY)[0], fx("wind-ifs-2026-08-02"), P2);
  const wave = normalise(planChunks("wave", day, day, TODAY)[0], fx("wave-mf-2026-08-02"), P2);
  const rs = merge([...wind, ...wave]);

  test("24 h × 2 points, local times", () => {
    expect(rs).toHaveLength(48);
    expect(rs[0].time).toBe("2026-08-02T00:00");
  });
  test("wind in knots and labelled past-forecast; waves present", () => {
    const r = rs.find((x) => x.pointId === "p08" && x.time.endsWith("09:00"))!;
    expect(r.sustainedKn).toBeTypeOf("number");
    expect(r.gustKn).toBeTypeOf("number");
    expect(r.windType).toBe("past-forecast");
    expect(r.waveM).toBeTypeOf("number");
    expect(r.waveType).toBe("past-forecast");
  });
  test("classifies to a definite status (complete data)", () => {
    const res = classify(rs, ["p08", "p01"], windowHours(DEFAULT_RULES), DEFAULT_RULES);
    expect(["GOOD", "BAD"]).toContain(res.status);
    expect(res.missingSlots).toBe(0);
  });
  test("reanalysis fixture labelled reanalysis", () => {
    const d = "2015-08-02";
    const r = merge([
      ...normalise(planChunks("wind", d, d, TODAY)[0], fx("wind-era5-2015-08-02"), P2),
      ...normalise(planChunks("wave", d, d, TODAY)[0], fx("wave-era5-2015-08-02"), P2),
    ]);
    expect(r[10].windType).toBe("reanalysis");
    expect(r[10].waveType).toBe("reanalysis");
  });
  test("m/s responses are converted to knots", () => {
    const j = { hourly_units: { wind_speed_10m: "m/s" }, hourly: { time: ["2026-08-02T06:00"], wind_speed_10m: [10], wind_gusts_10m: [null], wind_direction_10m: [0] } };
    const r = normalise(planChunks("wind", "2026-08-02", "2026-08-02", TODAY)[0], j, [P2[0]]);
    expect(r[0].sustainedKn).toBe(19.4);
  });
  test("location count mismatch throws", () =>
    expect(() => normalise(planChunks("wind", day, day, TODAY)[0], fx("wind-ifs-2026-08-02"), [P2[0]])).toThrow());
});

describe("loadRange caching", () => {
  const mem = (): Cache & { m: Map<string, { at: number; data: unknown }> } => {
    const m = new Map();
    return { m, get: async (k) => m.get(k), set: async (k, v) => void m.set(k, v) };
  };
  const ok = (url: string) =>
    new Response(JSON.stringify(url.includes("marine") ? fx("wave-mf-2026-08-02") : fx("wind-ifs-2026-08-02")), { status: 200 });

  test("settled month is fetched once", async () => {
    const cache = mem();
    let calls = 0;
    const fetchFn = (async (u: string) => (calls++, ok(u))) as typeof fetch;
    const o = { tz: "Asia/Riyadh", today: TODAY, maxAgeMs: 60_000, cache, fetchFn, now: 1 };
    await loadRange(P2, "2026-08-02", "2026-08-02", o);
    await loadRange(P2, "2026-08-02", "2026-08-02", { ...o, now: 10 ** 12 });
    expect(calls).toBe(2); // wind + wave, once
  });

  test("failure keeps cached data and flags stale", async () => {
    const cache = mem();
    const o = { tz: "Asia/Riyadh", today: "2026-08-02", maxAgeMs: 1000, cache, now: 1, fetchFn: (async (u: string) => ok(u)) as typeof fetch };
    await loadRange(P2, "2026-08-02", "2026-08-02", o);
    const fail = (async () => new Response("down", { status: 400 })) as typeof fetch;
    const r = await loadRange(P2, "2026-08-02", "2026-08-02", { ...o, now: 5000, fetchFn: fail });
    expect(r.stale).toBe(true);
    expect(r.errors.length).toBe(2);
    expect(r.readings.length).toBe(48);
    expect(r.fetchedAt).toBe(1);
  });

  test("failure with no cache → no readings, errors reported, dates marked failed", async () => {
    const fail = (async () => new Response("down", { status: 400 })) as typeof fetch;
    const r = await loadRange(P2, "2026-08-02", "2026-08-03", { tz: "Asia/Riyadh", today: TODAY, maxAgeMs: 1, cache: mem(), fetchFn: fail });
    expect(r.readings).toHaveLength(0);
    expect(r.errors.length).toBe(2);
    expect(r.failedDates).toEqual(["2026-08-02", "2026-08-03"]);
  });

  test("failure with cache → stale, nothing marked failed", async () => {
    const cache = mem();
    const o = { tz: "Asia/Riyadh", today: "2026-08-02", maxAgeMs: 1000, cache, now: 1, fetchFn: (async (u: string) => ok(u)) as typeof fetch };
    await loadRange(P2, "2026-08-02", "2026-08-02", o);
    const r = await loadRange(P2, "2026-08-02", "2026-08-02", { ...o, now: 5000, fetchFn: (async () => new Response("x", { status: 503 })) as typeof fetch });
    expect(r.failedDates).toEqual([]);
    expect(r.stale).toBe(true);
  }, 20_000);

  test("cacheOnly never downloads and marks nothing failed", async () => {
    let calls = 0;
    const r = await loadRange(P2, "2026-08-02", "2026-08-02", {
      tz: "Asia/Riyadh", today: TODAY, maxAgeMs: Infinity, cache: mem(), cacheOnly: true,
      fetchFn: (async (u: string) => (calls++, ok(u))) as typeof fetch,
    });
    expect(calls).toBe(0);
    expect(r.readings).toHaveLength(0);
    expect(r.failedDates).toEqual([]);
  });

  test("progress reported per chunk", async () => {
    const seen: string[] = [];
    await loadRange(P2, "2026-07-30", "2026-08-02", {
      tz: "Asia/Riyadh", today: TODAY, maxAgeMs: 1, cache: mem(), fetchFn: (async (u: string) => ok(u)) as typeof fetch,
      onProgress: (d, t) => seen.push(`${d}/${t}`),
    });
    expect(seen).toEqual(["1/4", "2/4", "3/4", "4/4"]); // 2 months × wind+wave
  });
});
