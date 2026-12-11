import { Component, computed, input } from '@angular/core';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import type { MatchExplanation } from '../../../core/auth/auth.models';
import { matchReasonTexts } from './match-reason-text';

/**
 * Why this person suits you: a fit score and the strongest reasons behind it.
 * Renders nothing when the backend sent no explanation (search results, own profile).
 */
@Component({
  selector: 'app-match-reasons',
  imports: [MatChipsModule, MatIconModule],
  template: `
    @if (explanation(); as match) {
      <div class="match-reasons">
        <mat-chip class="match-score" [attr.aria-label]="'Match score ' + match.score + ' out of 100'">
          <mat-icon aria-hidden="true">handshake</mat-icon>
          {{ match.score }}% match
        </mat-chip>
        <ul class="match-reason-list">
          @for (text of texts(); track text) {
            <li>{{ text }}</li>
          }
        </ul>
      </div>
    }
  `,
  styles: `
    .match-reasons {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      gap: 0.5rem 0.75rem;
      min-width: 0;
    }
    .match-score {
      flex: none;
      font-weight: 600;
    }
    .match-reason-list {
      margin: 0;
      padding: 0;
      list-style: none;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }
  `,
})
export class MatchReasons {
  readonly explanation = input<MatchExplanation | null | undefined>(null);
  /** Cap the sentences shown, e.g. 2 in a people list; unset shows all of them. */
  readonly limit = input<number | undefined>(undefined);

  readonly texts = computed(() => matchReasonTexts(this.explanation(), this.limit()));
}
