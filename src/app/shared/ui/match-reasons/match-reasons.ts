import { Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { MatchExplanation } from '../../../core/auth/auth.models';
import { matchReasonText } from './match-reason-text';

/**
 * Why this person suits you: a fit score and the strongest reasons behind it.
 * Renders nothing when the backend sent no explanation (search results, own profile).
 */
@Component({
  selector: 'app-match-reasons',
  imports: [MatIconModule],
  template: `
    @if (explanation(); as match) {
      <section class="match-reasons" aria-label="Why you may connect">
        @if (texts().length) {
          <ul class="match-reason-list">
            @for (text of texts(); track text) {
              <li>{{ text }}</li>
            }
          </ul>
        }
        @if (showScore()) {
          <span class="match-score" [attr.aria-label]="'Partner fit ' + match.score + ' percent'">
            <mat-icon aria-hidden="true">insights</mat-icon>
            {{ match.score }}% fit
          </span>
        }
      </section>
    }
  `,
  styles: `
    .match-reasons {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.5rem 1rem;
      min-width: 0;
    }
    .match-score {
      display: inline-flex;
      align-items: center;
      flex: 0 0 auto;
      gap: 0.25rem;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }
    .match-score mat-icon {
      inline-size: 1.125rem;
      block-size: 1.125rem;
      font-size: 1.125rem;
    }
    .match-reason-list {
      display: grid;
      gap: 0.25rem;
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
  readonly excludeLanguageReasons = input(false);
  readonly showScore = input(true);

  readonly texts = computed(() => {
    const reasons = this.explanation()?.reasons ?? [];
    const texts = reasons
      .filter(
        (reason) =>
          !this.excludeLanguageReasons() ||
          (reason.code !== 'NATIVE_TARGET_MATCH' && reason.code !== 'TARGET_NATIVE_MATCH'),
      )
      .map(matchReasonText);
    const limit = this.limit();
    return limit === undefined ? texts : texts.slice(0, limit);
  });
}
