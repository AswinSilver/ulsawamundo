import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useI18n } from '@/lib/i18n';

export const SITE_NAME = 'ULSAVAM KERALA';
export const DEFAULT_DESCRIPTION =
  "Ulsavams, poorams, velas and perunnals across Kerala's temples and churches: dates, places and a district map. Every entry is checked by hand before it is published.";
export const DEFAULT_OG_IMAGE = '/og-image.png';
export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;

const INDEX_ROBOTS = 'index, follow, max-image-preview:large, max-snippet:-1';
const NOINDEX_ROBOTS = 'noindex, nofollow';

export type OgType = 'website' | 'place';

export interface PageMetaInput {
  /**
   * Page title without the "| ULSAVAM KERALA" suffix. Pass null while the data for
   * a page is still loading (or on error pages) to leave the current title alone.
   */
  title: string | null;
  description?: string;
  /** Canonical path; defaults to the current pathname. Query strings and hashes are always dropped. */
  path?: string;
  /** Absolute or site-relative share image. Defaults to the site card at /og-image.png. */
  image?: string | null;
  imageAlt?: string;
  type?: OgType;
  /** Keeps the page out of search indexes (search results, tracking lookup, error pages). */
  noindex?: boolean;
  /** One schema.org node or an array of nodes, emitted in a single @graph. */
  jsonLd?: Record<string, unknown> | Record<string, unknown>[] | null;
}

export interface CrumbInput {
  name: string;
  path?: string;
}

export function absoluteUrl(value: string, origin: string): string {
  if (/^https?:\/\//i.test(value)) return value;
  return `${origin}${value.startsWith('/') ? '' : '/'}${value}`;
}

/** Canonical path: no query or hash, no trailing slash, /map and /map3d resolve to the home page. */
export function canonicalPath(pathname: string): string {
  let p = (pathname.split(/[?#]/)[0] ?? '/').trim();
  if (!p.startsWith('/')) p = `/${p}`;
  p = p.replace(/\/+$/, '') || '/';
  if (p === '/map' || p === '/map3d') return '/';
  return p;
}

export function breadcrumbJsonLd(origin: string, items: CrumbInput[]): Record<string, unknown> {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      ...(item.path ? { item: absoluteUrl(item.path, origin) } : {}),
    })),
  };
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    el.dataset.seo = 'true';
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.rel = 'canonical';
    el.dataset.seo = 'true';
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function removeCanonical() {
  document.head.querySelectorAll('link[rel="canonical"]').forEach((el) => el.remove());
}

function setJsonLd(text: string) {
  document.head.querySelectorAll('script[data-seo="jsonld"]').forEach((el) => el.remove());
  if (!text) return;
  const script = document.createElement('script');
  script.type = 'application/ld+json';
  script.dataset.seo = 'jsonld';
  script.textContent = text;
  document.head.appendChild(script);
}

/**
 * Keeps the document head in sync with the current page: title, description,
 * canonical link, robots, Open Graph and Twitter cards, and one JSON-LD graph.
 * Everything is derived from real page data; nothing is hard-coded per route.
 */
export function usePageMeta(input: PageMetaInput): void {
  const { lang } = useI18n();
  const location = useLocation();
  const resolvedPath = canonicalPath(input.path ?? location.pathname);
  const jsonLdText = input.jsonLd ? JSON.stringify(input.jsonLd) : '';
  // Serialised key keeps the effect stable even when callers pass fresh objects.
  const key = JSON.stringify([
    input.title,
    input.description ?? '',
    resolvedPath,
    input.image ?? '',
    input.imageAlt ?? '',
    input.type ?? 'website',
    input.noindex ? 1 : 0,
    jsonLdText,
    lang,
  ]);

  useEffect(() => {
    const [title, descriptionInput, path, imageInput, imageAlt, type, noindexFlag, jsonLd] = JSON.parse(key) as [
      string | null,
      string,
      string,
      string,
      string,
      OgType,
      number,
      string,
    ];
    const origin = window.location.origin;
    const noindex = noindexFlag === 1;
    const description = descriptionInput.trim() || DEFAULT_DESCRIPTION;
    const pageTitle = title ? `${title} | ${SITE_NAME}` : document.title;
    if (title) document.title = pageTitle;

    const url = absoluteUrl(path, origin);
    const image = absoluteUrl(imageInput || DEFAULT_OG_IMAGE, origin);
    const alt = imageAlt.trim() || 'ULSAVAM KERALA: Kerala ulsavam and perunnal map';
    const locale = lang === 'ml' ? 'ml_IN' : 'en_IN';
    const alternateLocale = lang === 'ml' ? 'en_IN' : 'ml_IN';

    if (noindex) removeCanonical();
    else upsertCanonical(url);

    upsertMeta('name', 'description', description);
    upsertMeta('name', 'robots', noindex ? NOINDEX_ROBOTS : INDEX_ROBOTS);

    upsertMeta('property', 'og:site_name', SITE_NAME);
    upsertMeta('property', 'og:type', type);
    upsertMeta('property', 'og:title', pageTitle);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:url', url);
    upsertMeta('property', 'og:image', image);
    upsertMeta('property', 'og:image:width', String(OG_IMAGE_WIDTH));
    upsertMeta('property', 'og:image:height', String(OG_IMAGE_HEIGHT));
    upsertMeta('property', 'og:image:alt', alt);
    upsertMeta('property', 'og:locale', locale);
    upsertMeta('property', 'og:locale:alternate', alternateLocale);

    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', pageTitle);
    upsertMeta('name', 'twitter:description', description);
    upsertMeta('name', 'twitter:image', image);
    upsertMeta('name', 'twitter:image:alt', alt);

    setJsonLd(jsonLd);
  }, [key, lang]);
}
