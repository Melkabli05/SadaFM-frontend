import { BreakpointObserver } from '@angular/cdk/layout';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  LEARNING_LANGUAGE_LIMIT_MESSAGE,
  MAX_LEARNING_LANGUAGES,
  type LanguageType,
  type ProficiencyLevel,
} from '../../../../core/auth/auth.models';
import { getIndexedLanguageOptions } from '../../../../shared/ui/searchable-picker-dialog/picker-catalogs';
import { openSearchablePicker } from '../../../../shared/ui/searchable-picker-dialog/searchable-picker-dialog';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { LanguageChip } from '../../../../shared/ui/language-chip/language-chip';
import { LanguagePickerTrigger } from '../../../../shared/ui/language-picker-trigger/language-picker-trigger';
import { PROFICIENCY_LEVELS, PROFILE_MAX_LANGUAGES } from '../../constants/profile.constants';
import type { ProfileLanguageDraft } from '../../models/profile.model';
import {
  displayLanguageName,
  formatProficiencyLevel,
  languageBaseCode,
  languageGlyphFor,
  nativeLanguageName,
  type ProfileLanguageRow,
  suggestBrowserNativeLanguage,
} from '../../utils/profile-format.utils';
import { LevelMeter } from '../level-meter/level-meter';

function toDrafts(rows: readonly ProfileLanguageRow[]): readonly ProfileLanguageDraft[] {
  return rows.map((row) => ({
    code: row.code,
    role: row.role,
    isPrimaryNative: row.isPrimaryNative,
    level: row.level,
  }));
}

function draftsEqual(
  a: readonly ProfileLanguageDraft[],
  b: readonly ProfileLanguageDraft[],
): boolean {
  if (a.length !== b.length) return false;
  return a.every((row, idx) => {
    const other = b[idx];
    return (
      other !== undefined &&
      row.code.toLowerCase() === other.code.toLowerCase() &&
      row.role === other.role &&
      row.isPrimaryNative === other.isPrimaryNative &&
      (row.level ?? null) === (other.level ?? null)
    );
  });
}

