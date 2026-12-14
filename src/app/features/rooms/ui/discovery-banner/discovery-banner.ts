import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import type { BannerVariant, TimePeriod } from '../../utils/discovery-banner-policy';

export type DiscoveryBannerVariant = BannerVariant;

export interface DiscoveryBannerState {
  readonly variant: DiscoveryBannerVariant;
  readonly eyebrow: string;
  readonly headline: string;
  readonly headlineLanguage?: string;
  readonly meta: string;
  readonly metaLanguage?: string | null;
  readonly ctaLabel: string;
  readonly icon: string;
  readonly timePeriod: TimePeriod;
  readonly category?: string;
  readonly language?: string;
  readonly topic?: string;
}

@Component({
  selector: 'app-discovery-banner',
  imports: [MatCardModule, MatIconModule, AppButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'discovery-banner',
    role: 'region',
    'aria-label': 'Room suggestion',
    '[attr.data-variant]': 'state().variant',
    '[attr.data-category]': 'state().category ?? null',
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
