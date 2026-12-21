import L from 'leaflet';
import { useEffect, useRef } from 'react';
import clsx from 'clsx';
import { fmtRange, type Lang } from '@/lib/format';
import { KERALA_BOUNDS, KERALA_CENTER, createLeafletMap } from '@/lib/mapConfig';
import { tokenColor } from '@/lib/tokens';
import { useI18n } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';
import type { DistrictFeature, UpcomingItem } from '@/lib/types';

type MapT = (en: string, ml: string) => string;

function districtStyle(el: HTMLElement): L.PathOptions {
  const rest = tokenColor('--scene-rest-top', el);
  const line = tokenColor('--scene-rest-side', el);
  return { color: line, weight: 1.3, opacity: 0.8, fillColor: rest, fillOpacity: 0.28 };
}
function districtHover(el: HTMLElement): L.PathOptions {
  const fest = tokenColor('--scene-fest-top', el);
  return { fillOpacity: 0.45, fillColor: fest, color: fest, weight: 1.8, opacity: 0.95 };
}

function festivalIcon(): L.DivIcon {
  return L.divIcon({
    className: 'ul-fest-icon',
    html: '<div class="ul-fest-pin"><span></span></div>',
    iconSize: [26, 34],
    iconAnchor: [13, 32],
    popupAnchor: [0, -28],
  });
}

function festivalPopup(item: UpcomingItem, t: MapT, lang: Lang): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'ul-pop';
  const name = document.createElement('div');
  name.className = 'ul-pop-title';
  name.textContent = item.festival_name;
  const date = document.createElement('div');
  date.className = 'ul-pop-date';
  date.textContent = fmtRange(item.start_date, item.end_date, lang);
  const place = document.createElement('div');
  place.className = 'ul-pop-sub';
  place.textContent = `${item.institution_name}, ${item.taluk_name ? `${item.taluk_name}, ` : ''}${item.district_name}`;
  const link = document.createElement('a');
  link.className = 'ul-pop-link';
  link.href = `/festivals/${item.festival_slug}`;
  link.textContent = t('Dates and place', 'തീയതികളും സ്ഥലവും');
  wrap.append(name, date, place, link);
  return wrap;
}

function districtPopup(d: DistrictFeature['properties'], t: MapT, lang: Lang): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'ul-pop';
  const title = document.createElement('div');
  title.className = 'ul-pop-title';
  title.textContent = lang === 'ml' && d.name_ml ? d.name_ml : d.name;
  const sub = document.createElement('div');
  sub.className = 'ul-pop-sub';
  sub.textContent = `${d.counts.temples} ${t('temples', 'ക്ഷേത്രങ്ങൾ')}, ${d.counts.churches} ${t('churches', 'പള്ളികൾ')}`;
  wrap.append(title, sub);
  if (d.next_edition) {
    const next = document.createElement('div');
    next.className = 'ul-pop-date';
    next.textContent = `${t('Next', 'അടുത്തത്')}: ${d.next_edition.festival_name ?? ''}, ${fmtRange(d.next_edition.start_date, d.next_edition.end_date, lang)}`;
    wrap.append(next);
  }
  const link = document.createElement('a');
  link.className = 'ul-pop-link';
  link.href = `/districts/${d.slug}`;
  link.textContent = t('Places in this district', 'ഈ ജില്ലയിലെ സ്ഥലങ്ങൾ');
  wrap.append(link);
  return wrap;
}

/** Leaflet map of Kerala's 14 districts with one marker per upcoming festival edition. */
export function FestivalMap({
  districts,
  festivals,
  className,
  height = 460,
  focusSlug,
}: {
  districts: DistrictFeature[];
  festivals: UpcomingItem[];
  className?: string;
  height?: number | string;
  focusSlug?: string | null;
}) {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const districtsLayer = useRef<L.GeoJSON | null>(null);
  const festivalsLayer = useRef<L.LayerGroup | null>(null);
  const markerRefs = useRef(new Map<string, L.Marker>());
  const fitted = useRef(false);
  const { theme } = useTheme();
  const { t, lang } = useI18n();
  const tRef = useRef(t);
  tRef.current = t;
  const langRef = useRef(lang);
  langRef.current = lang;

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const map = createLeafletMap(el, KERALA_CENTER, 7, {
      minZoom: 6,
      maxZoom: 15,
    });
    mapRef.current = map;
    const dLayer = L.geoJSON(undefined, {
      style: () => districtStyle(el),
      onEachFeature: (feature, layer) => {
        const props = (feature as unknown as DistrictFeature).properties;
        layer.bindPopup(() => districtPopup(props, tRef.current, langRef.current), { maxWidth: 260 });
        layer.on('mouseover', () => (layer as L.Path).setStyle(districtHover(el)));
        layer.on('mouseout', () => (layer as L.Path).setStyle(districtStyle(el)));
      },
    }).addTo(map);
    districtsLayer.current = dLayer;
    const fLayer = L.layerGroup().addTo(map);
    festivalsLayer.current = fLayer;

    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      districtsLayer.current = null;
      festivalsLayer.current = null;
      markerRefs.current.clear();
      fitted.current = false;
    };
  }, []);

  useEffect(() => {
    const el = elRef.current;
    const layer = districtsLayer.current;
    const map = mapRef.current;
    if (!el || !layer) return;
    layer.clearLayers();
    if (!districts.length) return;
    layer.addData({ type: 'FeatureCollection', features: districts } as GeoJSON.GeoJsonObject);
    layer.setStyle(districtStyle(el));
    if (map && !fitted.current) {
      fitted.current = true;
      requestAnimationFrame(() => {
        map.invalidateSize();
        map.fitBounds(KERALA_BOUNDS, { padding: [8, 8], animate: false });
      });
    }
  }, [districts, theme]);

  useEffect(() => {
    const layer = festivalsLayer.current;
    const map = mapRef.current;
    if (!layer || !map) return;
    layer.clearLayers();
    markerRefs.current.clear();
    for (const item of festivals) {
      if (!Number.isFinite(item.latitude) || !Number.isFinite(item.longitude)) continue;
      const marker = L.marker([item.latitude, item.longitude], { icon: festivalIcon(), title: item.festival_name, zIndexOffset: 500 });
      marker.bindPopup(() => festivalPopup(item, tRef.current, langRef.current), { maxWidth: 300, closeButton: true });
      marker.addTo(layer);
      markerRefs.current.set(item.edition_id, marker);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [festivals]);

  useEffect(() => {
    const marker = focusSlug ? markerRefs.current.get(focusSlug) : null;
    if (marker && mapRef.current) {
      mapRef.current.flyTo(marker.getLatLng(), Math.max(mapRef.current.getZoom(), 10), { duration: 0.6 });
      marker.openPopup();
    }
  }, [focusSlug]);

  return (
    <div
      ref={elRef}
      className={clsx('z-0 w-full overflow-hidden bg-sunk', className)}
      style={{ height }}
      role="application"
      aria-label={t('Map of Kerala districts with upcoming festival markers', 'വരാനിരിക്കുന്ന ഉത്സവങ്ങളുടെ അടയാളങ്ങളുള്ള കേരള ജില്ലാ മാപ്പ്')}
    />
  );
}
