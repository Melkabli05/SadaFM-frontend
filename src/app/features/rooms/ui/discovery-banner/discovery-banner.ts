import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { CountBadge } from '../../../../shared/ui/count-badge/count-badge';
import type { BannerVariant, TimePeriod } from '../../utils/discovery-banner-policy';

export type DiscoveryBannerVariant = BannerVariant;

export interface DiscoveryBannerState {
  readonly variant: DiscoveryBannerVariant;
  readonly eyebrow: string;
  readonly headline: string;
  readonly meta: string;
  readonly ctaLabel: string;
  readonly ctaIcon: string;
  readonly icon: string;
  readonly timePeriod: TimePeriod;
  readonly timeIcon: string;
  readonly category?: string;
  readonly language?: string;
  readonly topic?: string;
}

@Component({
  selector: 'app-discovery-banner',
  imports: [MatCardModule, MatIconModule, AppButton, CountBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'discovery-banner',
    role: 'region',
    '[attr.aria-label]': 'state().headline',
    '[attr.data-variant]': 'state().variant',
    '[attr.data-time]': 'state().timePeriod',
  },
  templateUrl: './discovery-banner.html',
  styleUrl: './discovery-banner.scss',
})
export class DiscoveryBanner {
  readonly state = input.required<DiscoveryBannerState>();
  readonly joining = input(false);
  readonly action = output<void>();
}
