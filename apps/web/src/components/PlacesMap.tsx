import L from 'leaflet';
import 'leaflet.markercluster';
import { useEffect, useRef } from 'react';
import clsx from 'clsx';
import { useI18n } from '@/lib/i18n';
import { KERALA_CENTER, createLeafletMap } from '@/lib/mapConfig';
import { tokenColor } from '@/lib/tokens';
import { useTheme } from '@/lib/theme';

export interface MapPlace {
  id: string;
  slug: string;
  name: string;
  type: string;
  latitude: number;
  longitude: number;
  subtitle?: string | null;
  href?: string;
}

const ICON_TEMPLE =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 7 9h10l-5-7Z"/><path d="M5 9h14"/><path d="M7 9v11h10V9"/><path d="M10 20v-5a2 2 0 0 1 4 0v5"/></svg>';
const ICON_CHURCH =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v5"/><path d="M10 4h4"/><path d="M12 7 6 12v9h12v-9l-6-5Z"/><path d="M10 21v-5a2 2 0 0 1 4 0v5"/></svg>';
const ICON_PICKER =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4"/><path d="M12 18v4"/><path d="M2 12h4"/><path d="M18 12h4"/><circle cx="12" cy="12" r="4"/></svg>';

export function placeIcon(type: string, active?: boolean) {
  return L.divIcon({
    className: 'ul-marker',
    html: `<div class="ul-marker-pin ${type === 'church' ? 'church' : 'temple'}${active ? ' active' : ''}">${type === 'church' ? ICON_CHURCH : ICON_TEMPLE}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 30],
    popupAnchor: [0, -28],
  });
}

type MapT = (en: string, ml: string) => string;

function popupNode(place: MapPlace, t: MapT = (en) => en): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'ul-pop';
  const badge = document.createElement('div');
  badge.className = 'ul-pop-badge';
  badge.textContent = `${place.type === 'church' ? t('Church', 'പള്ളി') : t('Temple', 'ക്ഷേത്രം')}${place.subtitle ? `, ${place.subtitle}` : ''}`;
  const title = document.createElement('div');
  title.className = 'ul-pop-title';
  title.textContent = place.name;
  wrap.append(badge, title);
  if (place.href) {
    const a = document.createElement('a');
    a.className = 'ul-pop-link';
    a.href = place.href;
    a.textContent = t('View institution', 'സ്ഥാപനം കാണുക');
    wrap.append(a);
  }
  return wrap;
}

function boundaryStyle(el: HTMLElement): L.PathOptions {
  return {
    color: tokenColor('--scene-taluk-edge', el),
    weight: 1.6,
    opacity: 0.72,
    fillColor: tokenColor('--scene-rest-top', el),
    fillOpacity: 0.34,
    interactive: false,
  };
}

/** Leaflet map with clustered institution pins and an optional taluk boundary under them. */
export function ClusteredPlacesMap({
  places,
  className,
  height,
  fit = true,
  zoom = 7,
  center = KERALA_CENTER,
  activeSlug,
  onSelect,
  boundary = null,
  ariaLabel,
}: {
  places: MapPlace[];
  className?: string;
  height?: number | string;
  fit?: boolean;
  zoom?: number;
  center?: [number, number];
  activeSlug?: string | null;
  onSelect?: (place: MapPlace) => void;
  boundary?: GeoJSON.GeoJsonObject | null;
  ariaLabel?: string;
}) {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clusterRef = useRef<L.MarkerClusterGroup | null>(null);
  const boundaryRef = useRef<L.GeoJSON | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const { t } = useI18n();
  const { theme } = useTheme();
  const tRef = useRef(t);
  tRef.current = t;
  const centerLat = center[0];
  const centerLng = center[1];

  // init map once
  useEffect(() => {
    if (!elRef.current) return;
    const map = createLeafletMap(elRef.current, [centerLat, centerLng], zoom);
    mapRef.current = map;
    const boundaryLayer = L.geoJSON(undefined, {
      style: () => boundaryStyle(elRef.current as HTMLElement),
      interactive: false,
    }).addTo(map);
    boundaryRef.current = boundaryLayer;
    const cluster = L.markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 52,
      spiderfyOnMaxZoom: true,
      disableClusteringAtZoom: 16,
      iconCreateFunction: (c) => {
        const n = c.getChildCount();
        const size = n < 10 ? 36 : n < 100 ? 42 : 48;
        return L.divIcon({
          className: 'ul-marker',
          html: `<div class="ul-cluster" style="width:${size}px;height:${size}px"><span>${n}</span></div>`,
          iconSize: L.point(size, size),
        });
      },
    });
    cluster.addTo(map);
    clusterRef.current = cluster;
    return () => {
      map.remove();
      mapRef.current = null;
      clusterRef.current = null;
      boundaryRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // draw the taluk boundary under the pins; frame the boundary when there are no pins
  useEffect(() => {
    const map = mapRef.current;
    const layer = boundaryRef.current;
    const el = elRef.current;
    if (!map || !layer || !el) return;
    layer.clearLayers();
    if (boundary) {
      layer.addData(boundary);
      layer.setStyle(() => boundaryStyle(el));
    }
    const hasPlaces = places.some((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
    if (!hasPlaces) {
      const bounds = layer.getBounds();
      if (bounds.isValid()) {
        requestAnimationFrame(() => {
          map.invalidateSize();
          map.fitBounds(bounds.pad(0.06), { maxZoom: 12, animate: false });
        });
      }
    }
  }, [boundary, theme, places]);

  // sync markers
  useEffect(() => {
    const map = mapRef.current;
    const cluster = clusterRef.current;
    if (!map || !cluster) return;
    cluster.clearLayers();
    const valid = places.filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
    const markers: L.Marker[] = [];
    for (const p of valid) {
      const m = L.marker([p.latitude, p.longitude], { icon: placeIcon(p.type, p.slug === activeSlug), title: p.name });
      m.bindPopup(popupNode(p, tRef.current), { closeButton: true, maxWidth: 260 });
      if (onSelectRef.current) m.on('click', () => onSelectRef.current?.(p));
      markers.push(m);
    }
    cluster.addLayers(markers);
    if (valid.length === 1) {
      map.setView([valid[0]!.latitude, valid[0]!.longitude], Math.max(map.getZoom(), 13));
    } else if (fit && valid.length > 1) {
      const bounds = L.latLngBounds(valid.map((p) => [p.latitude, p.longitude] as [number, number]));
      map.fitBounds(bounds.pad(0.18), { maxZoom: 12, animate: false });
    } else if (fit && zoom) {
      // With a boundary drawn, that layer already framed the taluk.
      const boundaryBounds = boundaryRef.current?.getBounds();
      if (!boundaryBounds || !boundaryBounds.isValid()) map.setView([centerLat, centerLng], zoom, { animate: false });
    }
  }, [places, activeSlug, fit, zoom, centerLat, centerLng]);

  return (
    <div
      ref={elRef}
      className={clsx('z-0 w-full overflow-hidden bg-sunk', className)}
      style={height !== undefined ? { height } : undefined}
      role="application"
      aria-label={ariaLabel ?? t('Map of places of worship', 'ആരാധനാലയങ്ങളുടെ മാപ്പ്')}
    />
  );
}

/** Click-to-place / drag pin picker used in contribution forms. */
export function PinPickerMap({
  latitude,
  longitude,
  onChange,
  height = 340,
  center,
  className,
}: {
  latitude: number | null;
  longitude: number | null;
  onChange: (lat: number, lng: number) => void;
  height?: number;
  center?: [number, number] | null;
  className?: string;
}) {
  const { t } = useI18n();
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const coordsRef = useRef<{ lat: number | null; lng: number | null }>({ lat: latitude, lng: longitude });

  useEffect(() => {
    coordsRef.current = { lat: latitude, lng: longitude };
  }, [latitude, longitude]);

  useEffect(() => {
    if (!elRef.current) return;
    const hasPin = latitude !== null && longitude !== null;
    const start: [number, number] = hasPin
      ? [latitude as number, longitude as number]
      : center ?? KERALA_CENTER;
    const map = createLeafletMap(elRef.current, start, hasPin ? 13 : center ? 11 : 7);
    mapRef.current = map;
    map.on('click', (e: L.LeafletMouseEvent) => {
      onChangeRef.current(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    });
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (latitude === null || longitude === null) {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      return;
    }
    const latlng: [number, number] = [latitude, longitude];
    if (!markerRef.current) {
      const icon = L.divIcon({
        className: 'ul-marker',
        html: `<div class="ul-marker-pin active">${ICON_PICKER}</div>`,
        // The active pin uses the flame token so it stands out over OSM tiles in both themes.
        iconSize: [36, 36],
        iconAnchor: [18, 32],
      });
      const m = L.marker(latlng, { icon, draggable: true, autoPan: true });
      m.on('dragend', () => {
        const ll = m.getLatLng();
        onChangeRef.current(Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6)));
      });
      m.addTo(map);
      markerRef.current = m;
      map.setView(latlng, Math.max(map.getZoom(), 13));
    } else {
      markerRef.current.setLatLng(latlng);
      map.panTo(latlng, { animate: false });
    }
  }, [latitude, longitude]);

  return (
    <div
      ref={elRef}
      className={clsx('z-0 w-full overflow-hidden bg-sunk', className)}
      style={{ height }}
      role="application"
      aria-label={t('Pin picker map: click to place the location pin', 'പിൻ മാപ്പ്: സ്ഥാനം അടയാളപ്പെടുത്താൻ ക്ലിക്ക് ചെയ്യുക')}
    />
  );
}

/** Single institution with optional nearby pins. */
export function SinglePointMap({
  latitude,
  longitude,
  name,
  type,
  nearby = [],
  height = 320,
  href,
  className,
}: {
  latitude: number;
  longitude: number;
  name: string;
  type: string;
  nearby?: MapPlace[];
  height?: number;
  href?: string;
  className?: string;
}) {
  const elRef = useRef<HTMLDivElement>(null);
  const { t } = useI18n();
  const tRef = useRef(t);
  tRef.current = t;

  useEffect(() => {
    if (!elRef.current) return;
    const map = createLeafletMap(elRef.current, [latitude, longitude], 14);
    const main = L.marker([latitude, longitude], { icon: placeIcon(type, true), title: name, zIndexOffset: 500 });
    main.bindPopup(popupNode({ id: 'main', slug: '', name, type, latitude, longitude, href }, tRef.current));
    main.addTo(map);
    const bounds = L.latLngBounds([[latitude, longitude]]);
    for (const n of nearby) {
      if (!Number.isFinite(n.latitude) || !Number.isFinite(n.longitude)) continue;
      const m = L.marker([n.latitude, n.longitude], { icon: placeIcon(n.type), title: n.name });
      m.bindPopup(popupNode(n, tRef.current));
      m.addTo(map);
      bounds.extend([n.latitude, n.longitude]);
    }
    if (nearby.length) map.fitBounds(bounds.pad(0.25), { maxZoom: 14, animate: false });
    else map.setView([latitude, longitude], 14);
    return () => {
      map.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latitude, longitude, name, type, JSON.stringify(nearby.map((n) => n.id))]);

  return (
    <div
      ref={elRef}
      className={clsx('z-0 w-full overflow-hidden bg-sunk', className)}
      style={{ height }}
      role="application"
      aria-label={`${name}: ${t('map and nearby places of worship', 'മാപ്പും സമീപത്തെ ആരാധനാലയങ്ങളും')}`}
    />
  );
}
