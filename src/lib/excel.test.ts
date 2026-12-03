import ExcelJS from "exceljs";
import { buildWorkbook, reportFileName } from "./excel";
import { classify, DEFAULT_RULES, windowHours, type Reading } from "./classify";
import { daysBetween } from "./dates";
import type { MonitoringPoint } from "../config/points";

const pts: MonitoringPoint[] = [
  { id: "a", name: "West", lat: 16.75, lon: 41.75, enabled: true },
  { id: "b", name: "Central", lat: 16.75, lon: 42, enabled: true },
];
const H = windowHours(DEFAULT_RULES);
const dates = daysBetween("2026-08-01", "2026-08-31");

// Deterministic August: day n has sustained = 10 + (n % 12) at 06–09 (4 of 7 hours) → some days ≥ 20 (BAD); Aug 3 gusts 30 (still GOOD); Aug 5 missing point b (PARTIAL); Aug 6 empty (UNAVAILABLE).
function readings(): Reading[] {
  const out: Reading[] = [];
  for (const d of dates) {
    const n = Number(d.slice(8));
    if (n === 6) continue;
    for (const p of pts) {
      if (n === 5 && p.id === "b") continue;
      for (const h of H) {
        out.push({
          pointId: p.id, time: `${d}T${String(h).padStart(2, "0")}:00`,
          sustainedKn: h <= 9 && p.id === "a" ? 10 + (n % 12) : 8, gustKn: n === 3 ? 30 : 12,
          windDir: 315, waveM: 0.4 + (n % 3) * 0.2, waveDir: 300, windType: "past-forecast", waveType: "past-forecast",
        });
      }
    }
  }
  return out;
}

async function roundTrip() {
  const rs = readings();
  const wb = await buildWorkbook({
    title: "August 2026", from: dates[0], to: dates[30], dates, readings: rs, points: pts,
    rules: { ...DEFAULT_RULES, timezone: "Asia/Riyadh" }, hours: H, lastDataDay: "2026-12-02", generatedAt: new Date(Date.UTC(2026, 11, 2, 9)),
  });
  const buf = await wb.xlsx.writeBuffer();
  const back = new ExcelJS.Workbook();
  await back.xlsx.load(buf as ArrayBuffer);
  return { back, rs };
}

test("five sheets with the spec's names, in order", async () => {
  const { back } = await roundTrip();
  expect(back.worksheets.map((w) => w.name)).toEqual(["Monthly Summary", "Daily Weather Records", "Bad Weather Summary", "Hourly Details", "Location Summary"]);
});

test("every August day present and its status equals classify()", async () => {
  const { back, rs } = await roundTrip();
  const ws = back.getWorksheet("Daily Weather Records")!;
  expect(ws.rowCount).toBe(1 + 31);
  for (let i = 0; i < 31; i++) {
    const row = ws.getRow(i + 2);
    const d = dates[i];
    const want = classify(rs.filter((r) => r.time.startsWith(d)), ["a", "b"], H, DEFAULT_RULES).status;
    const label = { GOOD: "GOOD WEATHER", BAD: "BAD WEATHER", PARTIAL: "PARTIAL DATA", UNAVAILABLE: "DATA UNAVAILABLE" }[want];
    expect([d, row.getCell(9).value]).toEqual([d, label]);
    expect((row.getCell(1).value as Date).toISOString().slice(0, 10)).toBe(d); // real date cell, no TZ shift
  }
});

test("statuses are colour-filled: BAD red, GOOD green, PARTIAL orange, UNAVAILABLE gray", async () => {
  const { back } = await roundTrip();
  const ws = back.getWorksheet("Daily Weather Records")!;
  const fillOf = (status: string) => {
    for (let r = 2; r <= ws.rowCount; r++) {
      const c = ws.getRow(r).getCell(9);
      if (c.value === status) return (c.fill as ExcelJS.FillPattern).fgColor?.argb;
    }
  };
  expect(fillOf("BAD WEATHER")).toBe("FFB42318");
  expect(fillOf("GOOD WEATHER")).toBe("FF067647");
  expect(fillOf("PARTIAL DATA")).toBe("FFB54708");
  expect(fillOf("DATA UNAVAILABLE")).toBe("FF5D6B80");
});

test("BAD sheet = only BAD days; gust-only Aug 3 is GOOD; bad-hour count shown", async () => {
  const { back } = await roundTrip();
  const daily = back.getWorksheet("Daily Weather Records")!;
  const bad = back.getWorksheet("Bad Weather Summary")!;
  let n = 0;
  daily.eachRow((r, i) => i > 1 && r.getCell(9).value === "BAD WEATHER" && n++);
  expect(bad.rowCount - 1).toBe(n);
  expect(n).toBe(6); // Aug 9, 10, 11, 21, 22, 23 (≥ 19 kn)
  expect(daily.getRow(4).getCell(9).value).toBe("GOOD WEATHER");
  expect(daily.getRow(11).getCell(9).value).toBe("BAD WEATHER");
  expect(daily.getRow(11).getCell(10).value).toBe("4 of 7");
});

test("filters and frozen header on data sheets; hourly rows = days with data × hours × points", async () => {
  const { back } = await roundTrip();
  for (const name of ["Daily Weather Records", "Bad Weather Summary", "Hourly Details", "Location Summary"]) {
    const ws = back.getWorksheet(name)!;
    expect(ws.autoFilter).toBeTruthy();
    expect(ws.views[0]).toMatchObject({ state: "frozen", ySplit: 1 });
  }
  expect(back.getWorksheet("Hourly Details")!.rowCount).toBe(1 + 31 * H.length * pts.length);
  expect(back.getWorksheet("Location Summary")!.rowCount).toBe(1 + pts.length);
});

test("summary block counts match period stats", async () => {
  const { back } = await roundTrip();
  const ws = back.getWorksheet("Monthly Summary")!;
  const val = (label: string) => {
    let v: unknown;
    ws.eachRow((r) => r.getCell(1).value === label && (v = r.getCell(2).value));
    return v;
  };
  expect(val("Total days analysed")).toBe(31);
  expect(val("Partial data days")).toBe(1);
  expect(val("Data unavailable days")).toBe(1);
  expect((val("Good weather days") as number) + (val("Bad weather days") as number)).toBe(29);
});

test("file names follow the spec", () => {
  expect(reportFileName("month", "2026-08-01", "2026-08-31")).toBe("Farasan_Weather_Report_August_2026.xlsx");
  expect(reportFileName("year", "2025-01-01", "2025-12-31")).toBe("Farasan_Weather_Report_2025.xlsx");
  expect(reportFileName("today", "2026-12-02", "2026-12-02")).toBe("Farasan_Weather_Report_2026-12-02.xlsx");
  expect(reportFileName("bad", "2026-01-01", "2026-12-02")).toBe("Farasan_Weather_Report_BAD_days_2026-01-01_to_2026-12-02.xlsx");
});
