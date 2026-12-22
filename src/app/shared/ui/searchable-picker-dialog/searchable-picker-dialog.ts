import { BreakpointObserver } from '@angular/cdk/layout';
import {
  afterNextRender,
  Component,
  computed,
  type ElementRef,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import {
  MAT_BOTTOM_SHEET_DATA,
  MatBottomSheet,
  MatBottomSheetRef,
} from '@angular/material/bottom-sheet';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogConfig,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import type { Observable } from 'rxjs';
import {
  partitionPickerOptions,
  type IndexedPickerOption,
  type PickerOptionItem,
} from '../../../core/utils/picker-search.utils';
import { keepSheetAboveKeyboard } from '../../utils/keep-sheet-above-keyboard';
import { DialogHeader } from '../dialog-header/dialog-header';
import { SearchField } from '../search-field/search-field';

export interface SearchablePickerDialogData {
  readonly title: string;
  readonly searchLabel?: string;
  readonly searchPlaceholder?: string;
  readonly allGroupLabel?: string;
  readonly emptyNoun?: string;
  readonly options: readonly IndexedPickerOption[];
  readonly preferredValues?: readonly string[];
  readonly selectedValue?: string | null;
  readonly excludedValues?: ReadonlySet<string>;
  readonly allowClear?: boolean;
  readonly clearLabel?: string;
  readonly fallbackIcon?: string;
}

const PICKER_SHEET_CLASS = 'sada-searchable-picker-sheet';

export function openSearchablePicker(
  dialog: MatDialog,
  breakpoints: BreakpointObserver,
  data: SearchablePickerDialogData,
  bottomSheet?: MatBottomSheet,
): Observable<string | undefined> {
  const isMobile = breakpoints.isMatched('(max-width: 47.99rem)');
  if (isMobile && bottomSheet) {
    return bottomSheet
      .open<SearchablePickerDialog, SearchablePickerDialogData, string>(
        SearchablePickerDialog,
        { data, ariaLabel: data.title, panelClass: PICKER_SHEET_CLASS, autoFocus: 'dialog' },
      )
      .afterDismissed();
  }
  const config: MatDialogConfig<SearchablePickerDialogData> = isMobile
    ? {
        data,
        panelClass: ['spd-sheet-panel', 'sada-picker-dialog'],
        width: '100%',
        maxWidth: '100%',
        maxHeight: '86dvh',
        position: { bottom: '0px' },
        autoFocus: 'dialog',
      }
    : {
        data,
        panelClass: 'sada-picker-dialog',
        width: 'min(460px, 92vw)',
        maxWidth: '92vw',
        maxHeight: '82dvh',
        autoFocus: 'dialog',
      };

  return dialog
    .open<
      SearchablePickerDialog,
      SearchablePickerDialogData,
      string | undefined
    >(SearchablePickerDialog, config)
    .afterClosed();
}

@Component({
  selector: 'app-searchable-picker-dialog',
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatDividerModule,
    MatIconModule,
    DialogHeader,
    SearchField,
  ],
  templateUrl: './searchable-picker-dialog.html',
  styleUrl: './searchable-picker-dialog.scss',
})
export class SearchablePickerDialog {
  private readonly sheetRef = inject(MatBottomSheetRef<SearchablePickerDialog, string>, {
    optional: true,
  });
  private readonly dialogRef = inject(MatDialogRef<SearchablePickerDialog, string>, {
    optional: true,
  });
  readonly data = this.sheetRef
    ? inject<SearchablePickerDialogData>(MAT_BOTTOM_SHEET_DATA)
    : inject<SearchablePickerDialogData>(MAT_DIALOG_DATA);

  private readonly searchFieldRef = viewChild<SearchField>('searchField');
  private readonly listboxRef =
    viewChild<ElementRef<HTMLDivElement>>('listbox');

  readonly query = signal('');

