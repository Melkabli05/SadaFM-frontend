import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type CountBadgeTone = 'neutral' | 'primary' | 'error' | 'positive' | 'muted';
export type CountBadgeStatus = 'live' | 'ended' | 'unread';
export type CountBadgeSize = 'sm' | 'md' | 'lg';
export type CountBadgeVariant = 'pill' | 'inline' | 'dot';

const STATUS_DEFAULTS: Record<
  CountBadgeStatus,
  { readonly tone: CountBadgeTone; readonly dot: boolean; readonly label: string }
> = {
  live: { tone: 'positive', dot: true, label: 'Live now' },
  ended: { tone: 'muted', dot: false, label: 'Room ended' },
  unread: { tone: 'primary', dot: true, label: 'Unread' },
};

/**
 * The one shared count / status pill for SadaFM.
 *
 * Minimal API: `count` (capped at `99+`, hidden at zero), `label`
 * (suffix after the count, or the sole text), `tone` and `dot`.
 * `status` (`live` / `ended` / `unread`) is a preset for tone, dot
 * and default label — a separate status pill would render the same
 * pill/dot/label, so it lives here; explicit `tone` / `dot` /
 * `label` inputs override the preset. `prefix` covers overflow
 * counts such as `+3`.
 *
 * `variant="pill"` (default) is the filled capsule; `variant="inline"`
 * is the background-free cue for metadata lines (inherits font,
 * tone colours text and dot); `variant="dot"` renders only the dot.
 * `size` is `sm` (16px tab badge), `md` (24px, default) or `lg`
 * (32px avatar overflow).
 *
 * The badge is never interactive. When it sits inside a control that
 * already names the count/status, mark the host `aria-hidden`;
 * otherwise pass `ariaLabel` and the host becomes `role="img"` with
 * that label (required for a meaningful dot-only badge). Consumers
 * may override `--count-badge-bg`, `--count-badge-color`,
 * `--count-badge-dot-color`, `--count-badge-font`,
 * `--count-badge-font-size`, `--count-badge-font-weight`, `--count-badge-padding-inline` and
 * `--count-badge-shadow` on the host.
 */
@Component({
  selector: 'app-count-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.role]': "ariaLabel() ? 'img' : null",
    '[attr.aria-label]': 'ariaLabel()',
    '[attr.data-status]': 'status()',
  },
  templateUrl: './count-badge.html',
  styleUrl: './count-badge.scss',
})
export class CountBadge {
  /** Count to show, capped at `99+`; zero/negative/null hides it. */
  readonly count = input<number | null | undefined>(null);
  /** Text after the count, or the sole text when there is no count. */
  readonly label = input<string | null | undefined>(null);
  /** Text glued before the count, e.g. `+` for avatar overflow. */
  readonly prefix = input<string | null | undefined>(null);
  /** Colour pair; defaults from `status`, else `neutral`. */
  readonly tone = input<CountBadgeTone | null | undefined>(null);
  /** Leading dot; defaults from `status`, else off (on for `dot`). */
  readonly dot = input<boolean | null | undefined>(null);
  /** Preset: live = positive + dot, ended = muted, unread = primary + dot. */
  readonly status = input<CountBadgeStatus | null | undefined>(null);
  readonly size = input<CountBadgeSize>('md');
  readonly variant = input<CountBadgeVariant>('pill');
  /** Accessible name; makes the host `role="img"`. */
  readonly ariaLabel = input<string | null | undefined>(null);

  readonly resolvedTone = computed<CountBadgeTone>(
    () => this.tone() ?? (this.status() ? STATUS_DEFAULTS[this.status()!].tone : 'neutral'),
  );

  readonly showDot = computed(
    () =>
      this.variant() === 'dot' ||
      (this.dot() ?? (this.status() ? STATUS_DEFAULTS[this.status()!].dot : false)),
  );

  readonly countText = computed<string | null>(() => {
    const count = this.count();
    if (count == null || !Number.isFinite(count) || count <= 0) return null;
    const whole = Math.trunc(count);
    return `${this.prefix() ?? ''}${whole > 99 ? '99+' : whole}`;
  });

  readonly labelText = computed<string | null>(() => {
    const explicit = this.label()?.trim();
    if (explicit) return explicit;
    if (this.countText()) return null;
    return this.status() ? STATUS_DEFAULTS[this.status()!].label : null;
  });

  readonly visible = computed(
    () => this.variant() === 'dot' || this.showDot() || !!this.countText() || !!this.labelText(),
  );
}
