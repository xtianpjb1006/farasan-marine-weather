import { useCallback, useEffect, useRef, useState } from "react";
import { loadRange, type LoadResult } from "../lib/weather";
import { idbCache } from "../lib/idbCache";
import { enabledPoints, useSettings } from "./settings";
import { todayIn } from "../lib/dates";

export const cache = idbCache(); // shared with the Excel export
const RETRY_MS = 60_000; // after a failed refresh, try again sooner than the normal interval

export interface WeatherState {
  result: LoadResult | null;
  loading: boolean;
  progress: { done: number; total: number } | null; // while downloading (multi-month ranges)
  lastAttempt: number | null;
  refresh: () => void;
}

/** Readings for [from, to]; shows cached data first, then refreshes, then every refreshMinutes while open. */
export function useWeather(from: string, to: string): WeatherState {
  const s = useSettings();
  const [result, setResult] = useState<LoadResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [lastAttempt, setLastAttempt] = useState<number | null>(null);
  const seq = useRef(0);
  const retry = useRef<ReturnType<typeof setTimeout>>(undefined);
  const points = enabledPoints(s);
  const maxAgeMs = s.refreshMinutes * 60_000;

  const run = useCallback(
    async (cacheFirst: boolean) => {
      const id = ++seq.current;
      clearTimeout(retry.current);
      setLoading(true);
      const opts = { tz: s.timezone, today: todayIn(s.timezone), cache };
      if (cacheFirst) {
        const cached = await loadRange(points, from, to, { ...opts, maxAgeMs: Infinity, cacheOnly: true });
        if (id === seq.current && cached.readings.length) setResult(cached);
      }
      const fresh = await loadRange(points, from, to, {
        ...opts, maxAgeMs,
        onProgress: (done, total) => id === seq.current && total > 2 && setProgress(done < total ? { done, total } : null),
      });
      if (id !== seq.current) return;
      setResult(fresh);
      setProgress(null);
      setLastAttempt(Date.now());
      setLoading(false);
      if (fresh.errors.length) retry.current = setTimeout(() => run(false), RETRY_MS);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [from, to, s.timezone, maxAgeMs, JSON.stringify(points)],
  );

  useEffect(() => {
    run(true);
    const t = setInterval(() => run(false), maxAgeMs);
    const onVisible = () => document.visibilityState === "visible" && run(false); // phone resumes the tab
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(t);
      clearTimeout(retry.current);
      seq.current++; // ignore results of in-flight loads after unmount
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [run, maxAgeMs]);

  return { result, loading, progress, lastAttempt, refresh: () => run(false) };
}
