import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import type { ChatGif } from '../../data-access/chats.api';
import { gifRenditionSize } from '../../utils/gif-rendition-size';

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
    if (
      url.origin !== 'https://static.klipy.com' ||
      url.username ||
      url.password ||
      !format.test(url.pathname)
    ) {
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
  imports: [MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './chat-gif-media.html',
  styleUrl: './chat-gif-media.scss',
})
export class ChatGifMedia {
  readonly gif = input.required<ChatGif>();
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

  // No animation is requested until someone chooses Play, regardless of the
  // motion preference. Reusing the view for another attachment resets playback.
  private readonly playback = linkedSignal({
    source: this.media,
    computation: () => ({ playing: false, failed: false, posterFailed: false }),
  });

  protected readonly playing = computed(() => this.playback().playing);
  protected readonly failed = computed(() => this.playback().failed);
  protected readonly canPlay = computed(() => this.media().animated !== null);
  protected readonly image = computed(() => {
    const { animated, poster } = this.media();
    const playback = this.playback();
    return playback.playing ? animated : playback.posterFailed ? null : poster;
  });

  protected toggle(): void {
    this.playback.update((state) => ({ ...state, playing: !state.playing, failed: false }));
  }

  protected onImageError(url: string): void {
    if (this.image()?.url !== url) return;
    if (this.playing()) {
      this.playback.update((state) => ({ ...state, playing: false, failed: true }));
    } else {
      this.playback.update((state) => ({ ...state, posterFailed: true }));
    }
  }
}
