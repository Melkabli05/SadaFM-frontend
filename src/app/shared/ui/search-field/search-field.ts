import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';

/**
 * The one shared search input for SadaFM.
 *
 * Controlled component: the consumer owns the value and updates it from
 * `valueChange` (typing and clearing both emit). Enter emits `submitted`
 * with the current text instead of submitting a surrounding form.
 *
 * Minimal API: `value`, `placeholder`, `ariaLabel`, `clearable`,
 * `valueChange`, `submitted`. `label` renders the floating Material label
 * (and names the input when `ariaLabel` is omitted); `maxLength`,
 * `inputId`, and `autocapitalize` exist only to preserve existing
 * consumer behaviour. Call `focus()` to focus the input, e.g. when a
 * dialog or menu opens. Clearing refocuses the input.
 *
 * Layout stays with the consumer: put sizing classes on the host element
 * (`<app-search-field class="people-search-field" … />`).
 */
@Component({
  selector: 'app-search-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule],
  host: {
    class: 'search-field',
  },
  templateUrl: './search-field.html',
  styleUrl: './search-field.scss',
})
export class SearchField {
  private readonly inputRef = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  /** Current search text, owned by the consumer. */
  readonly value = input('');
  /** Floating Material label; omit for a placeholder-only field. */
  readonly label = input('');
  readonly appearance = input<'outline' | 'fill'>('outline');
  readonly disabled = input(false);
  readonly placeholder = input('');
  /** Accessible name; defaults to `label`, then to "Search". */
  readonly ariaLabel = input('');
  /** Show the clear (×) button while the value is non-empty. */
  readonly clearable = input(true);
  readonly maxLength = input<number | null>(null);
  /** Id for the inner input, when a consumer or spec addresses it directly. */
  readonly inputId = input('');
  readonly autocapitalize = input<'none' | 'words' | 'sentences' | 'characters'>('none');

  readonly valueChange = output<string>();
  readonly submitted = output<string>();
  readonly arrowDown = output<Event>();

  readonly resolvedAriaLabel = computed(() => this.ariaLabel() || (this.label() ? null : 'Search'));

  focus(): void {
    this.inputRef()?.nativeElement.focus({ preventScroll: true });
  }

  onInput(event: Event): void {
    const value = event.target instanceof HTMLInputElement ? event.target.value : '';
    this.valueChange.emit(value);
  }

  onEnter(event: Event): void {
    event.preventDefault();
    const value = event.target instanceof HTMLInputElement ? event.target.value : this.value();
    this.submitted.emit(value);
  }

  clear(): void {
    this.valueChange.emit('');
    this.focus();
  }
}
