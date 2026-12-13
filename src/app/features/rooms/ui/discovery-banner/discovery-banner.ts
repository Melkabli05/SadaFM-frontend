import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';

export type DiscoveryBannerVariant = 'social' | 'for-you' | 'starter' | 'welcome';

export interface DiscoveryBannerState {
  readonly variant: DiscoveryBannerVariant;
  readonly eyebrow: string;
  readonly headline: string;
  readonly meta: string;
  readonly ctaLabel: string;
  readonly ctaIcon: string;
  readonly icon: string;
  readonly refreshable?: boolean;
}

@Component({
  selector: 'app-discovery-banner',
  imports: [MatButtonModule, MatCardModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'discovery-banner',
    role: 'region',
    '[attr.aria-label]': 'state().headline',
    '[attr.data-variant]': 'state().variant',
  },
  templateUrl: './discovery-banner.html',
  styleUrl: './discovery-banner.scss',
})
export class DiscoveryBanner {
  readonly state = input.required<DiscoveryBannerState>();
  readonly joining = input(false);
  readonly action = output<void>();
  readonly refresh = output<void>();
}
