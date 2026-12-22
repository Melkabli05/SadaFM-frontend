import { AppButton } from '../../../shared/ui/app-button/app-button';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { form, FormField, FormRoot, maxLength } from '@angular/forms/signals';
import {
  MAT_BOTTOM_SHEET_DATA,
  MatBottomSheetRef,
} from '@angular/material/bottom-sheet';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LANGUAGE_CATALOG } from '../../../core/utils/language-codes';
import { GoogleAnalyticsService } from '../../../core/services/google-analytics';
import { CreateVoiceRoomPayload } from '../../../shared/models/voice-room.model';
import { getIndexedLanguageOptions } from '../../../shared/ui/searchable-picker-dialog/picker-catalogs';
import { openSearchablePicker } from '../../../shared/ui/searchable-picker-dialog/searchable-picker-dialog';
import { DialogHeader } from '../../../shared/ui/dialog-header/dialog-header';
import { LanguagePickerTrigger } from '../../../shared/ui/language-picker-trigger/language-picker-trigger';
import {
  noBlankOnlyText,
  sanitizeUserText,
  trimmedRequired,
} from '../../../shared/utils/form-validators';
import { keepSheetAboveKeyboard } from '../../../shared/utils/keep-sheet-above-keyboard';

export interface StartRoomDialogData {
  readonly defaults?: Partial<
    Pick<
      CreateVoiceRoomPayload,
      'title' | 'topic' | 'targetLanguage' | 'nativeLanguage' | 'maxStageSeats'
    >
  >;
  readonly preferredLanguageCodes?: readonly string[];
  readonly submit?: (payload: CreateVoiceRoomPayload) => Promise<string | null>;
}

const DEFAULT_MAX_STAGE_SEATS = 8;
const MIN_STAGE_SEATS = 2;
const MAX_STAGE_SEATS = 12;

export function defaultRoomTitleForLanguage(code: string): string {
  const match = LANGUAGE_CATALOG.find((lang) => lang.code === code);
  return match ? `${match.name} practice` : 'Chat & practice';
}

@Component({
  selector: 'app-start-room-dialog',
  imports: [
    FormField,
    FormRoot,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    AppButton,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    LanguagePickerTrigger,
    DialogHeader,
  ],
  templateUrl: './start-room-dialog.html',
  styleUrl: './start-room-dialog.scss',
})
export class StartRoomDialog {
  private readonly dialog = inject(MatDialog);
  private readonly analytics = inject(GoogleAnalyticsService);
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly dialogRef = inject(
    MatDialogRef<StartRoomDialog, CreateVoiceRoomPayload>,
    {
      optional: true,
    },
  );
  private readonly bottomSheetRef = inject(
    MatBottomSheetRef<StartRoomDialog, CreateVoiceRoomPayload>,
    { optional: true },
  );
  private readonly data =
    inject<StartRoomDialogData | null>(MAT_DIALOG_DATA, { optional: true }) ??
    inject<StartRoomDialogData | null>(MAT_BOTTOM_SHEET_DATA, {
      optional: true,
    });

  private readonly indexedLanguages = getIndexedLanguageOptions();
  private readonly languageByCode = new Map(
    this.indexedLanguages.map((entry) => [entry.item.value, entry.item]),
  );

  readonly minSeats = MIN_STAGE_SEATS;
  readonly maxSeats = MAX_STAGE_SEATS;
  readonly seatOptions = Array.from(
    { length: MAX_STAGE_SEATS - MIN_STAGE_SEATS + 1 },
    (_, index) => MIN_STAGE_SEATS + index,
  );
  readonly seatPresets = [4, 6, 8, 12];
  readonly swapRevision = signal(0);
  readonly submitError = signal<string | null>(null);
  readonly showMoreOptions = signal(false);

  private readonly initialTarget = this.data?.defaults?.targetLanguage ?? 'es';
  private readonly initialNative = this.data?.defaults?.nativeLanguage ?? 'en';
  private readonly initialTitle = this.data?.defaults?.title?.trim() ?? '';
  private readonly titleCustomized = signal(this.initialTitle.length > 0);

  readonly model = signal({
    title: this.initialTitle || defaultRoomTitleForLanguage(this.initialTarget),
    topic: this.data?.defaults?.topic?.trim() || 'Just chatting',
    targetLanguage: this.initialTarget,
    nativeLanguage: this.initialNative,
    maxStageSeats:
      this.data?.defaults?.maxStageSeats ?? DEFAULT_MAX_STAGE_SEATS,
  });

  readonly targetLanguageOption = computed(
    () => this.languageByCode.get(this.model().targetLanguage) ?? null,
  );

