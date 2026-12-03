// Excel report built from the same classifier/stats the screens use (never re-derives the rule).
import ExcelJS from "exceljs";
import { classify, hourRanges, type Reading, type Result, type Rules, type Status } from "./classify";
import { classifyDays, periodStats, type DayRow } from "./stats";
import { DATA_TYPE_LABEL, compass, STATUS_WORD } from "./format";
import { weekday } from "./dates";
import type { MonitoringPoint } from "../config/points";

export interface ReportInput {
  title: string; // e.g. "August 2026"
  from: string;
  to: string;
  dates: string[];
  readings: Reading[];
  points: MonitoringPoint[];
  rules: Rules & { timezone: string };
  hours: number[];
  lastDataDay: string; // days after this are "not forecast yet"
  badOnly?: boolean; // daily sheet lists BAD days only
  generatedAt: Date;
}

// ARGB fills (Excel can't read CSS vars). Light tints for rows, solid for the status cell.
const FILL: Record<Status | "NOTYET", { solid: string; tint: string; font: string }> = {
  BAD: { solid: "FFB42318", tint: "FFFDECEA", font: "FFFFFFFF" },
  GOOD: { solid: "FF067647", tint: "FFE7F6EE", font: "FFFFFFFF" },
  PARTIAL: { solid: "FFB54708", tint: "FFFDF0E6", font: "FFFFFFFF" }, // orange (token --color-status-partial)
  UNAVAILABLE: { solid: "FF5D6B80", tint: "FFECEFF3", font: "FFFFFFFF" }, // gray
  NOTYET: { solid: "FFC5CFDB", tint: "FFF4F6F9", font: "FF0F1B2D" },
};
const NAVY = "FF0B1F3A";

const utcDate = (d: string) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)));
const pad = (h: number) => `${String(h).padStart(2, "0")}:00`;
const r1 = (v: number | null | undefined) => (v == null ? null : Math.round(v * 10) / 10);
const r2 = (v: number | null | undefined) => (v == null ? null : Math.round(v * 100) / 100);

export function statusLabel(res: Result | null): string {
  if (!res) return "NOT FORECAST YET";
  return res.status === "GOOD" ? "GOOD WEATHER" : res.status === "BAD" ? "BAD WEATHER" : STATUS_WORD[res.status];
}

function quality(res: Result | null): string {
  if (!res) return "Not forecast yet";
  if (res.status === "UNAVAILABLE") return "No wind data";
  return res.missingSlots ? `Partial — ${res.missingSlots} point-hours missing` : "Complete";
}

function header(ws: ExcelJS.Worksheet, row: number, labels: string[]) {
  const r = ws.getRow(row);
  labels.forEach((l, i) => {
    const c = r.getCell(i + 1);
    c.value = l;
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
    c.alignment = { vertical: "middle", wrapText: true };
  });
  r.height = 30;
}

function paintStatus(row: ExcelJS.Row, key: Status | "NOTYET", statusCol: number, width: number) {
  const f = FILL[key];
  for (let i = 1; i <= width; i++) row.getCell(i).fill = { type: "pattern", pattern: "solid", fgColor: { argb: f.tint } };
  const c = row.getCell(statusCol);
  c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: f.solid } };
  c.font = { bold: true, color: { argb: f.font } };
}

function widths(ws: ExcelJS.Worksheet, min = 8, max = 48) {
  ws.columns.forEach((col) => {
    let w = min;
    col.eachCell?.({ includeEmpty: false }, (c) => {
      const v = c.value instanceof Date ? "dd mmm yyyy" : String(c.value ?? "");
      w = Math.max(w, Math.min(max, v.length + 2));
    });
    col.width = w;
  });
}

function table(ws: ExcelJS.Worksheet, headRow: number, cols: number) {
  ws.views = [{ state: "frozen", ySplit: headRow }];
  ws.autoFilter = { from: { row: headRow, column: 1 }, to: { row: Math.max(headRow, ws.rowCount), column: cols } };
}

const DAILY_COLS = [
  "Date", "Day", "Monitoring Period", "Max Wind (kn)", "Max Gust (kn)", "Avg Wind (kn)", "Max Wave Height (m)", "Avg Wave Height (m)",
  "Weather Status", "Bad Hours", "Affected Hours", "Affected Locations", "Wave Warning", "Data Quality", "Data Type",
];
const STATUS_COL = 9;

