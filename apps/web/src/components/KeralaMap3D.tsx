import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { publicGet } from '@/lib/api';
import { fmtRange } from '@/lib/format';
import { tokenHexInt } from '@/lib/tokens';
import { useI18n } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';
import type { DistrictDetail, DistrictFeature, TalukFeature, UpcomingItem } from '@/lib/types';

type DistrictProps = DistrictFeature['properties'];
type TalukProps = TalukFeature['properties'];

interface MapCallbacks {
  onSelectDistrict: (slug: string | null) => void;
  onOpenTaluk: (id: number) => void;
  onOpenFestival: (slug: string) => void;
  keepSelected?: boolean;
}

interface Props {
  districts: DistrictFeature[];
  upcoming: UpcomingItem[];
  selectedSlug: string | null;
  onSelectDistrict: (slug: string | null) => void;
  onOpenTaluk: (id: number) => void;
  onOpenFestival: (slug: string) => void;
  keepSelected?: boolean;
  fitClose?: boolean;
  className?: string;
}

// ---------------------------------------------------------------------------
// Projection: lon/lat (WGS84) to world X/Z. North is -Z, east is +X.
// ---------------------------------------------------------------------------
const CENTER_LON = 76.25;
const CENTER_LAT = 10.5;
const MAP_SCALE = 18;
const COS_LAT = Math.cos((CENTER_LAT * Math.PI) / 180);
const TOLERANCE = 0.036;

function project(lon: number, lat: number): [number, number] {
  return [(lon - CENTER_LON) * MAP_SCALE * COS_LAT, -(lat - CENTER_LAT) * MAP_SCALE];
}

// Districts sit in one muted neutral tone. Districts with listings take a
// darker ink tint; upcoming festivals are small flame dots. Colours come from
// the scene tokens so both themes are designed, never inverted.
interface ScenePalette {
  bg: number;
  fogDensity: number;
  exposure: number;
  ambient: number;
  ambientI: number;
  hemiSky: number;
  hemiGround: number;
  hemiI: number;
  key: number;
  keyI: number;
  rim: number;
  rimI: number;
  restTop: number;
  restSide: number;
  restEdge: number;
  restEdgeOpacity: number;
  festTop: number;
  festSide: number;
  festEdge: number;
  festEdgeOpacity: number;
  talukEdge: number;
  talukEdgeOpacity: number;
  ember: number;
  emberGlow: number;
  restCss: string;
  festCss: string;
  emberCss: string;
}

const SCENE_TUNING: Record<'light' | 'dark', { fogDensity: number; exposure: number; ambientI: number; hemiI: number; keyI: number; rimI: number; restEdgeOpacity: number; festEdgeOpacity: number; talukEdgeOpacity: number }> = {
  light: {
    fogDensity: 0.002,
    exposure: 1.05,
    ambientI: 0.82,
    hemiI: 0.9,
    keyI: 1.75,
    rimI: 0.38,
    restEdgeOpacity: 0.28,
    festEdgeOpacity: 0.36,
    talukEdgeOpacity: 0.32,
  },
  dark: {
    fogDensity: 0.0026,
    exposure: 1.12,
    ambientI: 0.62,
    hemiI: 0.8,
    keyI: 1.6,
    rimI: 0.5,
    restEdgeOpacity: 0.22,
    festEdgeOpacity: 0.42,
    talukEdgeOpacity: 0.55,
  },
};

/** Resolve scene colours from the CSS tokens on the map host (inside .pub). */
function readScenePalette(host: HTMLElement, theme: 'light' | 'dark'): ScenePalette {
  const t = SCENE_TUNING[theme];
  return {
    ...t,
    bg: tokenHexInt('--scene-bg', host),
    ambient: tokenHexInt('--scene-ambient', host),
    hemiSky: tokenHexInt('--scene-hemi-sky', host),
    hemiGround: tokenHexInt('--scene-hemi-ground', host),
    key: tokenHexInt('--scene-key', host),
    rim: tokenHexInt('--scene-rim', host),
    restTop: tokenHexInt('--scene-rest-top', host),
    restSide: tokenHexInt('--scene-rest-side', host),
    restEdge: tokenHexInt('--scene-rest-edge', host),
    festTop: tokenHexInt('--scene-fest-top', host),
    festSide: tokenHexInt('--scene-fest-side', host),
    festEdge: tokenHexInt('--scene-fest-edge', host),
    talukEdge: tokenHexInt('--scene-taluk-edge', host),
    ember: tokenHexInt('--scene-ember', host),
    emberGlow: tokenHexInt('--scene-ember-glow', host),
    restCss: 'rgb(var(--scene-rest-top))',
    festCss: 'rgb(var(--scene-fest-top))',
    emberCss: 'rgb(var(--scene-ember))',
  };
}

interface LabelEntry {
  el: HTMLDivElement;
  x: number;
  z: number;
  baseY: number;
  slug: string;
  kind: 'district' | 'taluk';
  festivals: boolean;
  w: number;
  h: number;
}

interface MarkerObj {
  root: THREE.Group;
  beacon: THREE.Mesh;
  hit: THREE.Mesh;
  baseY: number;
  phase: number;
  item: UpcomingItem;
}

interface TalukObj {
  props: TalukProps;
  root: THREE.Group;
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  edgeMat: THREE.LineBasicMaterial;
  height: number;
  lift: number;
}

interface DistrictObj {
  slug: string;
  data: DistrictProps;
  root: THREE.Group;
  solidGroup: THREE.Group;
  mesh: THREE.Mesh;
  topMat: THREE.MeshStandardMaterial;
  sideMat: THREE.MeshStandardMaterial;
  edgeMat: THREE.LineBasicMaterial;
  height: number;
  lift: number;
  em: number;
  color: THREE.Color;
  centerX: number;
  centerZ: number;
  radius: number;
  hasFestivals: boolean;
  taluks: { group: THREE.Group; list: TalukObj[] } | null;
  markers: MarkerObj[];
}

