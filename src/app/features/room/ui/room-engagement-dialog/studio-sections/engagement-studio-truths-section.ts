import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import { readTextInputValue } from '../../../utils/input-event.utils';

@Component({
  selector: 'app-engagement-studio-truths-section',
  imports: [MatFormFieldModule, MatInputModule, MatRadioModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h3 id="truthsStatementGroupTitle">Your three statements</h3>
    <p id="truthsStatementGroupHint">Write two truths and mark the lie.</p>
    <mat-radio-group
      aria-labelledby="truthsStatementGroupTitle"
      aria-describedby="truthsStatementGroupHint"
      [value]="lieIndex()"
      (change)="lieIndexChange.emit($event.value)"
    >
      @for (statement of statements(); track $index; let index = $index) {
        <div class="truth-row" [class.is-lie]="lieIndex() === index">
          <mat-form-field subscriptSizing="dynamic">
            <mat-label>Statement {{ index + 1 }}</mat-label>
            <textarea
              matInput
              rows="3"
              dir="auto"
              maxlength="140"
              enterkeyhint="next"
              [value]="statement"
              (input)="editStatement(index, $event)"
            ></textarea>
          </mat-form-field>
          <mat-radio-button
            [value]="index"
            [aria-label]="'Statement ' + (index + 1) + ' is the lie'"
          />
          @if (lieIndex() === index) {
            <small>Selected as the lie</small>
          }
        </div>
      }
    </mat-radio-group>
    @if (hasDuplicate()) {
      <p class="studio-error-note" role="alert">Make sure all three lines are different.</p>
    }
    <details>
      <summary>
        {{ explanation() ? 'Edit explanation' : 'Add an explanation (optional)' }}
      </summary>
      <mat-form-field subscriptSizing="dynamic">
        <mat-label>Why it’s the lie</mat-label>
        <input
          matInput
          id="oddExplanationInput"
          dir="auto"
          maxlength="160"
          enterkeyhint="done"
          [value]="explanation()"
          (input)="editExplanation($event)"
          placeholder="Shown once you reveal the answer"
        />
      </mat-form-field>
    </details>
  `,
  styles: `
    :host,
    mat-radio-group {
      display: grid;
      gap: var(--sp-xs);
    }
    h3,
    p {
      margin: 0;
    }
    h3 {
      font: var(--mat-sys-title-medium);
    }
    p,
    small {
      color: var(--mat-sys-on-surface-variant);
    }
    .truth-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      padding: var(--sp-xs);
      background: var(--mat-sys-surface-container);
      border-radius: var(--r-s);
    }
    .truth-row:first-child {
      border-start-start-radius: var(--r-xl);
      border-start-end-radius: var(--r-xl);
    }
    .truth-row:last-child {
      border-end-start-radius: var(--r-xl);
      border-end-end-radius: var(--r-xl);
    }
    .truth-row.is-lie {
      background: var(--mat-sys-primary-container);
      border-radius: var(--r-xl);
    }
    small {
      grid-column: 1 / -1;
      margin: var(--sp-xs) var(--sp-s) 0;
    }
    mat-form-field {
      width: 100%;
    }
    .truth-row textarea {
      font: var(--mat-sys-body-large);
      resize: vertical;
    }
    @supports (field-sizing: content) {
      .truth-row textarea {
        field-sizing: content;
        min-block-size: 2lh;
        resize: none;
      }
    }
    mat-radio-button {
      min-inline-size: var(--touch-min, 48px);
    }
    summary {
      display: list-item;
      padding-block: var(--sp-s);
      min-block-size: var(--touch-min, 48px);
      cursor: pointer;
    }
    summary:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: -2px;
    }
  `,
})
export class EngagementStudioTruthsSection {
  readonly statements = input.required<readonly string[]>();
  readonly lieIndex = input.required<number>();
  readonly explanation = input('');
  readonly hasDuplicate = input(false);
  readonly statementChange = output<{ index: number; value: string }>();
  readonly lieIndexChange = output<number>();
  readonly explanationChange = output<string>();

  editStatement(index: number, event: Event): void {
    const value = readTextInputValue(event);
    if (value !== null) this.statementChange.emit({ index, value });
  }

  editExplanation(event: Event): void {
    const value = readTextInputValue(event);
    if (value !== null) this.explanationChange.emit(value);
  }
}