function dailySheet(wb: ExcelJS.Workbook, name: string, days: DayRow[], inp: ReportInput) {
  const ws = wb.addWorksheet(name);
  header(ws, 1, DAILY_COLS);
  const nameOf = (id: string) => inp.points.find((p) => p.id === id)?.name ?? id;
  const period = `${pad(inp.rules.windowStartHour)}–${pad(inp.rules.windowEndHour)}`;
  for (const { date, res } of days) {
    const row = ws.addRow([
      utcDate(date), weekday(date), period,
      r1(res?.maxSustained?.value), r1(res?.maxGust?.value), r1(res?.avgSustainedKn), r2(res?.maxWave?.value), r2(res?.avgWaveM),
      statusLabel(res),
      res && res.status !== "UNAVAILABLE" ? `${res.affectedHours.length} of ${res.hoursInWindow}` : "",
      res?.affectedHours.length ? hourRanges(res.affectedHours) : res ? "None" : "",
      res?.affectedPointIds.map(nameOf).join(", ") ?? "",
      res?.waveWarning ? `Yes (≥ ${inp.rules.waveThresholdM} m)` : res?.maxWave ? "No" : res ? "No wave data" : "",
      quality(res),
      res?.dataTypes.map((t) => DATA_TYPE_LABEL[t]).join(", ") ?? "",
    ]);
    paintStatus(row, res ? res.status : "NOTYET", STATUS_COL, DAILY_COLS.length);
  }
  ws.getColumn(1).numFmt = "dd mmm yyyy";
  [4, 5, 6].forEach((c) => (ws.getColumn(c).numFmt = "0.0"));
  [7, 8].forEach((c) => (ws.getColumn(c).numFmt = "0.00"));
  widths(ws);
  table(ws, 1, DAILY_COLS.length);
  return ws;
}

