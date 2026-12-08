import { BreakpointObserver } from '@angular/cdk/layout';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogConfig,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { AppDialogService } from '../../../core/services/app-dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import type { Observable } from 'rxjs';
import { IonButton, IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonList, IonListHeader, IonSearchbar, IonTitle, IonToolbar } from '@ionic/angular';
import { isNative } from '../../../core/native/platform';
import {
  partitionPickerOptions,
  type IndexedPickerOption,
  type PickerOptionItem,
} from '../../../core/utils/picker-search.utils';

export interface SearchablePickerDialogData {
  readonly title: string;
  readonly searchLabel?: string;
  readonly searchPlaceholder?: string;
  readonly allGroupLabel?: string;
  readonly emptyNoun?: string;
  readonly options: readonly IndexedPickerOption[];
  readonly selectedValue?: string | null;
  readonly excludedValues?: ReadonlySet<string>;
  readonly allowClear?: boolean;
  readonly clearLabel?: string;
  readonly fallbackIcon?: string;
}

export function openSearchablePicker(
  dialog: AppDialogService,
  breakpoints: BreakpointObserver,
  data: SearchablePickerDialogData,
): Observable<string | undefined> {
  const isMobile = breakpoints.isMatched('(max-width: 47.99rem)');
  const config: MatDialogConfig<SearchablePickerDialogData> = isMobile
    ? {
        data,
        panelClass: 'spd-sheet-panel',
        width: '100%',
        maxWidth: '100%',
        maxHeight: '86dvh',
        position: { bottom: '0px' },
        autoFocus: 'dialog',
      }
    : {
        data,
        width: 'min(460px, 92vw)',
        maxWidth: '92vw',
        maxHeight: '82dvh',
        autoFocus: 'dialog',
      };

  return dialog
    .open<SearchablePickerDialog, SearchablePickerDialogData, string | undefined>(
      SearchablePickerDialog,
      config,
    )
    .afterClosed();
}

@Component({
  selector: 'app-searchable-picker-dialog',
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatDividerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonSearchbar,
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './searchable-picker-dialog.html',
  styleUrl: './searchable-picker-dialog.scss',
})
export class SearchablePickerDialog {
  private readonly dialogRef = inject(MatDialogRef<SearchablePickerDialog, string | undefined>);
  readonly data = inject<SearchablePickerDialogData>(MAT_DIALOG_DATA);
  readonly useIonicControls = isNative();

  private readonly searchInputRef = viewChild<ElementRef<HTMLInputElement>>('searchInput');
  private readonly listboxRef = viewChild<ElementRef<HTMLDivElement>>('listbox');

  readonly query = signal('');

  readonly partition = computed(() =>
    partitionPickerOptions(this.data.options, this.query(), {
      excludedValues: this.data.excludedValues,
      maxSearchResults: 80,
    }),
  );

  readonly sections = computed(() => {
    const part = this.partition();
    if (part.mode === 'search')
      return part.results.length ? [{ label: '', options: part.results }] : [];
    return [
      { label: 'Popular', options: part.popular },
      { label: this.data.allGroupLabel ?? 'All', options: part.rest },
    ].filter((section) => section.options.length > 0);
  });

  readonly announcement = computed(() => {
    const q = this.query().trim();
    const part = this.partition();
    if (!q) {
      return `Showing ${part.popular.length} popular options first, out of ${part.totalCount} total.`;
    }
    if (part.totalCount === 0) {
      return `No ${this.data.emptyNoun ?? 'options'} match ${q}.`;
    }
    return part.totalCount === 1
      ? `1 matching ${this.data.emptyNoun ?? 'option'}.`
      : `${part.totalCount} matching ${this.data.emptyNoun ?? 'options'}.`;
  });

  constructor() {
    afterNextRender(() => {
      if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches) {
        this.searchInputRef()?.nativeElement.focus({ preventScroll: true });
      }
      if (this.data.selectedValue) {
        const selectedEl = this.listboxRef()?.nativeElement.querySelector<HTMLElement>(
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

  onQueryInput(event: Event): void {
    const value = event.target instanceof HTMLInputElement ? event.target.value : '';
    this.query.set(value);
  }

  onIonicQueryInput(event: CustomEvent<{ value?: string | null }>): void {
    this.query.set(event.detail.value ?? '');
  }

  clearSearch(): void {
    this.query.set('');
    this.searchInputRef()?.nativeElement.focus({ preventScroll: true });
  }

  close(): void {
    this.dialogRef.close(undefined);
  }

  optionAriaLabel(option: PickerOptionItem): string {
    return option.sublabel ? `${option.label}, ${option.sublabel}` : option.label;
  }

  select(value: string): void {
    this.dialogRef.close(value);
  }

  onSearchEnter(event: Event): void {
    const part = this.partition();
    if (part.mode === 'search' && part.results.length > 0) {
      event.preventDefault();
      this.select(part.results[0]!.value);
    }
  }

  onSearchKeydown(event: KeyboardEvent): void {
    if (event.key !== 'ArrowDown') return;
    const first =
      this.listboxRef()?.nativeElement.querySelector<HTMLButtonElement>('button[role="option"]');
    if (first) {
      event.preventDefault();
      first.focus();
    }
  }

  onOptionKeydown(event: KeyboardEvent): void {
    const listEl = this.listboxRef()?.nativeElement;
    if (!listEl) return;
    const buttons = Array.from(listEl.querySelectorAll<HTMLButtonElement>('button[role="option"]'));
    const idx = buttons.indexOf(event.currentTarget as HTMLButtonElement);
    if (idx < 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      buttons[Math.min(buttons.length - 1, idx + 1)]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (idx === 0) {
        this.searchInputRef()?.nativeElement.focus();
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
