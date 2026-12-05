import type { ImageLoaderConfig } from '@angular/common';

/**
 * Serves local images through Vercel Image Optimization (/_vercel/image) so
 * each visitor gets a variant sized for their screen instead of the full-size
 * file. Used by the rooms hero banner.
 *
 * Hobby includes 5,000 image transformations a month and each (image, width)
 * variant is cached after the first request, so the ~40 hero images stay far
 * below the limit. If the quota were ever exhausted, /_vercel/image would
 * answer 402 and the hero image would not render — that has not happened and
 * the variant count makes it unlikely.
 */
export function vercelImageLoader(config: ImageLoaderConfig): string {
  const src = config.src.startsWith('/') ? config.src : `/${config.src}`;
  const width = config.width ?? 800;
  const quality = config.loaderParams?.['quality'] ?? 75;
  return `/_vercel/image?url=${encodeURIComponent(src)}&w=${width}&q=${quality}`;
}
