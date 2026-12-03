# Farasan Marine Weather

A single-page web app that answers one question before a trip around the Farasan Islands
(Jazan, Saudi Arabia): **will the wind reach 20 knots anywhere in the archipelago between
06:00 and 12:00?**

It shows a GOOD / BAD verdict for the sailing window, a 7-day forecast, a map of 15 monitoring
points, a calendar and table of past days, a daily log, and a colour-coded Excel report.

**Open it:** https://xtianpjb1006.github.io/farasan-marine-weather/ (works on phone and PC), or
build it and double-click `dist/index.html`. It needs internet for weather data and map tiles.

## The rule (one function, used everywhere)

All screens and the Excel export call the same classifier (`src/lib/classify.ts`), so no two
views can disagree.

| | |
|---|---|
| **BAD hour** | sustained wind ≥ 20 kn at any monitored point in that hour (gusts are shown but not counted) |
| **BAD** | more than half of the 06:00–12:00 hours are BAD (e.g. 4 BAD + 3 GOOD) |
| **GOOD** | every point has data and BAD hours are not more than half (e.g. 2 BAD + 5 GOOD) |
| **PARTIAL DATA** | not BAD, but some point-hours have no data — GOOD can't be confirmed |
| **DATA UNAVAILABLE** | the source has no wind data for the window |
| **Wave warning** | separate amber warning at ≥ 0.6 m significant wave height; never changes GOOD/BAD |

Window: 06:00–12:00 Asia/Riyadh, both ends included (7 hourly readings). Thresholds, window,
timezone, refresh interval and monitoring points are editable in **Settings**.

If a download fails, the affected days are shown as **NOT LOADED** and left out of every count —
a network failure is never reported as "data unavailable" or guessed as GOOD. Excel export
refuses to run until the data is complete.

## What the data is — and isn't

All values come from [Open-Meteo](https://open-meteo.com/) and are **model data, not
measurements**. There are no real station or vessel observations behind this app.

| Date | Wind | Waves | Label |
|---|---|---|---|
| Today and next days | Open-Meteo forecast | Open-Meteo Marine forecast | Forecast |
| 2017-01-01 → yesterday | ECMWF IFS 9 km archive | Météo-France 8 km (from 2021-10-01) | Past forecast |
| Before that | ERA5 reanalysis (0.25°) | ERA5-Ocean (0.5°) | Reanalysis |

Model data can understate peak winds and gusts, most of all reanalysis. Every value in the app is
labelled with its type. How these sources were chosen, with real API responses, is in
[`docs/DATA_PROBE.md`](docs/DATA_PROBE.md).

**Monitoring points:** a 0.25° grid (15 points) over the bounding box of the Farasan governorate
boundary in OpenStreetMap (relation 12430369), so each point falls in a distinct model cell.

## Things to know

- **Settings are per device.** There is no server or login; your phone and PC keep their own
  settings and their own saved data.
- **Updates only while open.** There is no background job. The app refreshes when opened, every
  30 minutes while open (configurable), and when you return to the tab. After a failed refresh it
  retries every minute.
- **Hour by hour runs to 23:00.** Today, tomorrow and the 7-day forecast also show 13:00–23:00 for
  information; those hours never change the day's verdict.
- **Free tier.** Open-Meteo's free API is for non-commercial use and needs no key. A full year of
  history is about 24 requests.

## Develop

Requires Node 20+.

```bash
npm install
npm run dev          # local dev server
npm test             # unit tests (classifier, data layer, stats, summary, Excel, settings)
npm run build        # type-check + single self-contained dist/index.html
```

Live checks against the real API (skipped by default):

```bash
LIVE=1 npx vitest run weather.live excel.live
```

On networks where IPv6 resets connections, add `NODE_OPTIONS=--dns-result-order=ipv4first`.

`tools/` holds dev-only helpers: fixture recorder, a phone-width frame for screenshots, and the
responsive and accessibility audits (run in a Playwright browser against `npm run preview`).

Pushing to `main` builds, tests and publishes to GitHub Pages (`.github/workflows/pages.yml`).

## Stack

React + TypeScript, Recharts (charts), Leaflet + OpenStreetMap (map), ExcelJS (reports), bundled
into one HTML file with Vite and `vite-plugin-singlefile`. No backend.

## Credits

- Weather data: [Open-Meteo.com](https://open-meteo.com/), licensed
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (includes ECMWF, Météo-France and
  Copernicus ERA5 data).
- Map: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
