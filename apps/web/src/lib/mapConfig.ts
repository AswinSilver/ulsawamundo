import L from 'leaflet';

type MapEnv = { VITE_TILE_URL?: string; VITE_TILE_ATTRIBUTION?: string };
const env: MapEnv = (import.meta as unknown as { env?: MapEnv }).env ?? {};

// Default: OpenStreetMap standard tiles. Deployments with heavy traffic can point
// VITE_TILE_URL at their own tile server (or a commercial provider) without touching
// component code. See apps/web/.env.example.
export const TILE_URL =
  (env.VITE_TILE_URL || '').trim() || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

export const TILE_ATTRIBUTION =
  (env.VITE_TILE_ATTRIBUTION || '').trim() ||
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';

/** Geographic centre of Kerala [latitude, longitude] when a map has no pin to frame yet. */
export const KERALA_CENTER: [number, number] = [10.45, 76.25];

/** Bounding box of Kerala [south-west, north-east], used for the district map. */
export const KERALA_BOUNDS = L.latLngBounds([8.2, 74.7], [12.9, 77.6]);

/** Shared Leaflet base map: one tile source, attribution and scroll-wheel policy. */
export function createLeafletMap(
  element: HTMLElement,
  center: [number, number],
  zoom: number,
  options: L.MapOptions = {},
): L.Map {
  const map = L.map(element, {
    center,
    zoom,
    scrollWheelZoom: false,
    zoomControl: true,
    attributionControl: true,
    ...options,
  });
  map.attributionControl.setPrefix(false);
  L.tileLayer(TILE_URL, { subdomains: 'abc', maxZoom: 19, attribution: TILE_ATTRIBUTION }).addTo(map);
  return map;
}
