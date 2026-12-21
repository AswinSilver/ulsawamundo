/** Read a CSS colour token ("r g b") from the element's resolved theme. */
export function readTokenTriple(token: string, el?: Element | null): [number, number, number] {
  if (typeof document === 'undefined') return [0, 0, 0];
  const target = el ?? document.documentElement;
  const raw = getComputedStyle(target).getPropertyValue(token).trim();
  const parts = raw.split(/\s+/).map(Number);
  if (parts.length < 3 || parts.slice(0, 3).some((n) => !Number.isFinite(n))) return [0, 0, 0];
  return [parts[0], parts[1], parts[2]];
}

/** Token as a CSS `rgb(r, g, b)` string, for SVG attributes and Leaflet options. */
export function tokenColor(token: string, el?: Element | null): string {
  const [r, g, b] = readTokenTriple(token, el);
  return `rgb(${r}, ${g}, ${b})`;
}

/** Token as a 0xRRGGBB integer, for Three.js colours. */
export function tokenHexInt(token: string, el?: Element | null): number {
  const [r, g, b] = readTokenTriple(token, el);
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
}

/** Token as a CSS `rgba(r, g, b, alpha)` string, for chart grids and hairlines. */
export function tokenRgba(token: string, alpha: number, el?: Element | null): string {
  const [r, g, b] = readTokenTriple(token, el);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
