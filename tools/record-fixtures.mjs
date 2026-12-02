// Records real Open-Meteo responses (2 points) used as unit-test fixtures.
// Run: node tools/record-fixtures.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import dns from "node:dns";
dns.setDefaultResultOrder("ipv4first"); // IPv6 resets on this network

const dir = new URL("../src/lib/__fixtures__/", import.meta.url);
mkdirSync(dir, { recursive: true });
const loc = "latitude=16.75,17.0&longitude=42.0,41.5&timezone=Asia%2FRiyadh";
const W = "hourly=wind_speed_10m,wind_gusts_10m,wind_direction_10m&wind_speed_unit=kn";
const V = "hourly=wave_height,wave_direction";
const urls = {
  "wind-ifs-2026-08-02": `https://archive-api.open-meteo.com/v1/archive?models=ecmwf_ifs&${loc}&${W}&start_date=2026-08-02&end_date=2026-08-02`,
  "wave-mf-2026-08-02": `https://marine-api.open-meteo.com/v1/marine?${loc}&${V}&start_date=2026-08-02&end_date=2026-08-02`,
  "wind-era5-2015-08-02": `https://archive-api.open-meteo.com/v1/archive?models=era5&${loc}&${W}&start_date=2015-08-02&end_date=2015-08-02`,
  "wave-era5-2015-08-02": `https://marine-api.open-meteo.com/v1/marine?models=era5_ocean&${loc}&${V}&start_date=2015-08-02&end_date=2015-08-02`,
};
for (const [name, u] of Object.entries(urls)) {
  const r = await fetch(u);
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status} ${await r.text()}`);
  writeFileSync(new URL(`${name}.json`, dir), JSON.stringify(await r.json()));
  console.log("saved", name);
}
