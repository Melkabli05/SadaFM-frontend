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
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import type { LanguageType, ProficiencyLevel } from '../../../../core/auth/auth.models';
import { LANGUAGE_CATALOG } from '../../../../core/utils/language-codes';
import { PROFICIENCY_LEVELS, PROFILE_MAX_LANGUAGES } from '../../constants/profile.constants';
import type { ProfileLanguageDraft } from '../../models/profile.model';
import {
  displayLanguageName,
  formatProficiencyLevel,
  languageBaseCode,
  languageFlagCodeFor,
  nativeLanguageName,
  type ProfileLanguageRow,
  suggestBrowserNativeLanguage,
} from '../../utils/profile-format.utils';
import { LevelMeter } from '../level-meter/level-meter';

interface LanguageCatalogOption {
  readonly code: string;
  readonly displayName: string;
  readonly nativeName: string | null;
  readonly flagCountryCode: string | null;
  readonly searchText: string;
}

const CATALOG_OPTIONS: readonly LanguageCatalogOption[] = LANGUAGE_CATALOG.map((entry) => {
  const displayName = displayLanguageName(entry.code) || entry.name;
  const nativeName = nativeLanguageName(entry.code, displayName);
  return {
    code: entry.code,
    displayName,
    nativeName,
    flagCountryCode: entry.flagCountryCode,
    searchText: `${displayName} ${entry.name} ${nativeName ?? ''} ${entry.code}`.toLowerCase(),
  };
}).sort((a, b) => a.displayName.localeCompare(b.displayName));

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
  ],
  templateUrl: './profile-languages-section.html',
  styleUrl: './profile-languages-section.scss',
})
export class ProfileLanguagesSection {
  private readonly destroyRef = inject(DestroyRef);

  readonly rows = input<readonly ProfileLanguageRow[]>([]);
  readonly editing = input(false);
  readonly busy = input(false);
  readonly maxLanguages = input(PROFILE_MAX_LANGUAGES);
  readonly allowSetPrimary = input(true);
  readonly suggestBrowserLanguage = input(true);

  readonly draftChange = output<readonly ProfileLanguageDraft[]>();
  readonly dirtyChange = output<boolean>();
  readonly canSaveChange = output<boolean>();

  readonly proficiencyLevels = PROFICIENCY_LEVELS;
  readonly formatLevel = formatProficiencyLevel;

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
        flagCountryCode: languageFlagCodeFor(draft.code),
        role: draft.role,
        isPrimaryNative: draft.isPrimaryNative,
        level: draft.role === 'LEARNING' ? (draft.level ?? 'BEGINNER') : null,
      };
    }),
  );

  readonly hasNative = computed(() => this.draftRows().some((r) => r.role === 'NATIVE'));
  readonly atLimit = computed(() => this.draftRows().length >= this.maxLanguages());
  readonly countText = computed(() => `${this.draftRows().length} / ${this.maxLanguages()}`);

  readonly browserSuggestion = computed(() => {
    if (!this.suggestBrowserLanguage() || this.hasNative()) return null;
    const suggestion = suggestBrowserNativeLanguage();
    if (!suggestion) return null;
    const alreadyListed = this.draftRows().some(
      (r) => languageBaseCode(r.code) === languageBaseCode(suggestion.code),
    );
    return alreadyListed ? null : suggestion;
  });

  readonly filteredOptions = computed<readonly LanguageCatalogOption[]>(() => {
    const usedBases = new Set(this.draftRows().map((r) => languageBaseCode(r.code)));
    const q = this.addQuery().trim().toLowerCase();
    return CATALOG_OPTIONS.filter(
      (opt) =>
        !usedBases.has(languageBaseCode(opt.code)) && (!q || opt.searchText.includes(q)),
    ).slice(0, 40);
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
    const trimmed = value.trim().toLowerCase();
    if (!trimmed) {
      this.addCode.set('');
      return;
    }
    const usedBases = new Set(this.draftRows().map((r) => languageBaseCode(r.code)));
    const exact = CATALOG_OPTIONS.find(
      (opt) =>
        !usedBases.has(languageBaseCode(opt.code)) &&
        (opt.displayName.toLowerCase() === trimmed || opt.code.toLowerCase() === trimmed),
    );
    this.addCode.set(exact ? exact.code : '');
  }

  onAddOptionSelected(code: string, autoAdd = false): void {
    this.addCode.set(code);
    this.addQuery.set(displayLanguageName(code) || code);
    if (autoAdd && this.canAdd()) {
      this.addSelectedLanguage();
    }
  }

  onAddEnter(event: Event): void {
    if (!this.canAdd()) return;
    event.preventDefault();
    this.addSelectedLanguage();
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