export async function buildWorkbook(inp: ReportInput): Promise<ExcelJS.Workbook> {
  const ids = inp.points.map((p) => p.id);
  const days = classifyDays(inp.readings, inp.dates, ids, inp.hours, inp.rules, inp.lastDataDay);
  const st = periodStats(days);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Farasan Marine Weather";
  wb.created = inp.generatedAt;

  // 1. Monthly Summary — summary block at the top, then one row per month.
  const s1 = wb.addWorksheet("Monthly Summary");
  s1.addRow([`Farasan Islands Marine Weather Report — ${inp.title}`]).font = { bold: true, size: 14 };
  const info: [string, string | number | Date][] = [
    ["Period", `${inp.from} to ${inp.to}`],
    ["Monitoring window", `${pad(inp.rules.windowStartHour)}–${pad(inp.rules.windowEndHour)} (${inp.rules.timezone})`],
    ["Wind rule", `An hour is BAD if sustained wind ≥ ${inp.rules.windThresholdKn} kn at any monitored point; the day is BAD if BAD hours are more than half of the window. Gusts are not counted.`],
    ["Wave warning", `≥ ${inp.rules.waveThresholdM} m (separate; does not change the classification)`],
    ["Monitored points", inp.points.length],
    ["Total days analysed", st.analysed],
    ["Good weather days", st.good],
    ["Bad weather days", st.bad],
    ["Partial data days", st.partial],
    ["Data unavailable days", st.unavailable],
    ["Bad weather days (% of days with data)", st.pctBad == null ? "—" : `${st.pctBad.toFixed(1)}%`],
    ["Highest wind speed", st.maxWind ? `${st.maxWind.value.toFixed(1)} kn on ${st.maxWind.date}` : "—"],
    ["Highest gust", st.maxGust ? `${st.maxGust.value.toFixed(1)} kn on ${st.maxGust.date}` : "—"],
    ["Highest wave height", st.maxWave ? `${st.maxWave.value.toFixed(2)} m on ${st.maxWave.date}` : "—"],
    ["Data source", "Open-Meteo: forecast, archived model runs (ECMWF IFS 9 km / Météo-France 8 km) and reanalysis (ERA5 / ERA5-Ocean). Model data, not measurements."],
    ["Generated", inp.generatedAt],
  ];
  for (const [k, v] of info) {
    const r = s1.addRow([k, v]);
    r.getCell(1).font = { bold: true };
  }
  s1.getCell(`B${info.length + 1}`).numFmt = "dd mmm yyyy hh:mm";
  s1.addRow([]);
  const mHead = s1.rowCount + 1;
  const MCOLS = ["Month", "Days analysed", "Good", "Bad", "Partial", "Unavailable", "% Bad", "Highest wind (kn)", "Highest wave (m)"];
  header(s1, mHead, MCOLS);
  for (const ym of [...new Set(inp.dates.map((d) => d.slice(0, 7)))]) {
    const ms = periodStats(days.filter((d) => d.date.startsWith(ym)));
    s1.addRow([
      new Date(ym + "-01T00:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }),
      ms.analysed, ms.good, ms.bad, ms.partial, ms.unavailable,
      ms.pctBad == null ? null : ms.pctBad / 100, r1(ms.maxWind?.value), r2(ms.maxWave?.value),
    ]);
  }
  s1.getColumn(7).numFmt = "0%";
  s1.getColumn(1).width = 40;
  s1.getColumn(2).width = 22;
  for (let c = 3; c <= MCOLS.length; c++) s1.getColumn(c).width = 16;
  s1.views = [{ state: "frozen", ySplit: mHead }];

  // 2. Daily records (all days, or BAD only when asked).
  dailySheet(wb, "Daily Weather Records", inp.badOnly ? days.filter((d) => d.res?.status === "BAD") : days, inp);
  // 3. BAD days only.
  dailySheet(wb, "Bad Weather Summary", days.filter((d) => d.res?.status === "BAD"), inp);

  // 4. Hourly details: every enabled point × window hour × day.
  const s4 = wb.addWorksheet("Hourly Details");
  const HCOLS = ["Date", "Time", "Location", "Lat", "Lon", "Wind (kn)", "Gust (kn)", "Wind Dir (°)", "Wind Dir", "Wave Height (m)", "Wave Dir (°)", "Wave Dir", "Status", "Wind Data", "Wave Data"];
  header(s4, 1, HCOLS);
  const idx = new Map(inp.readings.map((r) => [`${r.pointId}|${r.time}`, r]));
  const hourDays = inp.badOnly ? days.filter((d) => d.res?.status === "BAD") : days;
  for (const { date, res } of hourDays) {
    if (!res) continue;
    for (const h of inp.hours) {
      for (const p of inp.points) {
        const r = idx.get(`${p.id}|${date}T${pad(h)}`);
        const hs = classify(r ? [r] : [], [p.id], [h], inp.rules);
        const row = s4.addRow([
          utcDate(date), pad(h), p.name, p.lat, p.lon,
          r1(r?.sustainedKn), r1(r?.gustKn), r?.windDir ?? null, compass(r?.windDir), r2(r?.waveM), r?.waveDir ?? null, compass(r?.waveDir),
          statusLabel(hs), r?.sustainedKn != null ? DATA_TYPE_LABEL[r.windType] : "", r?.waveType ? DATA_TYPE_LABEL[r.waveType] : "",
        ]);
        paintStatus(row, hs.status, 13, HCOLS.length);
      }
    }
  }
  s4.getColumn(1).numFmt = "dd mmm yyyy";
  [6, 7].forEach((c) => (s4.getColumn(c).numFmt = "0.0"));
  s4.getColumn(10).numFmt = "0.00";
  HCOLS.forEach((h, i) => (s4.getColumn(i + 1).width = Math.max(10, h.length + 2)));
  s4.getColumn(3).width = 30;
  s4.getColumn(13).width = 18;
  table(s4, 1, HCOLS.length);

  // 5. Location comparison: each point classified on its own, per day.
  const s5 = wb.addWorksheet("Location Summary");
  const LCOLS = ["Location", "Lat", "Lon", "Days analysed", "Bad days", "Good days", "Partial", "Unavailable", "% Bad", "Max wind (kn)", "Max wind date", "Max gust (kn)", "Max wave (m)", "Max wave date", "Classification"];
  header(s5, 1, LCOLS);
  for (const p of inp.points) {
    const pd = classifyDays(inp.readings, inp.dates, [p.id], inp.hours, inp.rules, inp.lastDataDay);
    const ps = periodStats(pd);
    const single = inp.dates.length === 1 ? pd[0].res : null;
    const cls = single ? statusLabel(single) : ps.bad ? `BAD on ${ps.bad} day${ps.bad > 1 ? "s" : ""}` : ps.analysed ? "No BAD days" : "No data";
    const row = s5.addRow([
      p.name, p.lat, p.lon, ps.analysed, ps.bad, ps.good, ps.partial, ps.unavailable, ps.pctBad == null ? null : ps.pctBad / 100,
      r1(ps.maxWind?.value), ps.maxWind ? utcDate(ps.maxWind.date) : null, r1(ps.maxGust?.value), r2(ps.maxWave?.value), ps.maxWave ? utcDate(ps.maxWave.date) : null, cls,
    ]);
    paintStatus(row, single ? single.status : ps.bad ? "BAD" : ps.analysed - ps.unavailable ? (ps.partial ? "PARTIAL" : "GOOD") : "UNAVAILABLE", 15, LCOLS.length);
  }
  s5.getColumn(9).numFmt = "0%";
  [10, 12].forEach((c) => (s5.getColumn(c).numFmt = "0.0"));
  s5.getColumn(13).numFmt = "0.00";
  [11, 14].forEach((c) => (s5.getColumn(c).numFmt = "dd mmm yyyy"));
  widths(s5, 10);
  table(s5, 1, LCOLS.length);

  return wb;
}

export function reportFileName(scope: string, from: string, to: string): string {
  const month = (ym: string) => new Date(ym + "-01T00:00:00Z").toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
  const base = "Farasan_Weather_Report_";
  if (scope === "month") return `${base}${month(from.slice(0, 7))}_${from.slice(0, 4)}.xlsx`;
  if (scope === "year") return `${base}${from.slice(0, 4)}.xlsx`;
  if (from === to) return `${base}${from}.xlsx`;
  return `${base}${scope === "bad" ? "BAD_days_" : ""}${from}_to_${to}.xlsx`;
}
