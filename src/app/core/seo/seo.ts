import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, Service } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Meta } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { APP_BRAND_NAME, formatDocumentTitle } from '../routing/app-title-strategy';
import {
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_PATH,
  type RouteSeoData,
  SITE_ORIGIN,
} from './seo.models';
import {
  buildAbsoluteAssetUrl,
  buildCanonicalUrl,
  buildHomeStructuredData,
  normalizeSiteOrigin,
  serializeJsonLd,
} from './seo.utils';

const DEFAULT_DESCRIPTION =
  'Practise speaking in live audio rooms on SadaFM. Listen in or join the stage when you are ready.';
const DEFAULT_ROBOTS = 'index, follow';
const JSON_LD_SELECTOR = 'script[type="application/ld+json"][data-SadaFM-seo="jsonld"]';

function collectRouteSeoData(snapshot: ActivatedRouteSnapshot): RouteSeoData {
  let merged: RouteSeoData = {};
  let current: ActivatedRouteSnapshot | null = snapshot;
  while (current) {
    const seoCandidate: unknown = current.data?.['seo'];
    if (seoCandidate && typeof seoCandidate === 'object') {
      merged = { ...merged, ...(seoCandidate as RouteSeoData) };
    }
    current = current.firstChild;
  }
  return merged;
}

function collectRouteTitle(snapshot: ActivatedRouteSnapshot): string | undefined {
  let deepestTitle: string | undefined;
  let current: ActivatedRouteSnapshot | null = snapshot;
  while (current) {
    if (typeof current.title === 'string' && current.title.trim().length > 0) {
      deepestTitle = current.title;
    }
    current = current.firstChild;
  }
  return deepestTitle;
}

@Service()
export class SeoService {
  private readonly document = inject(DOCUMENT);
  private readonly meta = inject(Meta);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly siteOrigin = normalizeSiteOrigin(inject(SITE_ORIGIN));
  private initialized = false;

  init(): void {
    if (this.initialized) return;
    this.initialized = true;
    this.applyCurrentRoute();
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => {
        this.applyCurrentRoute(event.urlAfterRedirects);
      });
  }

  applyCurrentRoute(explicitUrl?: string): void {
    const rootSnapshot = this.router.routerState.snapshot.root;
    const seo = collectRouteSeoData(rootSnapshot);
    const pageTitle = formatDocumentTitle(collectRouteTitle(rootSnapshot));
    const description = seo.description?.trim() || DEFAULT_DESCRIPTION;
    const robots = seo.robots?.trim() || DEFAULT_ROBOTS;
    const includeCanonical = seo.includeCanonical === true && !robots.includes('noindex');
    const ogType = seo.ogType ?? 'website';
    const imageUrl = buildAbsoluteAssetUrl(
      this.siteOrigin,
      seo.imagePath ?? DEFAULT_OG_IMAGE_PATH,
    );
    const imageAlt = seo.imageAlt ?? DEFAULT_OG_IMAGE_ALT;

    if (!this.document.documentElement.lang) {
      this.document.documentElement.lang = 'en';
    }

    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ name: 'robots', content: robots });

    this.meta.updateTag({ property: 'og:title', content: pageTitle });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ property: 'og:type', content: ogType });
    this.meta.updateTag({ property: 'og:site_name', content: APP_BRAND_NAME });
    this.meta.updateTag({ property: 'og:locale', content: 'en_GB' });
    this.meta.updateTag({ property: 'og:image', content: imageUrl });
    this.meta.updateTag({ property: 'og:image:type', content: 'image/png' });
    this.meta.updateTag({ property: 'og:image:width', content: '1200' });
    this.meta.updateTag({ property: 'og:image:height', content: '630' });
    this.meta.updateTag({ property: 'og:image:alt', content: imageAlt });

    this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    this.meta.updateTag({ name: 'twitter:title', content: pageTitle });
    this.meta.updateTag({ name: 'twitter:description', content: description });
    this.meta.updateTag({ name: 'twitter:image', content: imageUrl });
    this.meta.updateTag({ name: 'twitter:image:alt', content: imageAlt });

    if (includeCanonical) {
      const canonicalUrl = buildCanonicalUrl(this.siteOrigin, explicitUrl ?? this.router.url);
      this.upsertCanonicalLink(canonicalUrl);
      this.meta.updateTag({ property: 'og:url', content: canonicalUrl });
    } else {
      this.removeCanonicalLink();
      this.meta.removeTag('property="og:url"');
    }

    if (seo.structuredData === true && !robots.includes('noindex')) {
      this.upsertJsonLd(
        buildHomeStructuredData(this.siteOrigin, description, seo.faqStructuredData === true),
      );
    } else {
      this.removeJsonLd();
    }
  }

  private upsertCanonicalLink(href: string): void {
    const head = this.document.head;
    if (!head) return;
    let link = head.querySelector('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      head.appendChild(link);
    }
    link.setAttribute('href', href);
  }

  private removeCanonicalLink(): void {
    const links = this.document.head?.querySelectorAll('link[rel="canonical"]');
    if (!links) return;
    for (const link of Array.from(links)) {
      link.remove();
    }
  }

  private upsertJsonLd(payload: unknown): void {
    const head = this.document.head;
    if (!head) return;
    let script = head.querySelector(JSON_LD_SELECTOR);
    if (!script) {
      script = this.document.createElement('script');
      script.setAttribute('type', 'application/ld+json');
      script.setAttribute('data-SadaFM-seo', 'jsonld');
      head.appendChild(script);
    }
    script.textContent = serializeJsonLd(payload);
  }

  private removeJsonLd(): void {
    const scripts = this.document.head?.querySelectorAll(JSON_LD_SELECTOR);
    if (!scripts) return;
    for (const script of Array.from(scripts)) {
      script.remove();
    }
  }
}
