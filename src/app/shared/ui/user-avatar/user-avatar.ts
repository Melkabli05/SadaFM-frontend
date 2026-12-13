import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { avatarChipClassFor } from '../../utils/avatar-chip.utils';

/**
 * The one shared user avatar for SadaFM.
 *
 * Renders the photo when available (with error fallback), otherwise
 * initials derived from `name` (or explicit `fallbackText`), tinted by
 * `chipClass` or a deterministic colour from `seed`.
 *
 * Sizing stays with the consumer: style the host element
 * (`app-user-avatar` / a class on it) for width, height and font-size.
 * Badges/status dots are siblings positioned by the consumer's shell,
 * or projected with the `avatarBadge` attribute.
 *
 * Decorative by default (`alt=""`); consumers label the surrounding
 * control or pass `aria-hidden` as before.
 */
@Component({
  selector: 'app-user-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'user-avatar',
  },
  templateUrl: './user-avatar.html',
  styleUrl: './user-avatar.scss',
})
export class UserAvatar {
  readonly avatarUrl = input<string | null | undefined>(null);
  /** Display name used to derive fallback initials when no fallbackText. */
  readonly name = input('');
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
    const url = this.avatarUrl();
    return url && this.failedUrl() !== url ? url : null;
  });

  readonly resolvedFallback = computed(() => {
    const explicit = this.fallbackText().trim();
    if (explicit) return explicit;
    const parts = this.name().trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '';
    const first = Array.from(parts[0] ?? '')[0] ?? '';
    if (this.initialCount() === 2 && parts.length >= 2) {
      const second = Array.from(parts[1] ?? '')[0] ?? '';
      return `${first}${second}`.toUpperCase();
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
