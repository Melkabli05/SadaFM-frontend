import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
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
  readonly refreshable?: boolean;
  readonly liveParticipantCount?: number;
  readonly hostName?: string;
  readonly languageLabel?: string;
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
    '[attr.data-color-context]': 'colorContext()',
    '[attr.data-category]': 'state().category ?? null',
    '[attr.data-time]': 'state().timePeriod',
  },
  templateUrl: './discovery-banner.html',
  styleUrl: './discovery-banner.scss',
})
export class DiscoveryBanner {
  readonly state = input.required<DiscoveryBannerState>();
  readonly joining = input(false);
  readonly browsingLanguage = input(false);
  readonly action = output<void>();

  protected readonly colorContext = computed(() => {
    if (this.joining()) return 'joining';
    const { variant } = this.state();
    if (variant === 'social' || variant === 'for-you' || variant === 'welcome') return 'live';
    return this.browsingLanguage() && variant !== 'greeting' ? 'language-filter' : null;
  });
  readonly refresh = output<void>();
}
