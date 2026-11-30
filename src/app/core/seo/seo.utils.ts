import { DEFAULT_SITE_ORIGIN } from './seo.models';

export function normalizeSiteOrigin(
  raw: string | undefined | null,
  fallback: string = DEFAULT_SITE_ORIGIN,
): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // Fall back to default origin if configured URL is invalid.
  }
  return fallback;
}

export function normalizeCanonicalPath(urlPath: string | undefined | null): string {
  const withoutHash = (urlPath ?? '/').split('#')[0] ?? '/';
  const withoutQuery = withoutHash.split('?')[0] ?? '/';
  if (!withoutQuery || withoutQuery === '/') {
    return '/';
  }
  const ensuredLeading = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
  return ensuredLeading.replace(/\/+$/, '') || '/';
}

export function buildCanonicalUrl(origin: string, urlPath: string | undefined | null): string {
  const safeOrigin = normalizeSiteOrigin(origin);
  const path = normalizeCanonicalPath(urlPath);
  return `${safeOrigin}${path}`;
}

export function buildAbsoluteAssetUrl(origin: string, assetPath: string): string {
  const safeOrigin = normalizeSiteOrigin(origin);
  if (assetPath.startsWith('https://') || assetPath.startsWith('http://')) {
    return assetPath;
  }
  const cleanPath = assetPath.startsWith('/') ? assetPath : `/${assetPath}`;
  return `${safeOrigin}${cleanPath}`;
}

export function serializeJsonLd(payload: unknown): string {
  return JSON.stringify(payload)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

export function buildHomeStructuredData(
  origin: string,
  description: string,
): Readonly<Record<string, unknown>> {
  const safeOrigin = normalizeSiteOrigin(origin);
  const homeUrl = `${safeOrigin}/`;
  const orgId = `${safeOrigin}/#organization`;
  const siteId = `${safeOrigin}/#website`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': orgId,
        name: 'SadaFM',
        url: homeUrl,
        logo: {
          '@type': 'ImageObject',
          url: `${safeOrigin}/icons/icon-512x512.png`,
          width: 512,
          height: 512,
        },
      },
      {
        '@type': 'WebSite',
        '@id': siteId,
        name: 'SadaFM',
        url: homeUrl,
        description,
        inLanguage: 'en',
        publisher: {
          '@id': orgId,
        },
      },
      {
        '@type': 'WebApplication',
        '@id': `${safeOrigin}/#webapp`,
        name: 'SadaFM',
        url: homeUrl,
        description,
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'Web',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      },
    ],
  };
}
