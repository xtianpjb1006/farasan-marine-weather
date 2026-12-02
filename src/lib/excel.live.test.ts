// Live: builds a real workbook from Open-Meteo, skipped unless LIVE=1:
//   LIVE=1 NODE_OPTIONS=--dns-result-order=ipv4first npx vitest run excel.live
import ExcelJS from "exceljs";
import { loadRange, type Cache } from "./weather";
import { buildWorkbook, reportFileName } from "./excel";
import { DEFAULT_RULES, windowHours } from "./classify";
import { DEFAULT_POINTS } from "../config/points";
import { addDays, daysBetween, todayIn } from "./dates";

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const mem = (): Cache => {
  const m = new Map();
  return { get: async (k) => m.get(k), set: async (k, v) => void m.set(k, v) };
};

describe.skipIf(env.LIVE !== "1")("live Excel", () => {
  test("November 2026 workbook from real data", async () => {
    const tz = "Asia/Riyadh", today = todayIn(tz), from = "2026-11-01", to = "2026-11-30";
    const r = await loadRange(DEFAULT_POINTS, from, to, { tz, today, maxAgeMs: 0, cache: mem() });
    expect(r.errors).toEqual([]);
    const wb = await buildWorkbook({
      title: "November 2026", from, to, dates: daysBetween(from, to), readings: r.readings, points: DEFAULT_POINTS,
      rules: { ...DEFAULT_RULES, timezone: tz }, hours: windowHours(DEFAULT_RULES), lastDataDay: addDays(today, 6), generatedAt: new Date(),
    });
    const buf = await wb.xlsx.writeBuffer();
    const name = reportFileName("month", from, to);
    if (env.OUT_DIR) {
      const { writeFileSync } = await import(/* @vite-ignore */ "node:" + "fs");
      writeFileSync(`${env.OUT_DIR}/${name}`, new Uint8Array(buf as ArrayBuffer));
    }
    const back = new ExcelJS.Workbook();
    await back.xlsx.load(buf as ArrayBuffer);
    const daily = back.getWorksheet("Daily Weather Records")!;
    let bad = 0;
    daily.eachRow((row, i) => i > 1 && row.getCell(9).value === "BAD WEATHER" && bad++);
    console.log(`${name}: ${(buf as ArrayBuffer).byteLength} bytes, daily rows ${daily.rowCount - 1}, BAD ${bad}, hourly rows ${back.getWorksheet("Hourly Details")!.rowCount - 1}`);
    expect(daily.rowCount - 1).toBe(30);
    expect(back.getWorksheet("Bad Weather Summary")!.rowCount - 1).toBe(bad);
  }, 120_000);
});
