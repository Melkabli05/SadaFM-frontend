import { InjectionToken } from '@angular/core';

export const DEFAULT_SITE_ORIGIN = 'https://jtalk-mocha.vercel.app';
export const DEFAULT_OG_IMAGE_PATH = '/og-image.png';
export const DEFAULT_OG_IMAGE_ALT =
  'Jtalk — Learn a language by talking in live audio practice rooms';

export interface RouteSeoData {
  readonly description?: string;
  readonly robots?: string;
  readonly includeCanonical?: boolean;
  readonly ogType?: 'website' | 'article' | 'profile';
  readonly structuredData?: boolean;
  readonly imagePath?: string;
  readonly imageAlt?: string;
}

export const SITE_ORIGIN = new InjectionToken<string>('SITE_ORIGIN', {
  providedIn: 'root',
  factory: () => DEFAULT_SITE_ORIGIN,
});
