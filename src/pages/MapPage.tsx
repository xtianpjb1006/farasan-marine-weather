import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { classify, windowHours, type Reading } from "../lib/classify";
import { DATA_TYPE_LABEL, STATUS_HEADLINE, STATUS_WORD, compass, hhmm, kn, m } from "../lib/format";
import { addDays, longDate, nextWindowDate, todayIn, weekday } from "../lib/dates";
import { enabledPoints, useSettings, type Settings } from "../state/settings";
import { useWeather } from "../state/useWeather";
import { StatusBar } from "../components/StatusBar";
import { NotLoaded, StatusChip, WaveBadge } from "../components/ui";
import { PointTable } from "../components/PointTable";
import { href } from "../router";

// Letter on each pin so status is not colour-only (B/G/P/–).
const PIN_CODE: Record<string, string> = { BAD: "B", GOOD: "G", PARTIAL: "P", UNAVAILABLE: "–" };
const pad = (h: number) => `${String(h).padStart(2, "0")}:00`;
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function MapPage({ query }: { query: URLSearchParams }) {
  const s = useSettings();
  const today = todayIn(s.timezone);
  const q = query.get("day");
  const date = q && /^\d{4}-\d{2}-\d{2}$/.test(q) && q <= addDays(today, 15) ? q : nextWindowDate(s.timezone, s.windowEndHour);
  const w = useWeather(date, date);
  const points = enabledPoints(s);
  const hours = windowHours(s);
  const rs = w.result?.readings.filter((r) => r.time.startsWith(date)) ?? [];
  const res = classify(rs, points.map((p) => p.id), hours, s);
  const withData = new Set(rs.filter((r) => r.sustainedKn != null).map((r) => r.pointId)).size;
  const windowLabel = `${pad(s.windowStartHour)}–${pad(s.windowEndHour)}`;

  if (w.result?.failedDates.includes(date))
    return (
      <div className="page page-map">
        <StatusBar w={w} pointsWithData={0} pointsTotal={points.length} />
        <NotLoaded date={date} w={w} />
      </div>
    );

  return (
    <div className="page page-map">
      <StatusBar w={w} pointsWithData={withData} pointsTotal={points.length} />
      <section className="card map-head" aria-label="Area verdict">
        <div className="map-head-row">
          <StatusChip status={res.status} size="md" />
          <div>
            <p className="map-head-title">Farasan area · {weekday(date)}, {longDate(date)} · {windowLabel}</p>
            <p className="map-head-sub">{STATUS_HEADLINE[res.status]}{res.status === "BAD" && ` — ${res.affectedPointIds.length} of ${points.length} points`}</p>
          </div>
        </div>
        <div className="map-controls">
          <a className="seg" aria-current={(date === today) ? "true" : undefined} href={href("/map", { day: today })}>Today</a>
          <a className="seg" aria-current={(date === addDays(today, 1)) ? "true" : undefined} href={href("/map", { day: addDays(today, 1) })}>Tomorrow</a>
          <label className="date-field">
            <span className="sr-only">Date</span>
            <input type="date" value={date} max={addDays(today, 15)} min="1950-01-01" onChange={(e) => e.target.value && (location.hash = href("/map", { day: e.target.value }))} />
          </label>
        </div>
        <WaveBadge maxWave={res.maxWave?.value ?? null} threshold={s.waveThresholdM} />
      </section>

      <MonitoringMap readings={rs} s={s} hours={hours} date={date} />
      <p className="map-legend">
        Pins show each point's peak sustained wind (kn) in the window. <span className="legend legend-bad">BAD</span> = sustained wind ≥ {s.windThresholdKn} kn in more than half the window hours ·{" "}
        <span className="legend legend-good">GOOD</span> · <span className="legend legend-partial">PARTIAL</span> · <span className="legend legend-unavailable">NO DATA</span>
      </p>
      <PointTable readings={rs} points={points} hours={hours} windowLabel={windowLabel} />
    </div>
  );
}

function MonitoringMap({ readings, s, hours, date }: { readings: Reading[]; s: Settings; hours: number[]; date: string }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const points = enabledPoints(s);

  useEffect(() => {
    if (!el.current || map.current) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches; // Leaflet ignores this setting itself
    map.current = L.map(el.current, { scrollWheelZoom: false, attributionControl: true, zoomSnap: 0.25, zoomAnimation: !still, fadeAnimation: !still, markerZoomAnimation: !still });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 13,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    // Leaflet computes the view from the box size; refit whenever the box resizes (layout, rotation, address bar).
    const fit = () => {
      map.current?.invalidateSize();
      map.current?.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lon])), { padding: [28, 28] });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const g = layer.current;
    if (!g) return;
    g.clearLayers();
    for (const p of points) {
      const r = classify(readings, [p.id], hours, s);
      const peak = readings.find((x) => x.pointId === p.id && x.time === r.maxSustained?.time);
      const peakWave = readings.find((x) => x.pointId === p.id && x.time === r.maxWave?.time);
      const label = r.maxSustained ? r.maxSustained.value.toFixed(0) : "–";
      const icon = L.divIcon({
        className: "",
        // 44×44 tap area around a 40×28 pin (touch target on the Ally and phone)
        html: `<div class="pin-hit"><div class="pin pin-${r.status.toLowerCase()}" title="${esc(p.name)}: ${STATUS_WORD[r.status]}"><span class="pin-code">${PIN_CODE[r.status]}</span>${label}</div></div>`,
        iconSize: [44, 44],
        iconAnchor: [22, 22],
      });
      const popup = `
        <div class="popup">
          <strong>${esc(p.name)}</strong>
          <div class="chip chip-${r.status.toLowerCase()} chip-sm">${STATUS_WORD[r.status]}</div>
          <dl>
            <dt>Max wind</dt><dd>${kn(r.maxSustained?.value)}${r.maxSustained ? ` at ${hhmm(r.maxSustained.time)}` : ""}</dd>
            <dt>Max gust</dt><dd>${kn(r.maxGust?.value)}${r.maxGust ? ` at ${hhmm(r.maxGust.time)}` : ""}</dd>
            <dt>Wind dir.</dt><dd>${compass(peak?.windDir)}</dd>
            <dt>Max wave</dt><dd>${m(r.maxWave?.value)}${r.waveWarning ? " ⚠" : ""}</dd>
            <dt>Wave dir.</dt><dd>${compass(peakWave?.waveDir)}</dd>
            <dt>Hours ≥ ${s.windThresholdKn} kn</dt><dd>${r.affectedHours.map((h) => h.slice(0, 2)).join(", ") || "—"}</dd>
            <dt>Data</dt><dd>${r.dataTypes.map((t) => DATA_TYPE_LABEL[t]).join(", ") || "—"}</dd>
          </dl>
          <div class="popup-foot">${p.lat.toFixed(2)}°N ${p.lon.toFixed(2)}°E · <a href="${href(`/day/${date}`)}">Day report</a></div>
        </div>`;
      L.marker([p.lat, p.lon], { icon, keyboard: true, title: `${p.name}: ${STATUS_WORD[r.status]}`, alt: `${p.name}: ${STATUS_WORD[r.status]}` })
        .bindPopup(popup, { maxWidth: 260 })
        .addTo(g);
    }
  }, [readings, s, hours, date, points]);

  return <div ref={el} className="map" role="region" aria-label="Monitoring map" />;
}