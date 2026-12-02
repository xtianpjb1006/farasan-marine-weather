import { classify, DEFAULT_RULES as R, hourRanges, windowHours, type Reading } from "./classify";

const H = windowHours(R); // 6..12
const P = ["a", "b"];

function r(pointId: string, hour: number, sustainedKn: number | null, extra: Partial<Reading> = {}): Reading {
  return {
    pointId,
    time: `2026-08-02T${String(hour).padStart(2, "0")}:00`,
    sustainedKn,
    gustKn: null,
    windDir: 0,
    waveM: 0.3,
    waveDir: 0,
    windType: "past-forecast",
    waveType: "past-forecast",
    ...extra,
  };
}
/** Full grid for both points, every value = kn, with overrides. */
const grid = (kn: number, over: Reading[] = []) => {
  const base = P.flatMap((p) => H.map((h) => r(p, h, kn)));
  const key = (x: Reading) => x.pointId + x.time;
  const o = new Map(over.map((x) => [key(x), x]));
  return base.map((x) => o.get(key(x)) ?? x);
};
const day = (rs: Reading[]) => classify(rs, P, H, R);

describe("wind threshold (owner test cases)", () => {
  test("19 kn → GOOD", () => expect(day(grid(19)).status).toBe("GOOD"));
  test("19.9 kn → GOOD", () => expect(day(grid(19.9)).status).toBe("GOOD"));
  test("20 kn → BAD", () => expect(day(grid(10, [r("b", 9, 20)])).status).toBe("BAD"));
  test("21 kn → BAD", () => expect(day(grid(10, [r("a", 7, 21)])).status).toBe("BAD"));
});

describe("gusts count (owner decision)", () => {
  test("gust 20 with sustained 15 → BAD, trigger gust", () => {
    const res = day(grid(10, [r("a", 8, 15, { gustKn: 20 })]));
    expect(res.status).toBe("BAD");
    expect(res.trigger).toBe("gust");
  });
  test("sustained and gust both over → trigger both", () => {
    expect(day(grid(10, [r("a", 8, 21, { gustKn: 26 })])).trigger).toBe("both");
  });
  test("gust 19.9 → GOOD", () => expect(day(grid(10, [r("a", 8, 15, { gustKn: 19.9 })])).status).toBe("GOOD"));
  test("missing gust alone does not make PARTIAL", () => expect(day(grid(10)).status).toBe("GOOD"));
});

describe("missing data", () => {
  test("no data at all → UNAVAILABLE", () => expect(day([]).status).toBe("UNAVAILABLE"));
  test("all wind null → UNAVAILABLE", () => expect(day(grid(10).map((x) => ({ ...x, sustainedKn: null }))).status).toBe("UNAVAILABLE"));
  test("one point missing, rest below → PARTIAL", () => {
    const res = day(grid(10).filter((x) => x.pointId === "a"));
    expect(res.status).toBe("PARTIAL");
    expect(res.missingSlots).toBe(7);
  });
  test("one hour missing → PARTIAL", () => expect(day(grid(10).filter((x) => !(x.pointId === "b" && x.time.endsWith("12:00")))).status).toBe("PARTIAL"));
  test("some missing but one ≥ 20 → BAD (danger confirmed)", () => {
    expect(day(grid(10, [r("a", 9, 22)]).filter((x) => x.pointId === "a")).status).toBe("BAD");
  });
});

describe("waves are separate", () => {
  test("wave missing → wind decides", () => expect(day(grid(10).map((x) => ({ ...x, waveM: null, waveType: null }))).status).toBe("GOOD"));
  test("wave 0.6 → warning, status unchanged", () => {
    const res = day(grid(10, [r("a", 10, 10, { waveM: 0.6 })]));
    expect(res.waveWarning).toBe(true);
    expect(res.status).toBe("GOOD");
  });
  test("wave 0.59 → no warning", () => expect(day(grid(10, [r("a", 10, 10, { waveM: 0.59 })])).waveWarning).toBe(false));
});

describe("window 06:00–12:00 inclusive", () => {
  test("05:00 and 13:00 readings ignored", () => {
    const res = day([...grid(10), r("a", 5, 30), r("a", 13, 30, { gustKn: 40 })]);
    expect(res.status).toBe("GOOD");
    expect(res.maxSustained?.value).toBe(10);
  });
  test("06:00 and 12:00 count", () => {
    expect(day(grid(10, [r("a", 6, 20)])).status).toBe("BAD");
    expect(day(grid(10, [r("a", 12, 20)])).status).toBe("BAD");
  });
  test("7 hourly slots per point", () => expect(H).toEqual([6, 7, 8, 9, 10, 11, 12]));
});

describe("details", () => {
  const res = day(grid(10, [r("a", 8, 22), r("b", 9, 24), r("a", 10, 21), r("b", 11, 12, { waveM: 1.1 })]));
  test("peak wind with time and point", () => expect(res.maxSustained).toEqual({ value: 24, time: "2026-08-02T09:00", pointId: "b" }));
  test("affected hours and points", () => {
    expect(res.affectedHours).toEqual(["08:00", "09:00", "10:00"]);
    expect(res.affectedPointIds).toEqual(["a", "b"]);
  });
  test("hour ranges", () => {
    expect(hourRanges(res.affectedHours)).toBe("08:00–10:00");
    expect(hourRanges(["06:00", "08:00", "09:00", "12:00"])).toBe("06:00, 08:00–09:00, 12:00");
  });
  test("max wave", () => expect(res.maxWave?.value).toBe(1.1));
  test("same function classifies one point across the window", () => expect(classify(grid(10, [r("b", 9, 24)]), ["a"], H, R).status).toBe("GOOD"));
  test("same function classifies one hour across points", () => expect(classify(grid(10, [r("b", 9, 24)]), P, [9], R).status).toBe("BAD"));
  test("threshold from settings is honoured", () => expect(classify(grid(19), P, H, { ...R, windThresholdKn: 18 }).status).toBe("BAD"));
});
