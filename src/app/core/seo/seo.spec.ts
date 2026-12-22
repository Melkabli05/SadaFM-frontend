import { DOCUMENT } from '@angular/common';
import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { provideRouter, Router, TitleStrategy } from '@angular/router';
import { AppTitleStrategy } from '../routing/app-title-strategy';
import { SeoService } from './seo';
import { RouteSeoData, SITE_ORIGIN } from './seo.models';
import {
  buildAbsoluteAssetUrl,
  buildCanonicalUrl,
  buildHomeStructuredData,
  normalizeCanonicalPath,
  normalizeSiteOrigin,
  serializeJsonLd,
} from './seo.utils';
import { PUBLIC_ROUTES } from '../../features/public/public.routes';

@Component({ selector: 'app-seo-test-home', template: '<h1>Home</h1>' })
class DummyHome {}

@Component({ selector: 'app-seo-test-rooms', template: '<h1>Rooms</h1>' })
class DummyRooms {}

@Component({ selector: 'app-seo-test-not-found', template: '<h1>Not found</h1>' })
class DummyNotFound {}

describe('seo.utils', () => {
  it('normalizes site origins safely and falls back on malformed values', () => {
    expect(normalizeSiteOrigin('https://SadaFM.example/some/path?x=1')).toBe('https://sadafm.example');
    expect(normalizeSiteOrigin('javascript:alert(1)')).toBe('https://sadafm.com');
    expect(normalizeSiteOrigin('')).toBe('https://sadafm.com');
  });

  it('builds canonical URLs without query params, hash fragments, or trailing slashes', () => {
    expect(normalizeCanonicalPath('/?next=/rooms#top')).toBe('/');
    expect(buildCanonicalUrl('https://sadafm.com/', '/?code=1&state=2')).toBe(
      'https://sadafm.com/',
    );
    expect(buildCanonicalUrl('https://sadafm.com', '/rooms/?lang=es')).toBe(
      'https://sadafm.com/rooms',
    );
    expect(buildAbsoluteAssetUrl('https://sadafm.com', '/og-image-v3.png')).toBe(
      'https://sadafm.com/og-image-v3.png',
    );
  });

  it('escapes HTML angle brackets and ampersands in JSON-LD output', () => {
    const raw = serializeJsonLd({ name: '</script><script>alert(1)&' });
    expect(raw).not.toContain('<');
    expect(raw).not.toContain('>');
    expect(raw).toContain('\\u003c/script\\u003e');
  });

  it('builds valid Organization + WebSite JSON-LD without fabricated SearchAction', () => {
    const ld = buildHomeStructuredData(
      'https://sadafm.com',
      'Live audio practice rooms.',
    );
    const serialized = JSON.stringify(ld);
    expect(serialized).toContain('Organization');
    expect(serialized).toContain('WebSite');
    expect(serialized).toContain('WebApplication');
    expect(serialized).toContain('EducationalApplication');
    expect(serialized).not.toContain('SearchAction');
  });
});

describe('public SEO routes', () => {
  it('exposes only indexable public pages with canonical and structured data', () => {
    expect(PUBLIC_ROUTES.map((route) => route.path)).toEqual(['', 'about', 'privacy']);
    for (const route of PUBLIC_ROUTES) {
      const seo = route.data?.['seo'] as RouteSeoData | undefined;
      expect(seo?.robots).toBe('index, follow');
      expect(seo?.includeCanonical).toBe(true);
      expect(seo?.structuredData).toBe(true);
      expect(typeof route.title).toBe('string');
      expect(route.title?.length).toBeGreaterThan(0);
    }
  });
});

describe('SeoService', () => {
  let router: Router;
  let meta: Meta;
  let title: Title;
  let doc: Document;
  let seo: SeoService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: SITE_ORIGIN, useValue: 'https://sadafm.com' },
        provideRouter([
          {
            path: '',
            pathMatch: 'full',
            title: 'SadaFM — Practise a language by talking',
            data: {
              seo: {
                description:
                  'Practise speaking in live audio rooms on SadaFM. Listen in or join the stage when you are ready.',
                robots: 'index, follow',
                includeCanonical: true,
                ogType: 'website',
                structuredData: true,
              } satisfies RouteSeoData,
            },
            component: DummyHome,
          },
          {
            path: 'rooms',
            title: 'Live rooms',
            data: {
              seo: {
                description: 'Browse live language rooms on SadaFM.',
                robots: 'noindex, nofollow',
                includeCanonical: false,
              } satisfies RouteSeoData,
            },
            component: DummyRooms,
          },
          {
            path: '**',
            title: 'Page not found',
            data: {
              seo: {
                description: 'This page could not be found on SadaFM.',
                robots: 'noindex, nofollow',
                includeCanonical: false,
              } satisfies RouteSeoData,
            },
            component: DummyNotFound,
          },
        ]),
        { provide: TitleStrategy, useExisting: AppTitleStrategy },
      ],
    });

    router = TestBed.inject(Router);
    meta = TestBed.inject(Meta);
    title = TestBed.inject(Title);
    doc = TestBed.inject(DOCUMENT);
    seo = TestBed.inject(SeoService);
    seo.init();
  });

  afterEach(() => {
    doc.head.querySelector('link[rel="canonical"]')?.remove();
    doc.head.querySelector('script[data-SadaFM-seo="jsonld"]')?.remove();
  });

  it('publishes indexable metadata, canonical, OG tags, and JSON-LD on /', async () => {
    await router.navigateByUrl('/?next=/rooms');

    expect(title.getTitle()).toBe('SadaFM — Practise a language by talking');
    expect(meta.getTag('name="robots"')?.content).toBe('index, follow');
    expect(meta.getTag('property="og:url"')?.content).toBe('https://sadafm.com/');
    expect(meta.getTag('property="og:image"')?.content).toBe(
      'https://sadafm.com/og-image-v3.png',
    );
    expect(meta.getTag('name="twitter:card"')?.content).toBe('summary_large_image');

    const canonical = doc.head.querySelector('link[rel="canonical"]');
    expect(canonical?.getAttribute('href')).toBe('https://sadafm.com/');

    const jsonLdEl = doc.head.querySelector('script[data-SadaFM-seo="jsonld"]');
    expect(jsonLdEl?.textContent).toContain('Organization');
    expect(jsonLdEl?.textContent).toContain('WebSite');
  });

  it('sets noindex, removes canonical, and strips JSON-LD on private and 404 routes', async () => {
    await router.navigateByUrl('/');
    expect(doc.head.querySelector('link[rel="canonical"]')).not.toBeNull();
    expect(doc.head.querySelector('script[data-SadaFM-seo="jsonld"]')).not.toBeNull();

    await router.navigateByUrl('/rooms');
    expect(title.getTitle()).toBe('Live rooms · SadaFM');
    expect(meta.getTag('name="robots"')?.content).toBe('noindex, nofollow');
    expect(doc.head.querySelector('link[rel="canonical"]')).toBeNull();
    expect(meta.getTag('property="og:url"')).toBeNull();
    expect(doc.head.querySelector('script[data-SadaFM-seo="jsonld"]')).toBeNull();

    await router.navigateByUrl('/definitely-missing-url');
    expect(title.getTitle()).toBe('Page not found · SadaFM');
    expect(meta.getTag('name="robots"')?.content).toBe('noindex, nofollow');
    expect(doc.head.querySelector('link[rel="canonical"]')).toBeNull();
  });
});
