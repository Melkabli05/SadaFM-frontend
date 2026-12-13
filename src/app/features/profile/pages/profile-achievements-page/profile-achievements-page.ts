import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { PageHeader } from '../../../../shared/ui/page-header/page-header';
import { ProfileAchievements } from '../../ui/profile-achievements/profile-achievements';

@Component({
  selector: 'app-profile-achievements-page',
  imports: [PageHeader, ProfileAchievements],
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .pa-page {
      display: grid;
      gap: var(--sp-m);
      max-inline-size: 64rem;
      margin-inline: auto;
    }
  `,
  template: `
    <div class="pa-page">
      <app-page-header
        title="Your progress"
        [showBack]="true"
        backAriaLabel="Back to profile"
        (back)="backToProfile()"
      />
      <app-profile-achievements [gallery]="true" />
    </div>
  `,
})
export class ProfileAchievementsPage {
  private readonly router = inject(Router);

  backToProfile(): void {
    void this.router.navigate(['/profile']);
  }
}
