import { Component, input, output } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import type { SmartPollPreset } from '../../../utils/room-engagement-suggestions';
import { EngagementIcon } from '../../engagement-icon/engagement-icon';

@Component({
  selector: 'app-engagement-studio-poll-section',
  imports: [EngagementIcon, MatFormFieldModule, MatInputModule],
  template: `
    <div class="studio-field-stack" data-mode="POLL">
      <div class="studio-quick-bar">
        <span class="studio-step-label">Poll ideas</span>
        <button type="button" class="studio-inline-btn" (click)="shuffle.emit()">
          <app-engagement-icon kind="SHUFFLE" size="xs" [bare]="true" />
          <span>Shuffle</span>
        </button>
      </div>

      <div class="studio-chip-row" role="group" aria-label="Poll presets">
        @for (preset of presets(); track preset.label) {
          <button
            type="button"
            class="studio-preset-chip"
            dir="auto"
            [class.is-chosen]="question() === preset.question"
            [attr.aria-pressed]="question() === preset.question"
            (click)="choosePreset.emit(preset)"
          >
            {{ preset.label }}
          </button>
        }
      </div>

      <mat-form-field class="full-width">
        <mat-label>Ask the room</mat-label>
        <input
          matInput
          id="pollQuestionInput"
          dir="auto"
          maxlength="140"
          enterkeyhint="next"
          [value]="question()"
          (input)="questionChange.emit($any($event.target).value)"
          placeholder="Which vibe should we lean into?"
        />
      </mat-form-field>

      <div class="studio-poll-pair">
        <mat-form-field>
          <mat-label>Choice A</mat-label>
          <input
            matInput
            id="pollOptionAInput"
            dir="auto"
            maxlength="60"
            enterkeyhint="next"
            [value]="optionA()"
            (input)="optionAChange.emit($any($event.target).value)"
          />
        </mat-form-field>

        <mat-form-field>
          <mat-label>Choice B</mat-label>
          <input
            matInput
            id="pollOptionBInput"
            dir="auto"
            maxlength="60"
            enterkeyhint="done"
            [value]="optionB()"
            (input)="optionBChange.emit($any($event.target).value)"
          />
        </mat-form-field>
      </div>

      @if (hasDuplicate()) {
        <p class="studio-error-note" role="alert">Make the two choices different.</p>
      }
    </div>
  `,
})
export class EngagementStudioPollSection {
  readonly presets = input<readonly SmartPollPreset[]>([]);
  readonly question = input('');
  readonly optionA = input('');
  readonly optionB = input('');
  readonly hasDuplicate = input(false);

  readonly shuffle = output<void>();
  readonly choosePreset = output<SmartPollPreset>();
  readonly questionChange = output<string>();
  readonly optionAChange = output<string>();
  readonly optionBChange = output<string>();
}
