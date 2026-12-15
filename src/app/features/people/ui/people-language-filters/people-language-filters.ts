import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MAT_BOTTOM_SHEET_DATA, MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { partitionPickerOptions } from '../../../../core/utils/picker-search.utils';
import { DialogHeader } from '../../../../shared/ui/dialog-header/dialog-header';
import { SearchField } from '../../../../shared/ui/search-field/search-field';
import { getIndexedLanguageOptions } from '../../../../shared/ui/searchable-picker-dialog/picker-catalogs';

export interface PeopleLanguageFiltersValue {
  readonly spoken: string | null;
  readonly learning: string | null;
}

interface LanguageOption {
  readonly code: string;
  readonly label: string;
}

export interface PeopleLanguageFiltersData {
  readonly value: PeopleLanguageFiltersValue;
  readonly spokenOptions: readonly LanguageOption[];
  readonly learningOptions: readonly LanguageOption[];
}

const VISIBLE_OPTIONS = 8;

@Component({
  selector: 'app-people-language-filters',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, DialogHeader, SearchField],
  templateUrl: './people-language-filters.html',
  styleUrl: './people-language-filters.scss',
})
export class PeopleLanguageFilters {
  private readonly dialog = inject(
    MatDialogRef<PeopleLanguageFilters, PeopleLanguageFiltersValue>,
    { optional: true },
  );
  private readonly sheet = inject(
    MatBottomSheetRef<PeopleLanguageFilters, PeopleLanguageFiltersValue>,
    { optional: true },
  );
  private readonly data = (inject(MAT_DIALOG_DATA, { optional: true }) ??
    inject(MAT_BOTTOM_SHEET_DATA)) as PeopleLanguageFiltersData;

  protected readonly value = signal(this.data.value);
  private readonly queries = signal({ spoken: '', learning: '' });

  protected readonly groups = computed(() => [
    this.group('spoken', 'They speak', 'graphic_eq', this.data.spokenOptions),
    this.group('learning', 'They are learning', 'school', this.data.learningOptions),
  ]);

  private group(
    key: keyof PeopleLanguageFiltersValue,
    label: string,
    icon: string,
    options: readonly LanguageOption[],
  ) {
    const query = this.queries()[key];
    const searchable = options.length > VISIBLE_OPTIONS;
    const selected = this.value()[key];
    const allowed = new Set(options.map(({ code }) => code));
    const results =
      searchable && query.trim()
        ? partitionPickerOptions(
            getIndexedLanguageOptions().filter(({ item }) => allowed.has(item.value)),
            query,
            { maxSearchResults: VISIBLE_OPTIONS },
          ).results.map(({ value, label }) => ({ code: value, label }))
        : options.filter(({ code }, index) => index < VISIBLE_OPTIONS || code === selected);
    return { key, label, icon, query, searchable, results };
  }

  protected setQuery(key: keyof PeopleLanguageFiltersValue, query: string): void {
    this.queries.update((old) => ({ ...old, [key]: query }));
  }

  protected select(key: keyof PeopleLanguageFiltersValue, code: string | null): void {
    this.value.update((old) => ({ ...old, [key]: code }));
  }

  protected reset(): void {
    this.value.set({ spoken: null, learning: null });
    this.queries.set({ spoken: '', learning: '' });
  }

  protected close(result?: PeopleLanguageFiltersValue): void {
    if (this.dialog) this.dialog.close(result);
    else this.sheet?.dismiss(result);
  }
}
