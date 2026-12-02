// Live Open-Meteo check, skipped unless LIVE=1:
//   LIVE=1 NODE_OPTIONS=--dns-result-order=ipv4first npx vitest run weather.live
import { loadRange, type Cache } from "./weather";
import { classify, DEFAULT_RULES, windowHours } from "./classify";
import { DEFAULT_POINTS } from "../config/points";
import { daysBetween, todayIn, addDays } from "./dates";

const live = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.LIVE === "1";
const mem = (): Cache => {
  const m = new Map();
  return { get: async (k) => m.get(k), set: async (k, v) => void m.set(k, v) };
};

describe.skipIf(!live)("live Open-Meteo", () => {
  const tz = "Asia/Riyadh";
  const today = todayIn(tz);
  const ids = DEFAULT_POINTS.map((p) => p.id);
  const H = windowHours(DEFAULT_RULES);

  async function run(from: string, to: string) {
    let calls = 0;
    const fetchFn = ((u: string) => (calls++, fetch(u))) as typeof fetch;
    const t0 = Date.now();
    const r = await loadRange(DEFAULT_POINTS, from, to, { tz, today, maxAgeMs: 0, cache: mem(), fetchFn });
    const days = daysBetween(from, to).map((d) => ({ d, ...classify(r.readings.filter((x) => x.time.startsWith(d)), ids, H, DEFAULT_RULES) }));
    const count = (s: string) => days.filter((x) => x.status === s).length;
    console.log(
      `${from}..${to}: ${calls} requests, ${((Date.now() - t0) / 1000).toFixed(1)} s, ${r.readings.length} readings, errors ${r.errors.length}` +
        ` | GOOD ${count("GOOD")} BAD ${count("BAD")} PARTIAL ${count("PARTIAL")} UNAVAILABLE ${count("UNAVAILABLE")}` +
        ` | wave-missing slots ${r.readings.filter((x) => H.includes(Number(x.time.slice(11, 13))) && x.waveM == null).length}`,
    );
    for (const e of r.errors) console.log("  ERR", e);
    return { r, days };
  }

  test("year 2025", async () => {
    const { r, days } = await run("2025-01-01", "2025-12-31");
    expect(r.errors).toEqual([]);
    expect(days).toHaveLength(365);
    const peak = days.reduce((a, b) => ((b.maxSustained?.value ?? 0) > (a.maxSustained?.value ?? 0) ? b : a));
    console.log("  peak sustained", peak.d, peak.maxSustained, "| BAD by gust only:", days.filter((d) => d.trigger === "gust").length);
  }, 180_000);

  test("last 10 days + 7-day forecast", async () => {
    const { r, days } = await run(addDays(today, -10), addDays(today, 6));
    expect(r.errors).toEqual([]);
    for (const d of days) console.log(`  ${d.d} ${d.status.padEnd(11)} max ${d.maxSustained?.value} gust ${d.maxGust?.value} wave ${d.maxWave?.value} ${d.dataTypes.join("/")} missing ${d.missingSlots}`);
  }, 120_000);

  test("pre-2017 reanalysis month", async () => {
    const { r } = await run("2015-08-01", "2015-08-31");
    expect(r.errors).toEqual([]);
  }, 120_000);
});
