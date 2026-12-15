export interface GifItem {
  readonly id: string;
  /** Authoritative provider slug; numeric legacy IDs are not valid for lookups. */
  readonly providerId?: string;
  readonly previewUrl: string;
  /** A static provider rendition, when available. */
  readonly stillUrl?: string;
  readonly url: string;
  readonly title: string;
  /** Feed rendition size, so the chat can reserve space and avoid layout shift. */
  readonly width?: number;
  readonly height?: number;
}
