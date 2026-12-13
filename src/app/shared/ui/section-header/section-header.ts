import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { PageHeader } from '../page-header/page-header';

/**
 * Section-scale header: same structure and slots as `app-page-header`
 * (see its docs), with the section type scale and `headingLevel` 2 by
 * default. It forwards to PageHeader so the two never drift apart;
 * surfaces that need the page scale at heading level 2/3 use
 * `app-page-header` directly.
 */
@Component({
  selector: 'app-section-header',
  imports: [PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    // The static title="..." input would otherwise leak as a native tooltip.
    '[attr.title]': 'null',
  },
  templateUrl: './section-header.html',
  styleUrl: './section-header.scss',
})
export class SectionHeader {
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
  readonly headingLevel = input<1 | 2 | 3>(2);
  readonly showBack = input(false);
  readonly backLabel = input<string | null>(null);
  readonly backAriaLabel = input<string | null>(null);
  readonly backIcon = input('arrow_back');
  readonly backTooltip = input<string | null>(null);
  readonly backId = input<string | null>(null);
  readonly titleId = input<string | null>(null);
  readonly titleHidden = input(false);
  readonly titleTabIndex = input<number | null>(null);
  readonly dialogTitle = input(false);

  readonly back = output<void>();
}