  readonly nativeLanguageOption = computed(
    () => this.languageByCode.get(this.model().nativeLanguage) ?? null,
  );

  readonly moreSummary = computed(() => {
    const { topic, maxStageSeats } = this.model();
    const cleanTopic = sanitizeUserText(topic) || 'Just chatting';
    const shortTopic =
      cleanTopic.length > 26 ? `${cleanTopic.slice(0, 25)}…` : cleanTopic;
    return `${shortTopic} · ${maxStageSeats} seats`;
  });

  readonly roomForm = form(
    this.model,
    (schemaPath) => {
      trimmedRequired(schemaPath.title, 'Give the room a title.');
      maxLength(schemaPath.title, 80, { message: 'Max 80 characters.' });
      noBlankOnlyText(schemaPath.topic, 'Write a topic or leave it blank.');
      maxLength(schemaPath.topic, 255, { message: 'Max 255 characters.' });
    },
    {
      submission: {
        action: async (field) => {
          this.submitError.set(null);
          const config = field().value();
          const payload: CreateVoiceRoomPayload = {
            ...config,
            title: sanitizeUserText(config.title),
            topic: sanitizeUserText(config.topic) || 'Just chatting',
          };
          if (this.data?.submit) {
            const err = await this.data.submit(payload);
            if (err) {
              this.submitError.set(err);
              return;
            }
            this.close();
            return;
          }
          this.close(payload);
        },
      },
    },
  );

  constructor() {
    if (this.bottomSheetRef) keepSheetAboveKeyboard('sada-room-creation-sheet');
    const dialogInitiallyLocked = this.dialogRef?.disableClose;
    const sheetInitiallyLocked = this.bottomSheetRef?.disableClose;
    effect(() => {
      const saving = this.roomForm().submitting();
      if (this.dialogRef)
        this.dialogRef.disableClose = saving || !!dialogInitiallyLocked;
      if (this.bottomSheetRef)
        this.bottomSheetRef.disableClose = saving || !!sheetInitiallyLocked;
    });
  }

  setSeats(seats: number): void {
    if (
      !this.roomForm().submitting() &&
      Number.isInteger(seats) &&
      seats >= MIN_STAGE_SEATS &&
      seats <= MAX_STAGE_SEATS
    ) {
      this.model.update((value) => ({ ...value, maxStageSeats: seats }));
    }
  }

  onTitleInput(): void {
    this.titleCustomized.set(true);
  }

  pickLanguage(field: 'targetLanguage' | 'nativeLanguage'): void {
    if (this.roomForm().submitting()) return;
    const isTarget = field === 'targetLanguage';
    const current = this.model()[field];
    openSearchablePicker(this.dialog, this.breakpoints, {
      title: isTarget ? 'I want to practise' : 'For speakers of',
      searchLabel: 'Search languages',
      searchPlaceholder: 'Language, native name, or code…',
      allGroupLabel: 'All languages',
      emptyNoun: 'languages',
      options: this.indexedLanguages,
      preferredValues: this.data?.preferredLanguageCodes,
      selectedValue: current,
    }).subscribe((selected) => {
      if (!selected) return;
      if (isTarget) {
        // Target is the language being practiced; the native pick is the
        // speaker language, not a practice-language selection.
        this.analytics.sendEvent('language_selected', { language: selected });
        this.onTargetLanguageChange(selected);
      } else {
        this.model.update((prev) => ({
          ...prev,
          nativeLanguage: selected,
        }));
      }
    });
  }

  onTargetLanguageChange(nextTarget: string): void {
    this.model.update((prev) => ({
      ...prev,
      targetLanguage: nextTarget,
      title: this.titleCustomized()
        ? prev.title
        : defaultRoomTitleForLanguage(nextTarget),
    }));
  }

  swapLanguages(): void {
    if (this.roomForm().submitting()) return;
    this.swapRevision.update((revision) => revision + 1);
    this.model.update((prev) => {
      const nextTarget = prev.nativeLanguage;
      const nextNative = prev.targetLanguage;
      return {
        ...prev,
        targetLanguage: nextTarget,
        nativeLanguage: nextNative,
        title: this.titleCustomized()
          ? prev.title
          : defaultRoomTitleForLanguage(nextTarget),
      };
    });
  }

  toggleMoreOptions(): void {
    this.showMoreOptions.update((open) => !open);
  }

  close(result?: CreateVoiceRoomPayload): void {
    if (this.dialogRef) {
      this.dialogRef.close(result);
    } else {
      this.bottomSheetRef?.dismiss(result);
    }
  }
}
