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
        <details class="match-score">
          <summary>
            <mat-icon aria-hidden="true">insights</mat-icon>
            <span>Match fit · {{ match.score }}%</span>
          </summary>
          <p>
            This compares your profile with other candidates using language goals, level fit, shared
            interests and objectives, and availability. It is not a rating of this person.
          </p>
        </details>
      </section>
    }
  `,
  styles: `
    .match-reasons {
      display: grid;
      gap: 0.625rem;
      min-width: 0;
    }
    .match-score {
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }
    .match-score summary {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      min-block-size: 2.75rem;
      cursor: pointer;
    }
    .match-score summary mat-icon {
      inline-size: 1.125rem;
      block-size: 1.125rem;
      font-size: 1.125rem;
    }
    .match-score p {
      max-inline-size: 38rem;
      margin: 0.25rem 0 0;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }
    .match-reason-list {
      display: flex;
      flex-wrap: wrap;
      gap: 0.375rem 1rem;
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

  readonly texts = computed(() => {
    const explanation = this.explanation();
    if (!explanation) return [];
    const reasons = this.excludeLanguageReasons()
      ? explanation.reasons.filter(
          (reason) =>
            reason.code !== 'NATIVE_TARGET_MATCH' &&
            reason.code !== 'TARGET_NATIVE_MATCH' &&
            reason.code !== 'SIMILAR_LEVEL',
        )
      : explanation.reasons;
    const texts = reasons.map(matchReasonText);
    const limit = this.limit();
    return limit === undefined ? texts : texts.slice(0, limit);
  });
}
