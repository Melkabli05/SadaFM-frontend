import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { isAllowedKlipyUrl } from '../../../dm/utils/dm.utils';
import { gifRenditionSize } from '../../utils/chats.utils';
import { ChatGifPlayback } from '../../data-access/chat-gif-playback';

export interface ChatGif {
  providerId: string;
  url: string;
  previewUrl?: string | null;
  stillUrl?: string | null;
  altText?: string | null;
  width?: number | null;
  height?: number | null;
  previewWidth?: number | null;
  previewHeight?: number | null;
}

interface GifRendition {
  readonly url: string;
  readonly width: number | null;
  readonly height: number | null;
}

function rendition(
  gif: ChatGif,
  value: string | null | undefined,
  format: RegExp,
): GifRendition | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!isAllowedKlipyUrl(value) || !format.test(url.pathname)) {
      return null;
    }
    const size =
      value === gif.url
        ? gifRenditionSize(gif.url, value, gif.width, gif.height)
        : gifRenditionSize(gif.previewUrl ?? '', value, gif.previewWidth, gif.previewHeight);
    return { url: url.href, ...size };
  } catch {
    return null;
  }
}

const STILL_FORMAT = /\.(?:png|jpe?g)$/i;
const ANIMATED_FORMAT = /\.gif$/i;

@Component({
  selector: 'app-chat-gif-media',
  imports: [MatIconModule],
  templateUrl: './chat-gif-media.html',
  styleUrl: './chat-gif-media.scss',
})
export class ChatGifMedia {
  readonly gif = input.required<ChatGif>();
  readonly compact = input(false);
  readonly autoplay = input(false);
  readonly frameChanged = output<void>();
  protected readonly description = computed(() => this.gif().altText || 'GIF');

  private readonly media = computed(() => {
    const gif = this.gif();
    return {
      animated:
        rendition(gif, gif.url, ANIMATED_FORMAT) ?? rendition(gif, gif.previewUrl, ANIMATED_FORMAT),
      poster:
        rendition(gif, gif.stillUrl, STILL_FORMAT) ??
        rendition(gif, gif.previewUrl, STILL_FORMAT) ??
        rendition(gif, gif.url, STILL_FORMAT),
    };
  });

  private readonly coordinator =
    inject(ChatGifPlayback, { optional: true }) ?? new ChatGifPlayback();
  private readonly owner = Symbol('gif');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);

  private readonly animationUrl = computed(() => this.media().animated?.url);
  private readonly posterUrl = computed(() => this.media().poster?.url);
  private readonly measured = linkedSignal({
    source: computed(() => this.animationUrl() ?? this.posterUrl()),
    computation: (): number | null => null,
  });

  protected readonly ratio = computed(() => {
    const { animated, poster } = this.media();
    if (animated?.width && animated.height) return animated.width / animated.height;
    if (this.measured() !== null) return this.measured();
    if (poster?.width && poster.height) return poster.width / poster.height;
    return null;
  });

  protected onImageLoad(url: string, image: HTMLImageElement): void {
    if (
      this.compact() ||
      url !== this.image()?.url ||
      url !== (this.animationUrl() ?? this.posterUrl()) ||
      !image.naturalWidth ||
      !image.naturalHeight ||
      this.measured() !== null
    )
      return;
    const before = this.ratio() ?? 1;
    this.measured.set(image.naturalWidth / image.naturalHeight);
    if (this.ratio() !== before) this.frameChanged.emit();
  }

  private readonly autoplayPaused = linkedSignal({
    source: this.animationUrl,
    computation: () => false,
  });
  private readonly animationFailed = linkedSignal({
    source: this.animationUrl,
    computation: () => false,
  });
  private readonly posterFailed = linkedSignal({
    source: this.posterUrl,
    computation: () => false,
  });
  private readonly reducedMotion = signal(true);

  private readonly manuallyPlaying = computed(() => {
    const active = this.coordinator.active();
    return active?.owner === this.owner && active.url === this.animationUrl();
  });
  protected readonly playing = computed(
    () =>
      this.manuallyPlaying() ||
      (this.autoplay() &&
        !!this.animationUrl() &&
        !this.reducedMotion() &&
        !this.autoplayPaused() &&
        !this.animationFailed()),
  );
  protected readonly failed = this.animationFailed.asReadonly();
  protected readonly canPlay = computed(() => this.media().animated !== null);
  protected readonly actionLabel = computed(() => {
    const action = this.playing() ? 'Pause GIF' : this.failed() ? 'Retry GIF' : 'Play GIF';
    const title = this.gif().altText?.trim();
    return title && title !== 'GIF' ? `${action}: ${title}` : action;
  });
  protected readonly actionIcon = computed(() => {
    if (this.playing()) return 'pause';
    return this.failed() ? 'refresh' : 'play_arrow';
  });
  protected readonly image = computed(() => {
    const { animated, poster } = this.media();
    return this.playing() ? animated : this.posterFailed() ? null : poster;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.coordinator.stop(this.owner));
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;

    effect((onCleanup) => {
      if (!this.autoplay()) return;
      const query = this.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
      if (!query) return;
      const update = () => this.reducedMotion.set(query.matches);
      update();
      query.addEventListener('change', update);
      onCleanup(() => query.removeEventListener('change', update));
    });

    // Only manually started playback needs a viewport watcher. Like room
    // comments, autoplay uses the image's native lazy loading.
    effect((onCleanup) => {
      if (!this.manuallyPlaying()) return;
      const observer =
        typeof IntersectionObserver === 'undefined'
          ? null
          : new IntersectionObserver(([entry]) => {
              if (entry && !entry.isIntersecting) this.coordinator.stop(this.owner);
            });
      observer?.observe(this.host);
      const stopWhenHidden = () => {
        if (this.document.hidden) this.coordinator.stop(this.owner);
      };
      this.document.addEventListener('visibilitychange', stopWhenHidden);
      onCleanup(() => {
        observer?.disconnect();
        this.document.removeEventListener('visibilitychange', stopWhenHidden);
      });
    });
  }

  private heldPointer: number | null = null;

  protected onRecognizedHold(event: Event): void {
    if (event instanceof CustomEvent && typeof event.detail === 'number') {
      this.heldPointer = event.detail;
    }
  }

  protected clearPointerHold(): void {
    this.heldPointer = null;
  }

  protected toggle(event: MouseEvent): void {
    if (event.detail > 0) {
      const held = this.heldPointer;
      this.heldPointer = null;
      // Only a pointer click belonging to the recognized hold is consumed.
      // Keyboard/assistive clicks are not blocked, and a new pointerdown
      // clears this marker even if the previous up/click hit a menu backdrop.
      if (
        held !== null &&
        (!('pointerId' in event) || event.pointerId === held || event.pointerId === 0)
      )
        return;
    }
    if (this.playing()) {
      this.autoplayPaused.set(true);
      this.coordinator.stop(this.owner);
      return;
    }
    const animated = this.media().animated;
    if (!animated) return;
    this.autoplayPaused.set(true);
    this.animationFailed.set(false);
    this.coordinator.play(this.owner, animated.url);
  }

  protected onImageError(url: string): void {
    if (this.image()?.url !== url) return;
    if (this.playing()) {
      this.coordinator.stop(this.owner);
      this.animationFailed.set(true);
    } else {
      this.posterFailed.set(true);
    }
  }
}
