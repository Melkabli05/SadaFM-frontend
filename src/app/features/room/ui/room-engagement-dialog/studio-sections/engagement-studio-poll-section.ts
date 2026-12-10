import { Component, input, output, type OutputEmitterRef } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import type { PollGamePack } from '../../../data-access/game-packs';
import type { QuizPackLanguageCode } from '../../../data-access/quiz-packs';
import type { SmartPollPreset } from '../../../models/room-engagement-suggestions.model';
import { EngagementIcon } from '../../engagement-icon/engagement-icon';
import { EngagementStudioGamePacks } from './engagement-studio-game-packs';
import { readTextInputValue } from '../../../utils/input-event.utils';

@Component({
  selector: 'app-engagement-studio-poll-section',
  imports: [EngagementIcon, EngagementStudioGamePacks, MatFormFieldModule, MatInputModule],
  template: `
    <div class="studio-field-stack" data-mode="POLL">
      @if (packs().length > 0) {
        <app-engagement-studio-game-packs
          heading="Ready-made poll packs"
          itemUnit="polls"
          languageLabelId="pollPackLanguageLabel"
          [packs]="packs()"
          [selectedLanguage]="selectedLanguage()"
          [selectedPackId]="selectedPackId()"
          [suggestedPackId]="suggestedPackId()"
          [selectedOnly]="selectedOnly()"
          (languageChange)="languageChange.emit($event)"
          (packSelect)="packSelect.emit($event)"
          (browseRequested)="browseRequested.emit()"
        />
      }

      <div class="studio-quick-bar">
        <span class="studio-step-label">Poll question</span>
        <button
          type="button"
          class="studio-inline-btn"
          aria-label="Choose a different poll"
          [disabled]="presets().length < 2"
          (click)="shuffle.emit()"
        >
          <app-engagement-icon kind="SHUFFLE" size="xs" [bare]="true" />
          <span>New poll</span>
        </button>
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
          (input)="onTextInput($event, questionChange)"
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
            (input)="onTextInput($event, optionAChange)"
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
            (input)="onTextInput($event, optionBChange)"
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
  readonly packs = input<readonly PollGamePack[]>([]);
  readonly selectedLanguage = input<QuizPackLanguageCode>('en');
  readonly selectedPackId = input<string | null>(null);
  readonly suggestedPackId = input<string | null>(null);
  readonly selectedOnly = input(false);
  readonly presets = input<readonly SmartPollPreset[]>([]);
  readonly question = input('');
  readonly optionA = input('');
  readonly optionB = input('');
  readonly hasDuplicate = input(false);

  readonly languageChange = output<QuizPackLanguageCode>();
  readonly packSelect = output<string>();
  readonly browseRequested = output<void>();
  readonly shuffle = output<void>();
  readonly questionChange = output<string>();
  readonly optionAChange = output<string>();
  readonly optionBChange = output<string>();

  onTextInput(event: Event, output: OutputEmitterRef<string>): void {
    const value = readTextInputValue(event);
    if (value !== null) output.emit(value);
  }
}
