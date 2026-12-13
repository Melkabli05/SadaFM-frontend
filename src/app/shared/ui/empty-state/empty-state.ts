import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

export type EmptyStateVariant = 'empty' | 'error';

/**
 * Compact Material 3 Expressive placeholder for empty and error states.
 * The action (button or link) is projected so each surface keeps its own
 * Material button variant, route and disabled state.
 */
@Component({
  selector: 'app-empty-state',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.is-error]': "variant() === 'error'",
    '[attr.role]': "variant() === 'error' ? 'alert' : 'status'",
  },
  templateUrl: './empty-state.html',
  styleUrl: './empty-state.scss',
})
export class EmptyState {
  /** Material icon name; omit for a text-only state. */
  readonly icon = input<string | null>('');
  readonly title = input<string | null>('');
  readonly message = input<string | null>('');
  readonly variant = input<EmptyStateVariant>('empty');
  /** Heading level for the title, to fit the surrounding outline. */
  readonly headingLevel = input<2 | 3>(2);
}
