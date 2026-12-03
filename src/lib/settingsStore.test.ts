import { DEFAULT_SETTINGS as D, migrateV1, pointProblem, sanitizeSettings } from "./settingsStore";

test("default threshold is 19 kn; v1's saved 20 becomes 19, other choices kept", () => {
  expect(D.windThresholdKn).toBe(19);
  expect(migrateV1({ ...D, windThresholdKn: 20, theme: "dark" })).toMatchObject({ windThresholdKn: 19, theme: "dark" });
  expect(migrateV1({ ...D, windThresholdKn: 22 }).windThresholdKn).toBe(22);
});

test("garbage → defaults", () => {
  expect(sanitizeSettings(null)).toEqual(D);
  expect(sanitizeSettings("x")).toEqual(D);
  expect(sanitizeSettings({ windThresholdKn: "20", waveThresholdM: -1, refreshMinutes: 2, timezone: "Mars/Base" })).toEqual(D);
});

test("valid values kept", () => {
  const s = sanitizeSettings({ ...D, windThresholdKn: 18, waveThresholdM: 1.2, windowStartHour: 5, windowEndHour: 14, timezone: "UTC", refreshMinutes: 60 });
  expect(s).toMatchObject({ windThresholdKn: 18, waveThresholdM: 1.2, windowStartHour: 5, windowEndHour: 14, timezone: "UTC", refreshMinutes: 60 });
});

test("window start after end → default window", () => {
  expect(sanitizeSettings({ ...D, windowStartHour: 13, windowEndHour: 6 })).toMatchObject({ windowStartHour: 6, windowEndHour: 12 });
  expect(sanitizeSettings({ ...D, windowStartHour: 6.5 }).windowStartHour).toBe(6);
});

test("bad points dropped, duplicates dropped, never zero enabled", () => {
  const ok = { id: "x", name: "Test", lat: 16.8, lon: 42.1, enabled: true };
  const s = sanitizeSettings({ ...D, points: [ok, { ...ok }, { id: "y", name: "Swapped", lat: 42.1, lon: 16.8 }, { id: "z", name: "" , lat: 16, lon: 42 }] });
  expect(s.points).toEqual([ok]);
  expect(sanitizeSettings({ ...D, points: [{ ...ok, enabled: false }] }).points).toEqual(D.points);
  expect(sanitizeSettings({ ...D, points: [] }).points).toEqual(D.points);
});

test("theme: valid kept, anything else → system", () => {
  expect(sanitizeSettings({ ...D, theme: "dark" }).theme).toBe("dark");
  expect(sanitizeSettings({ ...D, theme: "purple" }).theme).toBe("system");
  expect(sanitizeSettings({}).theme).toBe("system");
});

test("point problems are explained", () => {
  expect(pointProblem({ name: "A", lat: 16.7, lon: 42 })).toBeNull();
  expect(pointProblem({ name: "", lat: 16.7, lon: 42 })).toMatch(/Name/);
  expect(pointProblem({ name: "A", lat: 42, lon: 16.7 })).toMatch(/swapped/);
  expect(pointProblem({ name: "A", lat: NaN, lon: 42 })).toMatch(/numbers/);
});