  private readonly preferredRanks = new Map(
    (this.data.preferredValues ?? []).map((code, index) => [code, index]),
  );
  private readonly roomOptions = this.preferredRanks.size
    ? this.data.options.map((entry) => ({
        ...entry,
        item: {
          ...entry.item,
          popularRank: this.preferredRanks.get(entry.item.value),
        },
      }))
    : this.data.options;

  readonly groupLabel = this.preferredRanks.size ? 'Your languages' : 'Popular';
  readonly partition = computed(() =>
    partitionPickerOptions(this.roomOptions, this.query(), {
      excludedValues: this.data.excludedValues,
      maxSearchResults: 80,
    }),
  );

  readonly tabStopValue = linkedSignal(() => {
    const part = this.partition();
    if (part.mode === 'search') return part.results[0]?.value ?? null;

    const selected = part.popular.find((option) => this.isSelected(option.value)) ??
      part.rest.find((option) => this.isSelected(option.value));
    return selected?.value ??
      (this.data.allowClear ? '' : (part.popular[0]?.value ?? part.rest[0]?.value ?? null));
  });

  readonly announcement = computed(() => {
    const q = this.query().trim();
    const part = this.partition();
    if (!q) {
      return this.preferredRanks.size
        ? `Your languages: ${part.popular.length} of ${part.totalCount} options shown first.`
        : `Showing ${part.popular.length} popular options first, out of ${part.totalCount} total.`;
    }
    if (part.totalCount === 0) {
      return `No ${this.data.emptyNoun ?? 'options'} match ${q}.`;
    }
    return part.totalCount === 1
      ? `1 matching ${this.data.emptyNoun ?? 'option'}.`
      : `${part.totalCount} matching ${this.data.emptyNoun ?? 'options'}.`;
  });

  constructor() {
    if (this.sheetRef) keepSheetAboveKeyboard(PICKER_SHEET_CLASS);
    afterNextRender(() => {
      if (
        !this.sheetRef &&
        typeof window !== 'undefined' &&
        window.matchMedia?.('(pointer: fine)').matches
      ) {
        this.searchFieldRef()?.focus();
      }
      if (this.data.selectedValue) {
        const selectedEl =
          this.listboxRef()?.nativeElement.querySelector<HTMLElement>(
            'button[aria-selected="true"]',
          );
        selectedEl?.scrollIntoView?.({ block: 'nearest' });
      }
    });
  }

  isSelected(value: string): boolean {
    const selected = this.data.selectedValue?.trim().toLowerCase() ?? '';
    return selected.length > 0 && value.trim().toLowerCase() === selected;
  }

  clearSearch(): void {
    this.query.set('');
    this.searchFieldRef()?.focus();
  }

  select(value: string): void {
    if (this.sheetRef) this.sheetRef.dismiss(value);
    else this.dialogRef?.close(value);
  }

  dismissSheet(): void {
    this.sheetRef?.dismiss();
  }

  onSearchSubmitted(): void {
    const part = this.partition();
    if (part.mode === 'search' && part.results.length > 0) {
      this.select(part.results[0]!.value);
    }
  }

  onSearchArrowDown(event: Event): void {
    const tabStop =
      this.listboxRef()?.nativeElement.querySelector<HTMLButtonElement>(
        'button[role="option"][tabindex="0"]',
      );
    if (tabStop) {
      event.preventDefault();
      tabStop.focus();
    }
  }

  onOptionKeydown(event: KeyboardEvent): void {
    const listEl = this.listboxRef()?.nativeElement;
    if (!listEl) return;
    const buttons = Array.from(
      listEl.querySelectorAll<HTMLButtonElement>('button[role="option"]'),
    );
    const idx = buttons.indexOf(event.currentTarget as HTMLButtonElement);
    if (idx < 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      buttons[Math.min(buttons.length - 1, idx + 1)]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (idx === 0) {
        this.searchFieldRef()?.focus();
      } else {
        buttons[idx - 1]?.focus();
      }
    } else if (event.key === 'Home') {
      event.preventDefault();
      buttons[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      buttons[buttons.length - 1]?.focus();
    }
  }

  trackOption(_index: number, opt: PickerOptionItem): string {
    return opt.value;
  }
}