@Component({
  selector: 'app-profile-languages-section',
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
    MatTooltipModule,
    AppButton,
    LevelMeter,
    LanguageChip,
    LanguagePickerTrigger,
  ],
  templateUrl: './profile-languages-section.html',
  styleUrl: './profile-languages-section.scss',
})
export class ProfileLanguagesSection {
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);
  private readonly bottomSheet = inject(MatBottomSheet);
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly indexedLanguages = getIndexedLanguageOptions();
  private readonly languageByCode = new Map(
    this.indexedLanguages.map((entry) => [entry.item.value, entry.item]),
  );

  readonly rows = input<readonly ProfileLanguageRow[]>([]);
  readonly editing = input(false);
  readonly compactView = input(false);
  readonly busy = input(false);
  readonly maxLanguages = input(PROFILE_MAX_LANGUAGES);
  readonly allowSetPrimary = input(true);
  readonly allowAdditionalNative = input(true);
  readonly suggestBrowserLanguage = input(true);
  readonly primaryNativeRequired = input(false);
  readonly selectionInvalid = input(false);
  readonly selectionDescriptionIds = input<string | null>(null);

  readonly draftChange = output<readonly ProfileLanguageDraft[]>();
  readonly dirtyChange = output<boolean>();
  readonly canSaveChange = output<boolean>();

  readonly proficiencyLevels = PROFICIENCY_LEVELS;
  readonly formatLevel = formatProficiencyLevel;
  readonly languageGlyph = languageGlyphFor;

  private readonly savedDrafts = computed<readonly ProfileLanguageDraft[]>(
    () => toDrafts(this.rows()),
    { equal: draftsEqual },
  );

  readonly draftRows = linkedSignal<readonly ProfileLanguageDraft[]>(() => {
    const saved = this.savedDrafts();
    if (saved.length > 0 || !this.suggestBrowserLanguage()) {
      return [...saved];
    }
    const suggestion = suggestBrowserNativeLanguage();
    return suggestion
      ? [
          {
            code: suggestion.code,
            role: 'NATIVE',
            isPrimaryNative: true,
            level: null,
          },
        ]
      : [];
  });

  readonly addCode = signal('');
  readonly addRole = signal<LanguageType>('LEARNING');
  readonly addLevel = signal<ProficiencyLevel>('BEGINNER');
  readonly selectedLanguageOption = computed(() => this.languageByCode.get(this.addCode()) ?? null);

  readonly displayRows = computed<readonly ProfileLanguageRow[]>(() =>
    this.draftRows().map((draft) => {
      const displayName = displayLanguageName(draft.code) || draft.code;
      return {
        code: draft.code,
        displayName,
        nativeName: nativeLanguageName(draft.code, displayName),
        role: draft.role,
        isPrimaryNative: draft.isPrimaryNative,
        level: draft.role === 'LEARNING' ? (draft.level ?? 'BEGINNER') : null,
      };
    }),
  );

  readonly hasNative = computed(() => this.draftRows().some((r) => r.role === 'NATIVE'));
  readonly hasPrimaryNative = computed(() =>
    this.draftRows().some((row) => row.role === 'NATIVE' && row.isPrimaryNative),
  );
  readonly atLimit = computed(() => this.draftRows().length >= this.maxLanguages());
  readonly learningCount = computed(() => this.draftRows().filter((row) => row.role === 'LEARNING').length);
  readonly atLearningLimit = computed(() => this.learningCount() >= MAX_LEARNING_LANGUAGES);
  readonly overLearningLimit = computed(() => this.learningCount() > MAX_LEARNING_LANGUAGES);
  readonly showAddPicker = computed(
    () => !this.atLimit() && (!this.hasNative() || this.allowAdditionalNative() || !this.atLearningLimit()),
  );
  readonly newLanguageRole = computed<LanguageType>(() => {
    if (!this.hasNative()) return 'NATIVE';
    if (!this.allowAdditionalNative()) return 'LEARNING';
    return this.atLearningLimit() ? 'NATIVE' : this.addRole();
  });
  readonly addLanguageTitle = computed(() => {
    if (!this.hasNative()) return 'Choose your native language';
    return this.atLearningLimit() ? 'Add a language you speak' : 'Add a language';
  });
  readonly learningLimitNotice = computed(() => {
    if (this.overLearningLimit()) return 'Keep two learning languages to save language changes.';
    if (this.atLearningLimit()) return LEARNING_LANGUAGE_LIMIT_MESSAGE + ' Remove one to add another.';
    return null;
  });
  readonly limitNotice = computed(() => {
    const remaining = Math.max(0, this.maxLanguages() - this.draftRows().length);
    return remaining <= 3 ? `${remaining} language slots left` : null;
  });
  readonly browserSuggestion = computed(() => {
    if (!this.suggestBrowserLanguage() || this.hasNative()) return null;
    const suggestion = suggestBrowserNativeLanguage();
    if (!suggestion) return null;
    const alreadyListed = this.draftRows().some(
      (r) => languageBaseCode(r.code) === languageBaseCode(suggestion.code),
    );
    return alreadyListed ? null : suggestion;
  });

  readonly excludedBaseCodes = computed<ReadonlySet<string>>(
    () => new Set(this.draftRows().map((r) => languageBaseCode(r.code))),
  );

  readonly canAdd = computed(
    () => !this.busy() && this.showAddPicker() && this.addCode().trim().length > 0 &&
      !this.excludedBaseCodes().has(languageBaseCode(this.addCode())),
  );

  readonly dirty = computed(() => !draftsEqual(this.draftRows(), this.savedDrafts()));
  readonly canSave = computed(
    () =>
      this.dirty() &&
      this.draftRows().length > 0 &&
      this.draftRows().length <= this.maxLanguages() &&
      !this.overLearningLimit() &&
      this.draftRows().some((r) => r.role === 'NATIVE' && r.isPrimaryNative),
  );

  constructor() {
    effect(() => {
      if (this.destroyRef.destroyed) return;
      this.draftChange.emit(this.draftRows());
    });
    effect(() => {
      if (this.destroyRef.destroyed) return;
      this.dirtyChange.emit(this.dirty());
    });
    effect(() => {
      if (this.destroyRef.destroyed) return;
      this.canSaveChange.emit(this.canSave());
    });
  }

  onAddOptionSelected(code: string, autoAdd = false): void {
    this.addCode.set(code);
    if (autoAdd && this.canAdd()) {
      this.addSelectedLanguage();
    }
  }

  openBrowseLanguages(event?: Event, replaceNative = false): void {
    event?.stopPropagation();
    if (this.busy() || (!replaceNative && !this.showAddPicker())) return;
    if (event?.currentTarget instanceof HTMLElement) {
      event.currentTarget.focus({ preventScroll: true });
    }
    const addImmediately = this.breakpoints.isMatched('(max-width: 47.99rem)') || !this.hasNative();
    openSearchablePicker(
      this.dialog,
      this.breakpoints,
      {
        title: replaceNative ? 'Choose your native language' : this.addLanguageTitle(),
        searchLabel: 'Search languages',
        searchPlaceholder: 'Language, native name, or code…',
        allGroupLabel: 'All languages',
        emptyNoun: 'languages',
        options: this.indexedLanguages,
        selectedValue: this.addCode(),
        excludedValues: this.excludedBaseCodes(),
        fallbackIcon: 'translate',
      },
      this.bottomSheet,
    ).subscribe((selected) => {
      if (!selected) return;
      if (replaceNative) {
        this.draftRows.update((rows) =>
          rows.map((row) => row.isPrimaryNative ? { ...row, code: selected } : row),
        );
      } else {
        this.onAddOptionSelected(selected, addImmediately);
      }
    });
  }

  onAddRoleChange(role: LanguageType): void {
    this.addRole.set(role);
  }

  addSelectedLanguage(): void {
    const code = this.addCode().trim();
    if (!code || !this.canAdd()) return;
    const role = this.newLanguageRole();
    const isPrimary = role === 'NATIVE' && !this.hasNative();
    const level: ProficiencyLevel | null = role === 'LEARNING' ? this.addLevel() : null;

    this.draftRows.update((prev) => [
      ...prev,
      {
        code,
        role,
        isPrimaryNative: isPrimary,
        level,
      },
    ]);
    this.addCode.set('');
    this.addRole.set('LEARNING');
    this.addLevel.set('BEGINNER');
  }

  applyBrowserSuggestion(): void {
    const suggestion = this.browserSuggestion();
    if (!suggestion || this.atLimit() || this.busy()) return;
    this.draftRows.update((prev) => [
      {
        code: suggestion.code,
        role: 'NATIVE',
        isPrimaryNative: !prev.some((r) => r.role === 'NATIVE' && r.isPrimaryNative),
        level: null,
      },
      ...prev,
    ]);
  }

  changeRowRole(code: string, nextRole: LanguageType): void {
    if (nextRole === 'NATIVE' && !this.allowAdditionalNative()) return;
    this.draftRows.update((prev) =>
      prev.map((row) => {
        if (row.code !== code || row.isPrimaryNative) return row;
        if (row.role === 'NATIVE' && nextRole === 'LEARNING' && this.atLearningLimit()) return row;
        return {
          ...row,
          role: nextRole,
          isPrimaryNative: false,
          level: nextRole === 'LEARNING' ? (row.level ?? 'BEGINNER') : null,
        };
      }),
    );
  }

  changeRowLevel(code: string, level: ProficiencyLevel): void {
    this.draftRows.update((prev) =>
      prev.map((row) => (row.code === code ? { ...row, level } : row)),
    );
  }

  makePrimary(code: string): void {
    if (!this.allowSetPrimary()) return;
    this.draftRows.update((prev) => {
      const updated = prev.map((row) => {
        if (row.code === code) {
          return { ...row, role: 'NATIVE' as const, isPrimaryNative: true, level: null };
        }
        if (row.isPrimaryNative) {
          return { ...row, isPrimaryNative: false };
        }
        return row;
      });
      const primary = updated.filter((r) => r.isPrimaryNative);
      const otherNatives = updated.filter((r) => r.role === 'NATIVE' && !r.isPrimaryNative);
      const learning = updated.filter((r) => r.role === 'LEARNING');
      return [...primary, ...otherNatives, ...learning];
    });
  }

  removeRow(code: string): void {
    this.draftRows.update((prev) => prev.filter((row) => row.code !== code || row.isPrimaryNative));
  }

  reset(): void {
    this.draftRows.set([...this.savedDrafts()]);
    this.addCode.set('');
    this.addRole.set('LEARNING');
    this.addLevel.set('BEGINNER');
  }
}
