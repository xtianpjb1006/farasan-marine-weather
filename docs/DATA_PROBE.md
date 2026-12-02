# Data probe — Open-Meteo for the Farasan Islands

Run 2026-12-02 ~11:10 Asia/Riyadh, live calls, IPv4 (this network resets IPv6).
Task 1 of `.design/farasan-marine-weather/TASKS.md`. Everything below is from real
responses; nothing estimated.

## Monitoring area (verified)

OpenStreetMap relation **12430369** — administrative boundary "Farasan, Jazan Province"
(Farasan governorate). Bounding box **16.4088–17.1094 °N, 41.4029–42.4988 °E**.
Its geometry is a MultiPolygon of **135 island outlines** (land only, 12,811 vertices),
so it can't be used as a sea mask. The monitoring area is that bounding box: the
islands plus the water between and around them.

## What each API returns (probe point 16.75 °N 41.95 °E)

| Need | Endpoint / model | Grid cell returned | Coverage found | Notes |
|---|---|---|---|---|
| Forecast wind + gust + dir | `api.open-meteo.com/v1/forecast` (best_match) | 16.8366, 41.9426 (~9 km) | now → +7 days, 0 nulls / 168 h | `wind_speed_unit=kn` returns knots directly (unit `kn`) — no conversion needed |
| Forecast waves + dir | `marine-api.open-meteo.com/v1/marine` (best_match) | 16.7917, 41.9583 (~8 km) | now → +7 days, 0 nulls | `past_days=92` also full (0 / 2232 nulls) |
| Past wind + gust + dir | `archive-api.open-meteo.com/v1/archive` `models=ecmwf_ifs` | 16.8366, 41.9426 — **same cell as forecast** | **2017-01-01 → yesterday** (Nov 25–Dec 1: 0 nulls) | Default `best_match` = this model from 2017; identical values to `historical-forecast-api` (Nov 25 06:00–08:00: 7.5, 7.1, 6.2 kn in both) |
| Past wind before 2017 | archive `models=era5` | 16.75, 42.00 (0.25°) | 2010-08-01 full; gusts present | ERA5 lags: last value 2026-11-27 02:00 (≈5 days) — irrelevant, IFS covers recent days |
| Past waves | marine `best_match` (= `meteofrance_wave`, identical values) | 16.7917, 41.9583 | **2021-10-01 → today** | 2021-08-01: all null |
| Past waves before 2021-10 | marine `models=era5_ocean` | 17.00, 42.00 (**0.5°**) | 2015, 2020, 2021 full | Lags ≈5 days (last 2026-11-27 02:00). Coarse. |
| Not usable | `era5_land` (null over sea), `ecmwf_wam025` (null), `ecmwf_wam` (2026 only), `ncep_gfswave025` (0.0 m — land-masked here), `ecmwf_ifs_analysis_long_window` (no gusts) | | | |

## Consequence for data-type labels (corrects the brief)

The brief assumed reanalysis for all history with a ~5-day lag filled by past forecasts.
Reality is simpler:

| Date | Wind source | Wave source | Label |
|---|---|---|---|
| Today and future | Forecast (best_match) | Marine forecast | **Forecast** |
| 2017-01-01 → yesterday | Archive `ecmwf_ifs` (9 km) | Marine best_match (8 km) from 2021-10-01, else ERA5-Ocean | **Past forecast** (wind); waves before 2021-10 tagged **Reanalysis** |
| Before 2017-01-01 | Archive `era5` (0.25°) | ERA5-Ocean (0.5°) | **Reanalysis** |

No lag gap exists for wind. All of it is **model data, not measurements** — the
"may understate peaks" caveat applies to every past label, strongest for Reanalysis.

## Grid survey (bbox, two lattices)

| Lattice | Points | All have wave data | Distinct forecast/IFS cells | Distinct ERA5 cells | Max km to nearest island |
|---|---|---|---|---|---|
| **0.25° (ERA5 cell centres)** | **15** | yes | **15** | **15** | 39.0 |
| 0.125° | 45 | yes | 39 | 17 | 39.0 |

Elevation at all 45 lattice points is 0–25 m (all sea or low island). Raw survey:
scratchpad `lattice.json` (not kept).

## Proposed points (0.25° lattice) — pending owner approval

| # | Name | Lat °N | Lon °E | Forecast cell | km to nearest island |
|---|---|---|---|---|---|
| 1 | North-West outer | 17.00 | 41.50 | 16.977, 41.505 | 11.1 |
| 2 | North-West | 17.00 | 41.75 | 16.977, 41.764 | 4.2 |
| 3 | North | 17.00 | 42.00 | 16.907, 41.897 | 4.1 |
| 4 | North-East | 17.00 | 42.25 | 16.977, 42.282 | 22.1 |
| 5 | North-East outer (Jazan side) | 17.00 | 42.50 | 17.047, 42.582 | 39.0 |
| 6 | West outer | 16.75 | 41.50 | 16.766, 41.472 | 0.4 |
| 7 | West | 16.75 | 41.75 | 16.837, 41.856 | 1.5 |
| 8 | Central (Farasan town) | 16.75 | 42.00 | 16.766, 42.075 | 0.3 |
| 9 | East (Jazan–Farasan route) | 16.75 | 42.25 | 16.766, 42.247 | 2.3 |
| 10 | East outer (Jazan side) | 16.75 | 42.50 | 16.766, 42.505 | 23.6 |
| 11 | South-West outer | 16.50 | 41.50 | 16.485, 41.486 | 18.2 |
| 12 | South-West | 16.50 | 41.75 | 16.485, 41.743 | 4.7 |
| 13 | South | 16.50 | 42.00 | 16.485, 42.000 | 5.6 |
| 14 | South-East | 16.50 | 42.25 | 16.485, 42.257 | 1.3 |
| 15 | South-East outer | 16.50 | 42.50 | 16.485, 42.514 | 8.8 |

Names are compass sectors only, editable in Settings. The forecast cell is where
Open-Meteo actually samples; e.g. #3 snaps to 16.907, 41.897 (NW of its nominal point).

## API load estimate

15 points, one multi-coordinate request per API: a refresh = 2 requests (wind + marine).
A full year of history ≈ 15 locations × 2 APIs × ~26 two-week blocks ≈ 780 weighted
calls — within the 10,000/day free limit. The 45-point lattice would triple this.
