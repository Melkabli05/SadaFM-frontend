import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { avatarChipClassFor } from '../../utils/avatar-chip.utils';

export type UserAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl';

const SIZE_PX: Record<UserAvatarSize, number> = {
  xs: 24,
  sm: 32,
  md: 40,
  lg: 48,
  xl: 64,
  '2xl': 96,
  '3xl': 120,
};

/** First letter/number grapheme of a word, Unicode- and Arabic-safe. */
function firstLetter(word: string): string {
  const segmenter =
    typeof Intl !== 'undefined' && 'Segmenter' in Intl
      ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
      : null;
  const graphemes = segmenter
    ? Array.from(segmenter.segment(word), (part) => part.segment)
    : Array.from(word);
  return graphemes.find((grapheme) => /[\p{L}\p{N}]/u.test(grapheme)) ?? '';
}

/**
 * The one shared user avatar for SadaFM.
 *
 * Minimal API: `src`, `name`, `size`, `alt`. Renders the photo when
 * available (error falls back, and a new `src` retries), otherwise
 * initials derived from `name`, tinted by `chipClass` or a
 * deterministic colour from `seed`.
 *
 * Sizes: xs 24, sm 32, md 40, lg 48, xl 64, 2xl 96, 3xl 120 (px).
 * Omit `size` when the consumer styles the host itself (existing
 * surfaces such as the 44px user-list row keep their exact size).
 *
 * Composition: indicators (live dot, mic, type badge, crown) stay
 * outside the avatar — siblings positioned by the consumer's shell,
 * or projected with the `avatarBadge` attribute. The avatar itself
 * is never interactive; label the surrounding control.
 *
 * Decorative by default (`alt=""`); pass `alt` only when the photo
 * itself carries meaning not present in adjacent text.
 */
@Component({
  selector: 'app-user-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'user-avatar',
    '[class]': 'sizeClass()',
  },
  templateUrl: './user-avatar.html',
  styleUrl: './user-avatar.scss',
})
export class UserAvatar {
  /** Photo URL. */
  readonly src = input<string | null | undefined>(null);
  /** @deprecated Use `src`. Kept for existing consumers. */
  readonly avatarUrl = input<string | null | undefined>(null);
  /** Display name used to derive fallback initials. */
  readonly name = input('');
  readonly size = input<UserAvatarSize | null>(null);
  readonly alt = input('');
  /** Explicit fallback text; takes precedence over name-derived initials. */
  readonly fallbackText = input('');
  /** 1 = first initial only, 2 = first + second word initials (profile). */
  readonly initialCount = input<1 | 2>(1);
  /** Explicit avatar-chip-* class; takes precedence over seed. */
  readonly chipClass = input('');
  /** Stable id used to pick a deterministic chip colour. */
  readonly seed = input('');
  readonly loading = input<'eager' | 'lazy'>('eager');

  private readonly failedUrl = signal<string | null>(null);
  readonly visibleAvatarUrl = computed(() => {
    const url = this.src() ?? this.avatarUrl();
    return url && this.failedUrl() !== url ? url : null;
  });

  readonly sizeClass = computed(() => (this.size() ? `avatar-size-${this.size()}` : ''));
  readonly sizePx = computed(() => (this.size() ? SIZE_PX[this.size() as UserAvatarSize] : null));

  readonly resolvedFallback = computed(() => {
    const explicit = this.fallbackText().trim();
    if (explicit) return explicit;
    const parts = this.name().trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '';
    const first = firstLetter(parts[0] ?? '');
    if (this.initialCount() === 2 && parts.length >= 2) {
      return `${first}${firstLetter(parts[1] ?? '')}`.toUpperCase();
    }
    return first.toUpperCase();
  });

  readonly resolvedChipClass = computed(() => {
    if (this.chipClass()) return this.chipClass();
    return this.seed() ? avatarChipClassFor(this.seed()) : '';
  });

  onImageError(url: string): void {
    this.failedUrl.set(url);
  }
}
