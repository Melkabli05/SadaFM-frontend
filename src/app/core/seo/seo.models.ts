import { InjectionToken } from '@angular/core';

export const DEFAULT_SITE_ORIGIN = 'https://sadafm.com';
export const DEFAULT_OG_IMAGE_PATH = '/og-image-v2.png';
export const DEFAULT_SITE_DESCRIPTION =
  'Practise speaking in live audio rooms on SadaFM. Listen in or join the stage when you are ready.';
export const DEFAULT_OG_IMAGE_ALT = 'SadaFM — Live audio rooms for language practice';

export interface RouteSeoData {
  readonly description?: string;
  readonly robots?: string;
  readonly includeCanonical?: boolean;
  readonly ogType?: 'website' | 'article' | 'profile';
  readonly structuredData?: boolean;
  /** Add FAQPage JSON-LD. Only set where the FAQ is visible on the page. */
  readonly faqStructuredData?: boolean;
  readonly imagePath?: string;
  readonly imageAlt?: string;
}

export const SITE_ORIGIN = new InjectionToken<string>('SITE_ORIGIN', {
  providedIn: 'root',
  factory: () => DEFAULT_SITE_ORIGIN,
});
