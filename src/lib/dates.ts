// Calendar dates as "YYYY-MM-DD" strings; arithmetic in UTC so DST/offsets never shift a day.
export const todayIn = (tz: string, now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(now);
export const hourIn = (tz: string, now = new Date()) =>
  Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(now));

/** Date of the next sailing window: today until the window ends, then tomorrow. */
export const nextWindowDate = (tz: string, windowEndHour: number, now = new Date()) =>
  hourIn(tz, now) >= windowEndHour ? addDays(todayIn(tz, now), 1) : todayIn(tz, now);

export function addDays(date: string, n: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export const monthStart = (ym: string) => `${ym}-01`;
export const monthEnd = (ym: string) => addDays(`${nextMonth(ym)}-01`, -1);
export function nextMonth(ym: string, n = 1): string {
  const [y, m] = ym.split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

export const weekday = (date: string) =>
  new Date(date + "T00:00:00Z").toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
export const longDate = (date: string) =>
  new Date(date + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
