// Default monitoring points: 0.25° lattice over the bounding box of OSM relation
// 12430369 (Farasan governorate). Approved 2026-12-02; derivation in docs/DATA_PROBE.md.
export interface MonitoringPoint {
  id: string;
  name: string;
  lat: number;
  lon: number;
  enabled: boolean;
}

const p = (id: string, name: string, lat: number, lon: number): MonitoringPoint => ({ id, name, lat, lon, enabled: true });

export const DEFAULT_POINTS: MonitoringPoint[] = [
  p("p01", "North-West outer", 17.0, 41.5),
  p("p02", "North-West", 17.0, 41.75),
  p("p03", "North", 17.0, 42.0),
  p("p04", "North-East", 17.0, 42.25),
  p("p05", "North-East outer (Jazan side)", 17.0, 42.5),
  p("p06", "West outer", 16.75, 41.5),
  p("p07", "West", 16.75, 41.75),
  p("p08", "Central (Farasan town)", 16.75, 42.0),
  p("p09", "East (Jazan–Farasan route)", 16.75, 42.25),
  p("p10", "East outer (Jazan side)", 16.75, 42.5),
  p("p11", "South-West outer", 16.5, 41.5),
  p("p12", "South-West", 16.5, 41.75),
  p("p13", "South", 16.5, 42.0),
  p("p14", "South-East", 16.5, 42.25),
  p("p15", "South-East outer", 16.5, 42.5),
];
