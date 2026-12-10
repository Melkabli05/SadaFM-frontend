import { BreakpointObserver } from '@angular/cdk/layout';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatAutocompleteModule, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { map } from 'rxjs';
import type { LanguageType, ProficiencyLevel } from '../../../../core/auth/auth.models';
import {
  normalizeSearchText,
  partitionPickerOptions,
  type PickerOptionItem,
} from '../../../../core/utils/picker-search.utils';
import { getIndexedLanguageOptions } from '../../../../shared/ui/searchable-picker-dialog/picker-catalogs';
import { openSearchablePicker } from '../../../../shared/ui/searchable-picker-dialog/searchable-picker-dialog';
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
    MatAutocompleteModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatTooltipModule,
    LevelMeter,
    LanguagePickerTrigger,
  ],
  templateUrl: './profile-languages-section.html',
  styleUrl: './profile-languages-section.scss',
})
export class ProfileLanguagesSection {
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly autocompleteTrigger = viewChild(MatAutocompleteTrigger);
  private readonly addLanguageInputRef =
    viewChild<ElementRef<HTMLInputElement>>('addLanguageInput');
  private readonly indexedLanguages = getIndexedLanguageOptions().map((option) => ({
    ...option,
    item: { ...option.item, flagCode: null },
  }));

  readonly isMobilePicker = toSignal(
    this.breakpoints
      .observe(['(max-width: 47.99rem)', '(pointer: coarse)'])
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );

  readonly rows = input<readonly ProfileLanguageRow[]>([]);
  readonly editing = input(false);
  readonly busy = input(false);
  readonly maxLanguages = input(PROFILE_MAX_LANGUAGES);
  readonly allowSetPrimary = input(true);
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

  readonly addQuery = signal('');
  readonly addCode = signal('');
  readonly addRole = signal<LanguageType>('LEARNING');
  readonly addLevel = signal<ProficiencyLevel>('BEGINNER');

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
  readonly limitNotice = computed(() => {
    const remaining = Math.max(0, this.maxLanguages() - this.draftRows().length);
    return remaining <= 3 ? `${remaining} language slots left` : null;
  });
  readonly mobilePickerAriaLabel = computed(() =>
    this.hasNative()
      ? 'Add another language'
      : 'Native language: Not chosen. Choose your native language',
  );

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

  readonly partition = computed(() =>
    partitionPickerOptions(this.indexedLanguages, this.addQuery(), {
      excludedValues: this.excludedBaseCodes(),
      maxSearchResults: 60,
    }),
  );

  readonly filteredOptions = computed<readonly PickerOptionItem[]>(() => {
    const part = this.partition();
    return part.mode === 'browse' ? [...part.popular, ...part.rest] : part.results;
  });

  readonly searchStatus = computed(() => {
    const part = this.partition();
    if (part.mode !== 'search') return '';
    if (part.totalCount === 0) return 'No matching languages';
    return part.totalCount === 1 ? '1 matching language' : `${part.totalCount} matching languages`;
  });

  readonly canAdd = computed(
    () => !this.busy() && !this.atLimit() && this.addCode().trim().length > 0,
  );

  readonly dirty = computed(() => !draftsEqual(this.draftRows(), this.savedDrafts()));
  readonly canSave = computed(
    () =>
      this.dirty() &&
      this.draftRows().length > 0 &&
      this.draftRows().length <= this.maxLanguages() &&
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

  onAddInput(event: Event): void {
    const value = event.target instanceof HTMLInputElement ? event.target.value : '';
    this.addQuery.set(value);
    const normalized = normalizeSearchText(value);
    if (!normalized) {
      this.addCode.set('');
      return;
    }
    const usedBases = this.excludedBaseCodes();
    const exact = this.indexedLanguages.find(
      (entry) =>
        !usedBases.has(languageBaseCode(entry.item.value)) &&
        (entry.normalizedCode === normalized ||
          entry.normalizedLabel === normalized ||
          entry.normalizedTerms.includes(normalized)),
    );
    this.addCode.set(exact ? exact.item.value : '');
  }

  onAddOptionSelected(code: string, autoAdd = false): void {
    this.addCode.set(code);
    this.addQuery.set(displayLanguageName(code) || code);
    if (autoAdd && this.canAdd()) {
      this.addSelectedLanguage();
    }
  }

  clearAddSearch(reopen = false, event?: Event): void {
    event?.stopPropagation();
    this.addQuery.set('');
    this.addCode.set('');
    if (reopen) {
      this.addLanguageInputRef()?.nativeElement.focus({ preventScroll: true });
      this.autocompleteTrigger()?.openPanel();
    }
  }

  openBrowseLanguages(event?: Event): void {
    event?.stopPropagation();
    if (this.busy() || this.atLimit()) return;
    this.autocompleteTrigger()?.closePanel();
    this.addLanguageInputRef()?.nativeElement.blur();
    if (event?.currentTarget instanceof HTMLElement) {
      event.currentTarget.focus({ preventScroll: true });
    }
    openSearchablePicker(this.dialog, this.breakpoints, {
      title: this.hasNative() ? 'Add a language' : 'Choose your native language',
      searchLabel: 'Search languages',
      searchPlaceholder: 'Language, native name, or code…',
      allGroupLabel: 'All languages',
      emptyNoun: 'languages',
      options: this.indexedLanguages,
      excludedValues: this.excludedBaseCodes(),
      fallbackIcon: 'translate',
    }).subscribe((selected) => {
      if (selected) {
        this.onAddOptionSelected(selected, true);
      }
    });
  }

  onAddEnter(event: Event): void {
    if (this.canAdd()) {
      event.preventDefault();
      this.addSelectedLanguage();
      return;
    }
    const part = this.partition();
    if (part.mode === 'search' && part.results.length === 1) {
      event.preventDefault();
      this.onAddOptionSelected(part.results[0]!.value, true);
    }
  }

  onAddRoleChange(role: LanguageType): void {
    this.addRole.set(role);
  }

  addSelectedLanguage(): void {
    const code = this.addCode().trim();
    if (!code || !this.canAdd()) return;
    const role = this.hasNative() ? this.addRole() : 'NATIVE';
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
    this.addQuery.set('');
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
    this.draftRows.update((prev) =>
      prev.map((row) => {
        if (row.code !== code || row.isPrimaryNative) return row;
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
    this.addQuery.set('');
    this.addCode.set('');
    this.addRole.set('LEARNING');
    this.addLevel.set('BEGINNER');
  }
}
