import { Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { ProfileAchievements } from '../../ui/profile-achievements/profile-achievements';

@Component({
  selector: 'app-profile-achievements-page',
  imports: [MatButtonModule, MatIconModule, RouterLink, ProfileAchievements],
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

    .pa-head {
      display: flex;
      align-items: center;
      gap: var(--sp-m);
    }

    .pa-head a {
      min-inline-size: var(--touch-min);
      min-block-size: var(--touch-min);
    }

    :host-context([dir='rtl']) .pa-head mat-icon {
      transform: scaleX(-1);
    }

    h1 {
      margin: 0;
    }
  `,
  template: `
    <div class="pa-page">
      <header class="pa-head">
        <a matIconButton routerLink="/profile" aria-label="Back to profile">
          <mat-icon aria-hidden="true">arrow_back</mat-icon>
        </a>
        <h1 class="page-heading">Your progress</h1>
      </header>
      <app-profile-achievements [gallery]="true" />
    </div>
  `,
})
export class ProfileAchievementsPage {}
