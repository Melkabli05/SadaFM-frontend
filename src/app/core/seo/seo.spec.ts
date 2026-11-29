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

@Component({ selector: 'app-seo-test-home', template: '<h1>Home</h1>' })
class DummyHome {}

@Component({ selector: 'app-seo-test-rooms', template: '<h1>Rooms</h1>' })
class DummyRooms {}

@Component({ selector: 'app-seo-test-not-found', template: '<h1>Not found</h1>' })
class DummyNotFound {}

describe('seo.utils', () => {
  it('normalizes site origins safely and falls back on malformed values', () => {
    expect(normalizeSiteOrigin('https://SadaFM.example/some/path?x=1')).toBe('https://SadaFM.example');
    expect(normalizeSiteOrigin('javascript:alert(1)')).toBe('https://SadaFM-mocha.vercel.app');
    expect(normalizeSiteOrigin('')).toBe('https://SadaFM-mocha.vercel.app');
  });

  it('builds canonical URLs without query params, hash fragments, or trailing slashes', () => {
    expect(normalizeCanonicalPath('/?next=/rooms#top')).toBe('/');
    expect(buildCanonicalUrl('https://SadaFM-mocha.vercel.app/', '/?code=1&state=2')).toBe(
      'https://SadaFM-mocha.vercel.app/',
    );
    expect(buildCanonicalUrl('https://SadaFM-mocha.vercel.app', '/rooms/?lang=es')).toBe(
      'https://SadaFM-mocha.vercel.app/rooms',
    );
    expect(buildAbsoluteAssetUrl('https://SadaFM-mocha.vercel.app', '/og-image.png')).toBe(
      'https://SadaFM-mocha.vercel.app/og-image.png',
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
      'https://SadaFM-mocha.vercel.app',
      'Live audio practice rooms.',
    );
    const serialized = JSON.stringify(ld);
    expect(serialized).toContain('Organization');
    expect(serialized).toContain('WebSite');
    expect(serialized).not.toContain('SearchAction');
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
        { provide: SITE_ORIGIN, useValue: 'https://SadaFM-mocha.vercel.app' },
        provideRouter([
          {
            path: '',
            pathMatch: 'full',
            title: 'Practice a language by talking',
            data: {
              seo: {
                description:
                  'Practice speaking languages in live audio rooms on SadaFM. Listen in or join on stage anytime.',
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

    expect(title.getTitle()).toBe('Practice a language by talking · SadaFM');
    expect(meta.getTag('name="robots"')?.content).toBe('index, follow');
    expect(meta.getTag('property="og:url"')?.content).toBe('https://SadaFM-mocha.vercel.app/');
    expect(meta.getTag('property="og:image"')?.content).toBe(
      'https://SadaFM-mocha.vercel.app/og-image.png',
    );
    expect(meta.getTag('name="twitter:card"')?.content).toBe('summary_large_image');

    const canonical = doc.head.querySelector('link[rel="canonical"]');
    expect(canonical?.getAttribute('href')).toBe('https://SadaFM-mocha.vercel.app/');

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
