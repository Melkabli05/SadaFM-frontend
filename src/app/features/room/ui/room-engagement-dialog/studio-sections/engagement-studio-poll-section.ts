import { Component, computed, input, output, type OutputEmitterRef } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { IonInput } from '@ionic/angular';
import { isNative } from '../../../../../core/native/platform';
import {
  countGamePackItemsByDifficulty,
  groupGamePackItemsByDifficulty,
  type PollGamePack,
  type PollPackItem,
} from '../../../data-access/game-packs';
import type { QuizPackLanguageCode } from '../../../data-access/quiz-packs';
import type { DifficultyFilter } from '../../../models/engagement-suggestion.model';
import { filterItemsByDifficulty } from '../../../utils/engagement-categories';
import type { SmartPollPreset } from '../../../models/room-engagement-suggestions.model';
import { EngagementIcon } from '../../engagement-icon/engagement-icon';
import { EngagementStudioDifficultyBar } from './engagement-studio-difficulty-bar';
import { EngagementStudioGamePacks } from './engagement-studio-game-packs';
import { readTextInputValue } from '../../../utils/input-event.utils';

@Component({
  selector: 'app-engagement-studio-poll-section',
  imports: [
    EngagementIcon,
    EngagementStudioDifficultyBar,
    EngagementStudioGamePacks,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    IonInput,
  ],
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
          (languageChange)="languageChange.emit($event)"
          (packSelect)="packSelect.emit($event)"
        />
      }

      <div class="studio-quick-bar">
        <span class="studio-step-label">Poll ideas</span>
        <button
          type="button"
          class="studio-inline-btn"
          aria-label="Choose a different poll"
          [disabled]="!canShuffle()"
          (click)="shuffle.emit()"
        >
          <app-engagement-icon kind="SHUFFLE" size="xs" [bare]="true" />
          <span>New poll</span>
        </button>
      </div>

      @if (groupedPackItems().length > 0 || presets().length > 0) {
        <details class="studio-optional-disclosure">
          <summary class="studio-optional-summary">
            <span class="studio-optional-title">Browse poll ideas</span>
            <span class="studio-optional-meta">{{ availableIdeaCount() }} available</span>
            <mat-icon class="studio-disclosure-icon" aria-hidden="true">expand_more</mat-icon>
          </summary>
          <div class="studio-optional-body">
            @if (packs().length > 0) {
              <app-engagement-studio-difficulty-bar
                labelId="pollDifficultyLabel"
                [selected]="selectedDifficulty()"
                [counts]="difficultyCounts()"
                (difficultyChange)="difficultyChange.emit($event)"
              />
            }

            @if (groupedPackItems().length > 0) {
              <div
                class="studio-difficulty-sections"
                [attr.dir]="selectedLanguage() === 'ar' ? 'rtl' : 'ltr'"
                role="group"
                aria-label="Poll presets by difficulty"
              >
                @for (bucket of groupedPackItems(); track bucket.difficulty) {
                  <div class="studio-difficulty-group">
                    @if (bucket.label) {
                      <div class="studio-difficulty-group-head">
                        <span
                          class="studio-difficulty-dot"
                          [attr.data-difficulty]="bucket.difficulty"
                          aria-hidden="true"
                        ></span>
                        <span>{{ bucket.label }}</span>
                      </div>
                    }
                    <div class="studio-chip-row">
                      @for (item of bucket.items; track item.id) {
                        <button
                          type="button"
                          class="studio-preset-chip"
                          dir="auto"
                          [class.is-chosen]="question() === item.question"
                          [attr.aria-pressed]="question() === item.question"
                          (click)="choosePackItem(item)"
                        >
                          {{ item.label }}
                        </button>
                      }
                    </div>
                  </div>
                }
              </div>
            } @else {
              <div class="studio-chip-row" role="group" aria-label="Poll presets">
                @for (preset of filteredPresets(); track preset.label) {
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
            }
          </div>
        </details>
      }

      @if (useIonicControls) {
        <ion-input
          id="pollQuestionInput"
          label="Ask the room"
          labelPlacement="floating"
          fill="outline"
          dir="auto"
          maxlength="140"
          enterkeyhint="next"
          [value]="question()"
          (ionInput)="onIonicTextInput($event.detail.value, questionChange)"
          placeholder="Which vibe should we lean into?"
        />
      } @else {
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
      }

      <div class="studio-poll-pair">
        @if (useIonicControls) {
          <ion-input
            id="pollOptionAInput"
            label="Choice A"
            labelPlacement="floating"
            fill="outline"
            dir="auto"
            maxlength="60"
            enterkeyhint="next"
            [value]="optionA()"
            (ionInput)="onIonicTextInput($event.detail.value, optionAChange)"
          />
          <ion-input
            id="pollOptionBInput"
            label="Choice B"
            labelPlacement="floating"
            fill="outline"
            dir="auto"
            maxlength="60"
            enterkeyhint="done"
            [value]="optionB()"
            (ionInput)="onIonicTextInput($event.detail.value, optionBChange)"
          />
        } @else {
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
        }
      </div>

      @if (hasDuplicate()) {
        <p class="studio-error-note" role="alert">Make the two choices different.</p>
      }
    </div>
  `,
})
export class EngagementStudioPollSection {
  readonly useIonicControls = isNative();
  readonly packs = input<readonly PollGamePack[]>([]);
  readonly selectedLanguage = input<QuizPackLanguageCode>('en');
  readonly selectedPackId = input<string | null>(null);
  readonly suggestedPackId = input<string | null>(null);
  readonly selectedDifficulty = input<DifficultyFilter>('all');

  readonly presets = input<readonly SmartPollPreset[]>([]);
  readonly question = input('');
  readonly optionA = input('');
  readonly optionB = input('');
  readonly hasDuplicate = input(false);

  readonly languageChange = output<QuizPackLanguageCode>();
  readonly packSelect = output<string>();
  readonly difficultyChange = output<DifficultyFilter>();
  readonly shuffle = output<void>();
  readonly choosePreset = output<SmartPollPreset>();
  readonly questionChange = output<string>();
  readonly optionAChange = output<string>();
  readonly optionBChange = output<string>();

  onTextInput(event: Event, output: OutputEmitterRef<string>): void {
    const value = readTextInputValue(event);
    if (value !== null) output.emit(value);
  }

  onIonicTextInput(value: string | null | undefined, output: OutputEmitterRef<string>): void {
    output.emit(value ?? '');
  }

  readonly activePack = computed(() => {
    const id = this.selectedPackId();
    const list = this.packs();
    return list.find((pack) => pack.id === id) ?? list[0] ?? null;
  });

  readonly difficultyCounts = computed(() => {
    const pack = this.activePack();
    return pack ? countGamePackItemsByDifficulty(pack.items) : null;
  });

  readonly groupedPackItems = computed(() => {
    const pack = this.activePack();
    if (!pack) return [];
    return groupGamePackItemsByDifficulty(pack.items, this.selectedDifficulty());
  });
  readonly itemCount = computed(() =>
    this.groupedPackItems().reduce((count, group) => count + group.items.length, 0),
  );
  readonly filteredPresets = computed(() =>
    filterItemsByDifficulty(this.presets(), this.selectedDifficulty()),
  );
  readonly availableIdeaCount = computed(() =>
    this.itemCount() > 0 ? this.itemCount() : this.filteredPresets().length,
  );
  readonly canShuffle = computed(() => this.availableIdeaCount() > 1);

  choosePackItem(item: PollPackItem): void {
    this.choosePreset.emit({
      label: item.label,
      question: item.question,
      optionA: item.optionA,
      optionB: item.optionB,
      difficulty: item.difficulty,
    });
  }
}
