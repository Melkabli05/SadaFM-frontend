import { Component, input, output, type OutputEmitterRef } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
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
  imports: [
    EngagementIcon,
    EngagementStudioGamePacks,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  styles: `
    .poll-question-field {
      --mat-form-field-container-text-size: var(--mat-sys-title-medium-size);
    }
    .poll-content-actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--sp-xs);
    }
    .poll-question-field textarea {
      resize: vertical;
    }
    .poll-content-actions button {
      color: var(--activity-poll-accent, var(--mat-sys-primary));
      min-block-size: var(--touch-min, 48px);
    }
    .studio-poll-pair {
      display: grid;
      gap: var(--sp-2xs, 4px);
      grid-template-columns: minmax(0, 1fr);
    }
    .studio-poll-pair mat-form-field {
      min-inline-size: 0;
      border-radius: var(--r-s);
      background: var(--mat-sys-surface-container);
      padding: var(--sp-xs);
    }
    .studio-poll-pair mat-form-field:first-child {
      border-start-start-radius: var(--r-xl);
      border-start-end-radius: var(--r-xl);
    }
    .studio-poll-pair mat-form-field:last-child {
      border-end-start-radius: var(--r-xl);
      border-end-end-radius: var(--r-xl);
    }
  `,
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
      </div>

      <div class="poll-content-actions" role="group" aria-label="Poll ideas">
        @if (showIdeaBrowser()) {
          <button matButton="text" type="button" (click)="ideasRequested.emit()">
            <mat-icon aria-hidden="true">search</mat-icon>
            Browse ideas
          </button>
        }
        @if (presets().length >= 2) {
          <button
            matButton="text"
            type="button"
            aria-label="Choose a different poll"
            (click)="shuffle.emit()"
          >
            <app-engagement-icon kind="SHUFFLE" size="xs" [bare]="true" />
            <span>New idea</span>
          </button>
        }
      </div>

      <mat-form-field class="full-width poll-question-field" subscriptSizing="dynamic">
        <mat-label>Ask the room</mat-label>
        <textarea
          matInput
          rows="2"
          id="pollQuestionInput"
          dir="auto"
          maxlength="140"
          enterkeyhint="next"
          [value]="question()"
          (input)="onTextInput($event, questionChange)"
          placeholder="What should we talk about next?"
        ></textarea>
      </mat-form-field>

      <div class="studio-poll-pair">
        <mat-form-field subscriptSizing="dynamic">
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

        <mat-form-field subscriptSizing="dynamic">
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
  readonly showIdeaBrowser = input(false);
  readonly ideasRequested = output<void>();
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
