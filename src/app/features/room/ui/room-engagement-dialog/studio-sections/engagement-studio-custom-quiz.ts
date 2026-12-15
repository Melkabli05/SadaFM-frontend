import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';

@Component({
  selector: 'app-engagement-studio-custom-quiz',
  imports: [MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatRadioModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-form-field subscriptSizing="dynamic">
      <mat-label>Quiz question</mat-label>
      <input
        matInput
        id="customQuizQuestionInput"
        dir="auto"
        maxlength="180"
        enterkeyhint="next"
        [value]="question()"
        (input)="questionInput.emit($event)"
        placeholder="What does “break a leg” mean?"
      />
    </mat-form-field>
    <div class="answer-heading">
      <span id="customQuizAnswerHeading">Answers</span>
      <p id="customQuizAnswerHint">Mark the correct answer.</p>
    </div>
    <mat-radio-group
      [value]="answerIndex()"
      (change)="answerIndexChange.emit($event.value)"
      aria-labelledby="customQuizAnswerHeading"
      aria-describedby="customQuizAnswerHint"
    >
      @for (option of options(); track $index; let index = $index) {
        <div class="answer-row" [class.is-correct]="answerIndex() === index">
          <mat-form-field subscriptSizing="dynamic">
            <mat-label>Option {{ index + 1 }}</mat-label>
            <input
              matInput
              dir="auto"
              maxlength="80"
              [value]="option"
              [attr.aria-label]="'Quiz option ' + (index + 1)"
              (input)="optionInput.emit({ index, event: $event })"
            />
          </mat-form-field>
          <mat-radio-button
            [value]="index"
            [aria-label]="'Option ' + (index + 1) + ' is correct'"
          />
          @if (answerIndex() === index) {
            <small>Correct answer</small>
          }
        </div>
      }
    </mat-radio-group>
    @if (hasDuplicate()) {
      <p class="studio-error-note" role="alert">Each choice needs a different answer.</p>
    }
    <div class="answer-actions">
      @if (options().length < 4) {
        <button
          matButton="text"
          type="button"
          id="addCustomQuizOptionBtn"
          (click)="addOption.emit()"
        >
          <mat-icon aria-hidden="true">add</mat-icon>
          Add option
        </button>
      }
      @if (options().length > 2) {
        <button
          matButton="text"
          type="button"
          id="removeCustomQuizOptionBtn"
          (click)="removeOption.emit()"
        >
          Remove last
        </button>
      }
      <button
        matButton="text"
        type="button"
        id="shuffleCustomQuizOptionsBtn"
        [disabled]="options().some((option) => !option.trim())"
        (click)="shuffleOptions.emit()"
      >
        <mat-icon aria-hidden="true">shuffle</mat-icon>
        Mix order
      </button>
    </div>
  `,
  styles: `
    :host,
    mat-radio-group {
      display: grid;
      min-inline-size: 0;
      gap: var(--sp-s);
    }
    .answer-heading {
      font-weight: 500;
    }
    .answer-heading p,
    .answer-row small {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
      font-size: var(--mat-sys-body-small-size);
    }
    .answer-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: var(--sp-xs);
      background: var(--mat-sys-surface-container);
      border-radius: var(--r-s);
      padding: var(--sp-s);
    }
    .answer-row:first-child {
      border-start-start-radius: var(--r-l);
      border-start-end-radius: var(--r-l);
    }
    .answer-row:last-child {
      border-end-start-radius: var(--r-l);
      border-end-end-radius: var(--r-l);
    }
    .answer-row.is-correct {
      background: var(--selected-bg);
    }
    .answer-row small {
      color: var(--selected-ink);
      grid-column: 1 / -1;
    }
    mat-form-field {
      min-inline-size: 0;
      inline-size: 100%;
    }
    mat-radio-button,
    .answer-actions button {
      min-block-size: var(--touch-min);
    }
    .answer-actions {
      display: flex;
      gap: var(--sp-xs);
      flex-wrap: wrap;
    }
  `,
})
export class EngagementStudioCustomQuiz {
  readonly question = input.required<string>();
  readonly options = input.required<readonly string[]>();
  readonly answerIndex = input.required<0 | 1 | 2 | 3>();
  readonly hasDuplicate = input(false);
  readonly questionInput = output<Event>();
  readonly optionInput = output<{ index: number; event: Event }>();
  readonly answerIndexChange = output<0 | 1 | 2 | 3>();
  readonly addOption = output<void>();
  readonly removeOption = output<void>();
  readonly shuffleOptions = output<void>();
}
