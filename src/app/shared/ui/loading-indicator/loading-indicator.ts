import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Token-based M3 Expressive loading indicator for short waits.
 *
 * Angular Material 22.3.2 has no loading-indicator component (the Web
 * Expressive implementation is unavailable), so this morphs one shape
 * through the M3 corner scale with the expressive spatial spring tokens
 * instead of spinning a circular track. Use for waits expected under
 * five seconds; longer or determinate progress keeps progress bars.
 * The visible shape is decorative: `label` is announced via role=status,
 * or pass an empty label when a parent already announces the wait.
 */
@Component({
  selector: 'app-loading-indicator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[style.--loading-indicator-size.px]': 'size()',
    '[class.is-contained]': 'contained()',
  },
  template: `
    <span class="loading-indicator-shape" aria-hidden="true"></span>
    @if (label()) {
      <span class="sr-only" role="status">{{ label() }}</span>
    }
  `,
  styleUrl: './loading-indicator.scss',
})
export class LoadingIndicator {
  readonly label = input('Loading…');
  readonly size = input(32);
  readonly contained = input(false);
}