interface MapWorld {
  setSelected: (slug: string | null, animateCamera?: boolean) => void;
  setUpcoming: (items: UpcomingItem[]) => void;
  setTaluks: (slug: string, features: TalukFeature[]) => void;
  zoom: (factor: number) => void;
  resetView: () => void;
  recenter: () => void;
  destroy: () => void;
}

function polygonsOf(geometry: unknown): number[][][][] {
  const g = geometry as { type?: string; coordinates?: unknown } | null;
  if (!g || !g.coordinates) return [];
  if (g.type === 'Polygon') return [g.coordinates as number[][][]];
  if (g.type === 'MultiPolygon') return g.coordinates as number[][][][];
  return [];
}

function ringToXZ(ring: number[][]): [number, number][] {
  const out: [number, number][] = [];
  for (const pt of ring) {
    if (!pt || pt.length < 2 || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) continue;
    const [x, z] = project(pt[0], pt[1]);
    if (!out.length) {
      out.push([x, z]);
    } else {
      const [lx, lz] = out[out.length - 1];
      if (Math.hypot(x - lx, z - lz) > TOLERANCE) out.push([x, z]);
    }
  }
  if (out.length > 1) {
    const [ax, az] = out[0];
    const [bx, bz] = out[out.length - 1];
    if (Math.hypot(ax - bx, az - bz) < 1e-6) out.pop();
  }
  return out;
}

function shapesOf(geometry: unknown): THREE.Shape[] {
  const shapes: THREE.Shape[] = [];
  for (const poly of polygonsOf(geometry)) {
    if (!poly || !poly[0]) continue;
    const outer = ringToXZ(poly[0]);
    if (outer.length < 3) continue;
    const shape = new THREE.Shape();
    shape.moveTo(outer[0][0], -outer[0][1]);
    for (let i = 1; i < outer.length; i++) shape.lineTo(outer[i][0], -outer[i][1]);
    shape.closePath();
    for (let h = 1; h < poly.length; h++) {
      const hole = ringToXZ(poly[h]);
      if (hole.length < 3) continue;
      const path = new THREE.Path();
      path.moveTo(hole[0][0], -hole[0][1]);
      for (let i = 1; i < hole.length; i++) path.lineTo(hole[i][0], -hole[i][1]);
      path.closePath();
      shape.holes.push(path);
    }
    shapes.push(shape);
  }
  return shapes;
}

function extrude(geometry: unknown, depth: number, bevel: number): THREE.BufferGeometry | null {
  const shapes = shapesOf(geometry);
  if (!shapes.length) return null;
  const geo = new THREE.ExtrudeGeometry(shapes, {
    depth,
    steps: 1,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.72,
    bevelOffset: 0,
    bevelSegments: 1,
    curveSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function disposeDeep(root: THREE.Object3D) {
  root.traverse((obj) => {
    const anyObj = obj as THREE.Mesh;
    if (anyObj.geometry && typeof anyObj.geometry.dispose === 'function') anyObj.geometry.dispose();
    const mat = anyObj.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else if (mat && typeof mat.dispose === 'function') mat.dispose();
  });
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

const VIEW_DIR = new THREE.Vector3(0, 0.9, 0.44).normalize();
const VIEW_DIR_TALL = new THREE.Vector3(0, 0.9, 0.44).normalize();

interface MapBounds {
  cx: number;
  cz: number;
  extX: number;
  extZ: number;
}

/** World-space X/Z bounds of the districts currently shown on the map. */
function boundsOfDistricts(districts: DistrictFeature[]): MapBounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const f of districts) {
    for (const poly of polygonsOf(f.geometry)) {
      for (const ring of poly) {
        for (const pt of ring) {
          if (!pt || pt.length < 2 || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) continue;
          const [x, z] = project(pt[0], pt[1]);
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (z < minZ) minZ = z;
          if (z > maxZ) maxZ = z;
        }
      }
    }
  }
  if (!Number.isFinite(minX)) return { cx: 0, cz: 0, extX: 45, extZ: 81 };
  return { cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, extX: maxX - minX, extZ: maxZ - minZ };
}

function createWorld(
  host: HTMLDivElement,
  labelsEl: HTMLDivElement,
  tooltipEl: HTMLDivElement,
  districts: DistrictFeature[],
  initialUpcoming: UpcomingItem[],
  initialSelected: string | null,
  getCallbacks: () => MapCallbacks,
  theme: 'light' | 'dark',
  lang: 'en' | 'ml',
  fitClose: boolean,
): MapWorld | null {
  const pal = readScenePalette(host, theme);
  const tr = (en: string, ml: string) => (lang === 'ml' ? ml : en);
  const nameOf = (d: DistrictObj) => (lang === 'ml' && d.data.name_ml ? d.data.name_ml : d.data.name);
  // Frame the districts passed in (all Kerala, or one half: South / North).
  const bounds = boundsOfDistricts(districts);
  const overviewTarget = new THREE.Vector3(bounds.cx, 0.4, bounds.cz);

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = pal.exposure;
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.touchAction = 'none';
  renderer.domElement.setAttribute('aria-label', tr('Interactive 3D map of Kerala districts', 'കേരളത്തിലെ ജില്ലകളുടെ ഇന്ററാക്ടീവ് 3D മാപ്പ്'));
  renderer.domElement.setAttribute('role', 'application');
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(pal.bg);
  scene.fog = new THREE.FogExp2(pal.bg, pal.fogDensity);

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 900);
  camera.position.copy(overviewTarget).addScaledVector(VIEW_DIR, 140);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.75;
  controls.minDistance = 22;
  controls.maxDistance = 230;
  controls.minPolarAngle = 0.22;
  controls.maxPolarAngle = Math.PI * 0.44;
  controls.target.copy(overviewTarget);

  // Lighting (theme-aware)
  scene.add(new THREE.AmbientLight(pal.ambient, pal.ambientI));
  scene.add(new THREE.HemisphereLight(pal.hemiSky, pal.hemiGround, pal.hemiI));
  const keyLight = new THREE.DirectionalLight(pal.key, pal.keyI);
  keyLight.position.set(-32, 62, 38);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(pal.rim, pal.rimI);
  rimLight.position.set(36, 24, -40);
  scene.add(rimLight);

  const districtsMap = new Map<string, DistrictObj>();
  let labels: LabelEntry[] = [];
  let selectedSlug: string | null = initialSelected;
  let hoveredDistrict: string | null = null;
  let hoveredTalukId: number | null = null;
  let hoveredMarker: UpcomingItem | null = null;
  const TL_TALUK_OFFSET = 0.18;
  let camAnim: {
    t: number;
    dur: number;
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
  } | null = null;

  // Tooltip DOM
  tooltipEl.textContent = '';
  const tipInner = document.createElement('div');
  tipInner.className = 'kmap-tip-inner';
  const tipDot = document.createElement('span');
  tipDot.className = 'kmap-tip-dot';
  const tipText = document.createElement('div');
  const tipTitle = document.createElement('strong');
  const tipSub = document.createElement('span');
  tipText.append(tipTitle, tipSub);
  tipInner.append(tipDot, tipText);
  tooltipEl.append(tipInner);
  tooltipEl.style.opacity = '0';
  tooltipEl.style.visibility = 'hidden';

  function showTip(clientX: number, clientY: number, title: string, sub: string, tone: string) {
    const rect = host.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    tipTitle.textContent = title;
    tipSub.textContent = sub;
    tipDot.style.background = tone;
    tooltipEl.style.left = `${x}px`;
    tooltipEl.style.top = `${y}px`;
    tooltipEl.classList.toggle('kmap-tip--left', x > rect.width - 230);
    tooltipEl.style.opacity = '1';
    tooltipEl.style.visibility = 'visible';
  }

  function hideTip() {
    tooltipEl.style.opacity = '0';
    tooltipEl.style.visibility = 'hidden';
  }

  function syncLabels() {
    labelsEl.textContent = '';
    labels = [];
    const selected = selectedSlug ? districtsMap.get(selectedSlug) : null;
    const tl = selected?.taluks;

    for (const d of districtsMap.values()) {
      if (tl && d.slug === selectedSlug) continue;
      const el = document.createElement('div');
      el.className = 'kmap-label';
      if (d.hasFestivals) el.classList.add('kmap-label--tinted');
      if (selectedSlug && d.slug !== selectedSlug) el.classList.add('kmap-label--dim');
      el.textContent = nameOf(d);
      labelsEl.appendChild(el);
      const [cx, cz] = project(d.data.centroid[0], d.data.centroid[1]);
      labels.push({
        el,
        x: cx,
        z: cz,
        baseY: d.height + 0.4,
        slug: d.slug,
        kind: 'district',
        festivals: d.hasFestivals,
        w: el.offsetWidth,
        h: el.offsetHeight,
      });
    }

    if (selected && tl) {
      for (const tk of tl.list) {
        const el = document.createElement('div');
        el.className = 'kmap-label kmap-label--taluk';
        if (Number(tk.props.counts?.festivals) > 0) el.classList.add('kmap-label--tinted');
        el.textContent = tk.props.name;
        labelsEl.appendChild(el);
        const [cx, cz] = project(tk.props.centroid[0], tk.props.centroid[1]);
        labels.push({
          el,
          x: cx,
          z: cz,
          baseY: tk.height + 0.4 + TL_TALUK_OFFSET,
          slug: selected.slug,
          kind: 'taluk',
          festivals: Number(tk.props.counts?.festivals) > 0,
          w: el.offsetWidth,
          h: el.offsetHeight,
        });
      }
    }
  }

  function applyDistrictColors(d: DistrictObj) {
    const top = new THREE.Color(d.hasFestivals ? pal.festTop : pal.restTop);
    const side = new THREE.Color(d.hasFestivals ? pal.festSide : pal.restSide);
    d.topMat.color.copy(top);
    d.sideMat.color.copy(side);
    d.topMat.emissive.copy(top);
    d.edgeMat.color.set(d.hasFestivals ? pal.festEdge : pal.restEdge);
    d.edgeMat.opacity = d.hasFestivals ? pal.festEdgeOpacity : pal.restEdgeOpacity;
    d.topMat.metalness = d.hasFestivals ? 0.24 : 0.14;
    d.color.copy(top);
  }

  // Build districts
  for (const feature of districts) {
    const p = feature.properties;
    const counts = p.counts ?? ({ temples: 0, churches: 0, institutions: 0, festivals: 0, upcoming_editions: 0 } as DistrictProps['counts']);
    const hasFestivals = Number(counts.festivals) > 0;
    const height =
      0.36 +
      Math.log1p(Number(counts.institutions) || 0) * 0.11 +
      Math.min(Number(counts.upcoming_editions) || 0, 3) * 0.15 +
      Math.min(Number(counts.festivals) || 0, 3) * 0.08;

    const geo = extrude(feature.geometry, height, 0.028);
    if (!geo) continue;

    const baseTop = new THREE.Color(hasFestivals ? pal.festTop : pal.restTop);
    const topMat = new THREE.MeshStandardMaterial({
      color: baseTop.clone(),
      roughness: 0.5,
      metalness: 0.14,
      emissive: baseTop.clone(),
      emissiveIntensity: 0,
    });
    const sideMat = new THREE.MeshStandardMaterial({
      color: hasFestivals ? pal.festSide : pal.restSide,
      roughness: 0.72,
      metalness: 0.12,
    });
    const mesh = new THREE.Mesh(geo, [topMat, sideMat]);
    mesh.userData = { type: 'district', slug: p.slug, data: p };

    const edgeGeo = new THREE.EdgesGeometry(geo, 50);
    const edgeMat = new THREE.LineBasicMaterial({
      color: hasFestivals ? pal.festEdge : pal.restEdge,
      transparent: true,
      opacity: hasFestivals ? pal.festEdgeOpacity : pal.restEdgeOpacity,
    });
    const edges = new THREE.LineSegments(edgeGeo, edgeMat);

    const solidGroup = new THREE.Group();
    solidGroup.add(mesh, edges);

    geo.computeBoundingBox();
    const box = geo.boundingBox!;
    const centerX = (box.min.x + box.max.x) / 2;
    const centerZ = (box.min.z + box.max.z) / 2;
    const radius = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;

    const root = new THREE.Group();
    root.add(solidGroup);

    scene.add(root);

    const d: DistrictObj = {
      slug: p.slug,
      data: p,
      root,
      solidGroup,
      mesh,
      topMat,
      sideMat,
      edgeMat,
      height,
      lift: 0,
      em: 0,
      color: topMat.color.clone(),
      centerX,
      centerZ,
      radius,
      hasFestivals,
      taluks: null,
      markers: [],
    };
    districtsMap.set(p.slug, d);
    applyDistrictColors(d);
  }

  function applySelectionVisuals() {
    for (const d of districtsMap.values()) {
      const showTaluks = d.slug === selectedSlug && !!d.taluks;
      d.solidGroup.visible = !showTaluks;
      if (d.taluks) d.taluks.group.visible = showTaluks;
    }
  }

  function setUpcoming(items: UpcomingItem[]) {
    // Remove old markers
    for (const d of districtsMap.values()) {
      for (const m of d.markers) {
        d.root.remove(m.root);
        disposeDeep(m.root);
      }
      d.markers = [];
    }
    const beaconGeo = new THREE.SphereGeometry(0.17, 12, 8);
    for (const item of items) {
      const d = districtsMap.get(item.district_slug);
      if (!d || !Number.isFinite(item.latitude) || !Number.isFinite(item.longitude)) continue;
      const [x, z] = project(item.longitude, item.latitude);
      const root = new THREE.Group();
      const baseY = d.height + 0.18;
      root.position.set(x, baseY, z);

      const mat = new THREE.MeshStandardMaterial({
        color: pal.ember,
        emissive: new THREE.Color(pal.emberGlow),
        emissiveIntensity: 0.9,
        roughness: 0.5,
        metalness: 0.05,
      });
      const beacon = new THREE.Mesh(beaconGeo, mat);
      beacon.userData = { type: 'festival', item };
      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.7, 10, 8),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
      );
      hit.userData = { type: 'festival', item };
      root.add(beacon, hit);
      d.root.add(root);
      d.markers.push({ root, beacon, hit, baseY, phase: d.markers.length * 1.7 + d.data.id * 0.6, item });
    }
    for (const d of districtsMap.values()) applyDistrictColors(d);
  }

  function setTaluks(slug: string, features: TalukFeature[]) {
    const d = districtsMap.get(slug);
    if (!d || d.taluks) {
      if (d && d.taluks) applySelectionVisuals();
      return;
    }
    const group = new THREE.Group();
    group.position.y = TL_TALUK_OFFSET;
    const list: TalukObj[] = [];
    const sorted = [...features].sort((a, b) => a.properties.name.localeCompare(b.properties.name));

    sorted.forEach((feature) => {
      const p = feature.properties;
      const counts = p.counts ?? ({ institutions: 0, festivals: 0, upcoming_editions: 0 } as TalukProps['counts']);
      const hasFestivals = Number(counts.festivals) > 0;
      const height =
        0.3 +
        Math.log1p(Number(counts.institutions) || 0) * 0.1 +
        Math.min(Number(counts.upcoming_editions) || 0, 2) * 0.16 +
        Math.min(Number(counts.festivals) || 0, 2) * 0.07;
      const geo = extrude(feature.geometry, height, 0.022);
      if (!geo) return;
      const baseColor = new THREE.Color(hasFestivals ? pal.festTop : pal.restTop);
      const mat = new THREE.MeshStandardMaterial({
        color: baseColor.clone(),
        roughness: 0.48,
        metalness: 0.16,
        emissive: baseColor.clone(),
        emissiveIntensity: 0.04,
      });
      const sideMat = new THREE.MeshStandardMaterial({
        color: hasFestivals ? pal.festSide : pal.restSide,
        roughness: 0.72,
        metalness: 0.1,
      });
      const mesh = new THREE.Mesh(geo, [mat, sideMat]);
      mesh.userData = { type: 'taluk', talukId: p.id, data: p, districtSlug: slug };

      const edgeGeo = new THREE.EdgesGeometry(geo, 55);
      const edgeMat = new THREE.LineBasicMaterial({ color: pal.talukEdge, transparent: true, opacity: pal.talukEdgeOpacity });
      const edges = new THREE.LineSegments(edgeGeo, edgeMat);

      const root = new THREE.Group();
      root.add(mesh, edges);
      group.add(root);
      list.push({ props: p, root, mesh, mat, edgeMat, height, lift: 0 });
    });

    d.taluks = { group, list };
    d.root.add(group);
    // Keep festival beacons above the tallest taluk block when a district is opened.
    const topSurface = Math.max(d.height, ...list.map((tk) => tk.height + TL_TALUK_OFFSET));
    for (const m of d.markers) m.baseY = topSurface + 0.18;
    applySelectionVisuals();
    syncLabels();
  }

  function isTallLayout() {
    return size.w / Math.max(1, size.h) < 0.9;
  }

  function viewDir() {
    return isTallLayout() ? VIEW_DIR_TALL : VIEW_DIR;
  }

  function overviewDistance() {
    // Fit the bounds of the districts on screen, allowing for the tilted view
    // (ground Z is foreshortened by about 0.9) and portrait aspect ratios.
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(36 / 2));
    const aspect = size.w / Math.max(1, size.h);
    const zSpan = bounds.extZ * 0.9 + 4;
    const xSpan = bounds.extX + 4;
    const dz = zSpan / (2 * tanHalfFov * 0.8);
    const dx = xSpan / (2 * tanHalfFov * aspect * 0.86);
    return THREE.MathUtils.clamp(Math.max(dz, dx), 55, 210);
  }

  function focusDistance(radius: number) {
    const aspect = size.w / Math.max(1, size.h);
    const base = Math.min(84, Math.max(30, radius * 3.0 + 12));
    // Portrait screens have a much narrower horizontal field of view.
    return Math.min(170, base * (isTallLayout() ? Math.max(1, 1.42 / Math.max(aspect, 0.4)) : 1));
  }

  /** A single district on its own fills the frame, so fit its box to the viewport aspect. */
  function closeDistance() {
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(36 / 2));
    const aspect = size.w / Math.max(1, size.h);
    const zSpan = bounds.extZ * 0.9 + 1.4;
    const xSpan = bounds.extX + 1.4;
    const dz = zSpan / (2 * tanHalfFov * 0.86);
    const dx = xSpan / (2 * tanHalfFov * Math.max(aspect, 0.45) * 0.86);
    return THREE.MathUtils.clamp(Math.max(dz, dx), 18, 140);
  }

  function selectedDistance(d: DistrictObj) {
    return fitClose ? closeDistance() : focusDistance(d.radius);
  }

  function overviewPos() {
    return overviewTarget.clone().addScaledVector(viewDir(), overviewDistance());
  }

  function moveCamera(toPos: THREE.Vector3, toTarget: THREE.Vector3, animate: boolean, dur = 0.9) {
    if (!animate) {
      camera.position.copy(toPos);
      controls.target.copy(toTarget);
      controls.update();
      camAnim = null;
      return;
    }
    camAnim = {
      t: 0,
      dur,
      fromPos: camera.position.clone(),
      toPos,
      fromTarget: controls.target.clone(),
      toTarget,
    };
  }

  function setSelected(slug: string | null, animateCamera = true) {
    const changed = selectedSlug !== slug;
    selectedSlug = slug;
    hoveredDistrict = null;
    hoveredTalukId = null;
    applySelectionVisuals();
    if (changed) syncLabels();

    if (slug) {
      const d = districtsMap.get(slug);
      if (d) {
        const target = new THREE.Vector3(d.centerX, 1.1, d.centerZ);
        const dist = selectedDistance(d);
        moveCamera(target.clone().addScaledVector(viewDir(), dist), target, animateCamera);
      }
    } else {
      moveCamera(overviewPos(), overviewTarget.clone(), animateCamera);
    }
  }

  function resetView() {
    if (selectedSlug) {
      setSelected(null, true);
    } else {
      moveCamera(overviewPos(), overviewTarget.clone(), true);
    }
  }

  function recenter() {
    if (selectedSlug) setSelected(selectedSlug, true);
    else moveCamera(overviewPos(), overviewTarget.clone(), true);
  }

  function zoom(factor: number) {
    const target = controls.target.clone();
    const offset = camera.position.clone().sub(target);
    const len = THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance);
    offset.setLength(len);
    moveCamera(target.clone().add(offset), target, true, 0.28);
  }

  // ---- picking -------------------------------------------------------------
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  function setNdc(clientX: number, clientY: number) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  function markerTargets(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    for (const d of districtsMap.values()) for (const m of d.markers) out.push(m.hit);
    return out;
  }

  function surfaceTargets(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    for (const d of districtsMap.values()) {
      if (d.slug === selectedSlug && d.taluks) {
        for (const tk of d.taluks.list) out.push(tk.mesh);
      } else if (d.solidGroup.visible) {
        out.push(d.mesh);
      }
    }
    return out;
  }

  function pickAt(clientX: number, clientY: number): { kind: 'festival' | 'taluk' | 'district'; obj: THREE.Object3D } | null {
    setNdc(clientX, clientY);
    raycaster.setFromCamera(pointerNdc, camera);
    const mHits = raycaster.intersectObjects(markerTargets(), false);
    if (mHits.length) return { kind: 'festival', obj: mHits[0].object };
    const sHits = raycaster.intersectObjects(surfaceTargets(), false);
    if (sHits.length) {
      const type = sHits[0].object.userData.type as 'taluk' | 'district';
      return { kind: type, obj: sHits[0].object };
    }
    return null;
  }

  function updateHover(ev: PointerEvent) {
    if (ev.pointerType === 'touch') return;
    if (ev.buttons > 0) {
      clearHover();
      return;
    }
    const hit = pickAt(ev.clientX, ev.clientY);
    if (!hit) {
      clearHover();
      renderer.domElement.style.cursor = 'grab';
      hideTip();
      return;
    }
    renderer.domElement.style.cursor = 'pointer';
    const { kind, obj } = hit;
    if (kind === 'festival') {
      const item = obj.userData.item as UpcomingItem;
      hoveredMarker = item;
      hoveredDistrict = item.district_slug;
      hoveredTalukId = null;
      showTip(ev.clientX, ev.clientY, item.festival_name, `${fmtRange(item.start_date, item.end_date, lang)}, ${item.institution_name}`, pal.emberCss);
    } else if (kind === 'taluk') {
      const tk = obj.userData.data as TalukProps;
      const d = districtsMap.get(obj.userData.districtSlug as string);
      hoveredMarker = null;
      hoveredDistrict = obj.userData.districtSlug as string;
      hoveredTalukId = tk.id;
      const next = tk.next_edition ? `, ${tr('Next: ', 'അടുത്തത്: ')}${fmtRange(tk.next_edition.start_date, tk.next_edition.end_date, lang)}` : '';
      const tone = Number(tk.counts?.festivals) > 0 ? pal.festCss : pal.restCss;
      showTip(
        ev.clientX,
        ev.clientY,
        `${tk.name} ${tr('taluk', 'താലൂക്ക്')}`,
        `${d ? nameOf(d) : ''} ${tr('district', 'ജില്ല')}${next}`,
        tone,
      );
    } else {
      const slug = obj.userData.slug as string;
      const d = districtsMap.get(slug);
      if (!d) return;
      hoveredMarker = null;
      hoveredDistrict = slug;
      hoveredTalukId = null;
      const locale = lang === 'ml' ? 'ml-IN' : 'en-IN';
      const sub = d.data.next_edition
        ? `${tr('Next: ', 'അടുത്തത്: ')}${d.data.next_edition.festival_name ?? tr('Festival', 'ഉത്സവം')}, ${fmtRange(d.data.next_edition.start_date, d.data.next_edition.end_date, lang)}`
        : `${d.data.counts.institutions.toLocaleString(locale)} ${tr('places, dates awaited', 'ഇടങ്ങൾ, തീയതികൾ കാത്തിരിക്കുന്നു')}`;
      showTip(ev.clientX, ev.clientY, nameOf(d), sub, d.hasFestivals ? pal.festCss : pal.restCss);
    }
  }

  function clearHover() {
    hoveredDistrict = null;
    hoveredTalukId = null;
    hoveredMarker = null;
  }

  // ---- pointer events ------------------------------------------------------
  let downX = 0;
  let downY = 0;
  let downAt = 0;
  let dragging = false;

  const onPointerDown = (ev: PointerEvent) => {
    downX = ev.clientX;
    downY = ev.clientY;
    downAt = performance.now();
    dragging = true;
    camAnim = null;
    hideTip();
  };

  const onPointerMove = (ev: PointerEvent) => {
    if (dragging) return;
    updateHover(ev);
  };

  const onPointerUp = (ev: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    const moved = Math.hypot(ev.clientX - downX, ev.clientY - downY);
    const elapsed = performance.now() - downAt;
    if (moved >= 7 || elapsed > 650) return;

    const hit = pickAt(ev.clientX, ev.clientY);
    const cbs = getCallbacks();
    if (!hit) {
      if (selectedSlug && !cbs.keepSelected) cbs.onSelectDistrict(null);
      return;
    }
    if (hit.kind === 'festival') {
      const item = hit.obj.userData.item as UpcomingItem;
      cbs.onOpenFestival(item.festival_slug);
    } else if (hit.kind === 'taluk') {
      cbs.onOpenTaluk(hit.obj.userData.talukId as number);
    } else {
      const slug = hit.obj.userData.slug as string;
      if (slug !== selectedSlug) cbs.onSelectDistrict(slug);
    }
  };

  const onPointerLeave = () => {
    dragging = false;
    clearHover();
    hideTip();
  };

  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape' && selectedSlug && !getCallbacks().keepSelected) getCallbacks().onSelectDistrict(null);
  };

  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerup', onPointerUp);
  renderer.domElement.addEventListener('pointercancel', onPointerUp);
  renderer.domElement.addEventListener('pointerleave', onPointerLeave);
  window.addEventListener('keydown', onKeyDown);
  const onControlStart = () => { camAnim = null; };
  controls.addEventListener('start', onControlStart);

  // ---- sizing --------------------------------------------------------------
  const size = { w: 1, h: 1 };
  function resize() {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    size.w = w;
    size.h = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  // initial data
  setUpcoming(initialUpcoming);
  if (initialSelected) {
    selectedSlug = initialSelected;
    applySelectionVisuals();
    syncLabels();
  } else {
    syncLabels();
  }
  // Place camera for initial selection without animating
  {
    const d = initialSelected ? districtsMap.get(initialSelected) : null;
    if (d) {
      const target = new THREE.Vector3(d.centerX, 1.1, d.centerZ);
      const dist = selectedDistance(d);
      moveCamera(target.clone().addScaledVector(viewDir(), dist), target, false);
    } else {
      moveCamera(overviewPos(), overviewTarget.clone(), false);
    }
  }

  // ---- render loop ---------------------------------------------------------
  let raf = 0;
  let last = performance.now();
  let elapsed = 0;
  const tmpVec = new THREE.Vector3();
  const zero = new THREE.Vector3();

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    elapsed += dt;

    // camera tween
    if (camAnim) {
      camAnim.t += dt;
      const k = Math.min(1, camAnim.t / camAnim.dur);
      const e = easeInOutCubic(k);
      camera.position.lerpVectors(camAnim.fromPos, camAnim.toPos, e);
      controls.target.lerpVectors(camAnim.fromTarget, camAnim.toTarget, e);
      if (k >= 1) camAnim = null;
    }

    // district lift + glow
    for (const d of districtsMap.values()) {
      const isSelected = d.slug === selectedSlug;
      const isHovered = hoveredDistrict === d.slug && !isSelected;
      const liftTarget = isSelected ? 0.55 : isHovered ? 0.18 : 0;
      d.lift += (liftTarget - d.lift) * (1 - Math.exp(-dt * 11));
      d.root.position.y = d.lift;
      const emTarget = isSelected ? 0.42 : isHovered ? 0.24 : 0;
      d.em += (emTarget - d.em) * (1 - Math.exp(-dt * 12));
      d.topMat.emissiveIntensity = d.em;

      // taluk hover/lift
      if (d.taluks && d.slug === selectedSlug) {
        for (const tk of d.taluks.list) {
          const tHover = hoveredTalukId === tk.props.id;
          const target = tHover ? 0.32 : 0;
          tk.lift += (target - tk.lift) * (1 - Math.exp(-dt * 13));
          tk.root.position.y = tk.lift;
          const emT = tHover ? 0.55 : 0.05;
          tk.mat.emissiveIntensity += (emT - tk.mat.emissiveIntensity) * (1 - Math.exp(-dt * 12));
          tk.edgeMat.opacity += ((tHover ? 0.95 : 0.5) - tk.edgeMat.opacity) * (1 - Math.exp(-dt * 12));
        }
      }

      // markers: small flat dots, a soft pulse only
      for (const m of d.markers) {
        const hot = hoveredMarker?.edition_id === m.item.edition_id;
        m.root.position.y = m.baseY;
        const pulse = 1 + Math.sin(elapsed * 2.2 + m.phase) * 0.06;
        m.beacon.scale.setScalar((hot ? 1.55 : 1) * pulse);
        m.hit.scale.setScalar(hot ? 1.35 : 1);
      }
    }

    controls.update();

    // Project labels, then hide any that would collide. Selected and hovered
    // districts win; districts with festivals beat empty ones. The rest stay
    // available through the hover tooltip rather than stacking on top.
    const projected: { entry: LabelEntry; px: number; py: number }[] = [];
    for (const entry of labels) {
      const d = districtsMap.get(entry.slug);
      if (!d) continue;
      tmpVec.set(entry.x, entry.baseY + d.lift, entry.z).project(camera);
      const px = (tmpVec.x * 0.5 + 0.5) * size.w;
      const py = (-tmpVec.y * 0.5 + 0.5) * size.h;
      const onScreen = tmpVec.z < 1 && tmpVec.z > -1 && px > -90 && px < size.w + 90 && py > -30 && py < size.h + 30;
      if (!onScreen) {
        entry.el.style.opacity = '0';
        continue;
      }
      projected.push({ entry, px, py });
    }
    const priority = (entry: LabelEntry) => {
      if (entry.kind === 'taluk') return 100;
      if (entry.slug === selectedSlug) return 90;
      if (entry.slug === hoveredDistrict) return 80;
      return entry.festivals ? 40 : 10;
    };
    projected.sort((a, b) => priority(b.entry) - priority(a.entry));
    const placed: { x1: number; y1: number; x2: number; y2: number }[] = [];
    for (const { entry, px, py } of projected) {
      const w = entry.w || entry.el.offsetWidth || 48;
      const h = entry.h || entry.el.offsetHeight || 15;
      const box = { x1: px - w / 2 - 3, y1: py - h / 2 - 2, x2: px + w / 2 + 3, y2: py + h / 2 + 2 };
      const collides = placed.some((b) => box.x1 < b.x2 && box.x2 > b.x1 && box.y1 < b.y2 && box.y2 > b.y1);
      if (collides) {
        entry.el.style.opacity = '0';
        continue;
      }
      entry.el.style.opacity = '';
      entry.el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`;
      placed.push(box);
    }

    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  function destroy() {
    cancelAnimationFrame(raf);
    ro.disconnect();
    renderer.domElement.removeEventListener('pointerdown', onPointerDown);
    renderer.domElement.removeEventListener('pointermove', onPointerMove);
    renderer.domElement.removeEventListener('pointerup', onPointerUp);
    renderer.domElement.removeEventListener('pointercancel', onPointerUp);
    renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
    window.removeEventListener('keydown', onKeyDown);
    controls.removeEventListener('start', onControlStart);
    controls.dispose();
    disposeDeep(scene);
    renderer.dispose();
    if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
    labelsEl.textContent = '';
    tooltipEl.textContent = '';
    hideTip();
  }

  return { setSelected, setUpcoming, setTaluks, zoom, resetView, recenter, destroy };
}

// ---------------------------------------------------------------------------
// React wrapper
// ---------------------------------------------------------------------------
export function KeralaMap3D({
  districts,
  upcoming,
  selectedSlug,
  onSelectDistrict,
  onOpenTaluk,
  onOpenFestival,
  keepSelected = false,
  fitClose = false,
  className,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<MapWorld | null>(null);
  const { theme } = useTheme();
  const { lang, t } = useI18n();
  const callbacksRef = useRef<MapCallbacks>({ onSelectDistrict, onOpenTaluk, onOpenFestival, keepSelected });
  callbacksRef.current = { onSelectDistrict, onOpenTaluk, onOpenFestival, keepSelected };
  const selectedRef = useRef<string | null>(selectedSlug);
  selectedRef.current = selectedSlug;
  const upcomingRef = useRef<UpcomingItem[]>(upcoming);
  upcomingRef.current = upcoming;

  const talukCacheRef = useRef(new Map<string, TalukFeature[]>());
  const [webglError, setWebglError] = useState(false);
  const [talukLoading, setTalukLoading] = useState(false);

  // Recreate the world when the district set, theme or language changes.
  useEffect(() => {
    const host = hostRef.current;
    const labels = labelsRef.current;
    const tooltip = tooltipRef.current;
    if (!host || !labels || !tooltip || !districts.length) return;

    const world = createWorld(
      host,
      labels,
      tooltip,
      districts,
      upcomingRef.current,
      selectedRef.current,
      () => callbacksRef.current,
      theme,
      lang,
      fitClose,
    );
    if (!world) {
      setWebglError(true);
      return;
    }
    setWebglError(false);
    worldRef.current = world;

    // Re-apply any already-cached taluks for the current selection.
    const cached = selectedRef.current ? talukCacheRef.current.get(selectedRef.current) : null;
    if (selectedRef.current && cached) world.setTaluks(selectedRef.current, cached);

    return () => {
      world.destroy();
      worldRef.current = null;
    };
  }, [districts, theme, lang, fitClose]);

  useEffect(() => {
    worldRef.current?.setUpcoming(upcoming);
  }, [upcoming]);

  useEffect(() => {
    worldRef.current?.setSelected(selectedSlug ?? null, true);
  }, [selectedSlug]);

  // Load real taluk boundaries for the opened district.
  useEffect(() => {
    if (!selectedSlug || !districts.length) {
      setTalukLoading(false);
      return;
    }
    const cached = talukCacheRef.current.get(selectedSlug);
    if (cached) {
      worldRef.current?.setTaluks(selectedSlug, cached);
      setTalukLoading(false);
      return;
    }
    let alive = true;
    setTalukLoading(true);
    publicGet<DistrictDetail>(`/geo/districts/${selectedSlug}`)
      .then((detail) => {
        if (!alive) return;
        const features = detail.taluks?.features ?? [];
        talukCacheRef.current.set(selectedSlug, features);
        worldRef.current?.setTaluks(selectedSlug, features);
      })
      .catch(() => {
        /* keep the raised district block if taluk boundaries cannot load */
      })
      .finally(() => {
        if (alive) setTalukLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [selectedSlug, districts]);

  if (webglError) {
    return (
      <div className={className}>
        <div className="flex h-full min-h-[320px] flex-col items-center justify-center gap-4 bg-paper px-6 text-center">
          <p className="font-display text-lg font-semibold text-ink-900">{t('This map needs WebGL.', 'ഈ മാപ്പിന് WebGL ആവശ്യമാണ്.')}</p>
          <p className="max-w-sm text-sm leading-relaxed text-ink-600">
            {t(
              'Your browser could not start 3D rendering. Pick a district to explore its taluks and ulsavams instead.',
              'നിങ്ങളുടെ ബ്രൗസറിന് 3D റെൻഡറിംഗ് ആരംഭിക്കാനായില്ല. പകരം ഒരു ജില്ല തിരഞ്ഞെടുത്ത് അതിലെ താലൂക്കുകളും ഉത്സവങ്ങളും കാണുക.',
            )}
          </p>
          <div className="flex max-h-[200px] max-w-md flex-wrap justify-center gap-2 overflow-y-auto">
            {districts.map((f) => (
              <button
                key={f.properties.slug}
                type="button"
                onClick={() => onSelectDistrict(f.properties.slug)}
                className="rounded-[4px] border border-rule px-3 py-1.5 text-sm font-medium text-ink-800 transition-colors hover:border-ink-700 hover:text-ink-900"
              >
                {lang === 'ml' && f.properties.name_ml ? f.properties.name_ml : f.properties.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={className ? `relative h-full w-full overflow-hidden bg-paper ${className}` : 'relative h-full w-full overflow-hidden bg-paper'}>
      <div ref={hostRef} className="absolute inset-0" />
      <div ref={labelsRef} className="pointer-events-none absolute inset-0 z-10 overflow-hidden" aria-hidden />
      <div ref={tooltipRef} className="kmap-tip z-20" aria-hidden />

      {talukLoading && (
        <div className="kmap-status" role="status">
          <span className="kmap-status-dot" /> {t('Opening taluks…', 'താലൂക്കുകൾ തുറക്കുന്നു…')}
        </div>
      )}

      {districts.length > 0 && (
        <div className="absolute right-3 top-4 z-30 flex flex-col overflow-hidden rounded-[4px] border border-rule bg-surface lg:bottom-3 lg:top-auto">
          <button type="button" onClick={() => worldRef.current?.zoom(0.8)} className="kmap-ctrl" aria-label={t('Zoom in', 'സൂം ഇൻ')} title={t('Zoom in', 'സൂം ഇൻ')}>
            <Plus size={16} />
          </button>
          <button type="button" onClick={() => worldRef.current?.zoom(1.25)} className="kmap-ctrl border-t border-rule" aria-label={t('Zoom out', 'സൂം ഔട്ട്')} title={t('Zoom out', 'സൂം ഔട്ട്')}>
            <Minus size={16} />
          </button>
          <button
            type="button"
            onClick={() => {
              if (selectedSlug && !keepSelected) onSelectDistrict(null);
              else worldRef.current?.recenter();
            }}
            className="kmap-ctrl border-t border-rule"
            aria-label={t('Reset view', 'വീക്ഷണം പുനഃസ്ഥാപിക്കുക')}
            title={t('Reset view', 'വീക്ഷണം പുനഃസ്ഥാപിക്കുക')}
          >
            <RotateCcw size={14} />
          </button>
        </div>
      )}

      {districts.length === 0 && (
        <div className="absolute inset-0 grid place-items-center text-sm text-ink-500">
          {t('Loading 3D map…', '3D മാപ്പ് ലോഡ് ചെയ്യുന്നു…')}
        </div>
      )}
    </div>
  );
}
