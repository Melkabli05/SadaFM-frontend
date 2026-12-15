import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';

@Component({
  selector: 'app-filter-trigger',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatTooltipModule],
  template: `
    <button
      #trigger
      matButton="tonal"
      type="button"
      aria-haspopup="dialog"
      [disabled]="disabled()"
      [attr.aria-label]="accessibleLabel()"
      [class.has-filters]="count() > 0"
      [matTooltip]="label()"
      (click)="opened.emit()"
    >
      <mat-icon aria-hidden="true">tune</mat-icon>
      @if (count()) {
        <span aria-hidden="true">{{ count() }}</span>
      }
    </button>
  `,
  styleUrl: './filter-trigger.scss',
})
export class FilterTrigger {
  private readonly trigger = viewChild('trigger', { read: ElementRef<HTMLButtonElement> });

  focus(): void {
    this.trigger()?.nativeElement.focus({ preventScroll: true });
  }

  readonly label = input('Filters');
  readonly count = input(0);
  readonly disabled = input(false);
  readonly opened = output<void>();
  protected readonly accessibleLabel = computed(() =>
    this.count() ? `${this.label()}, ${this.count()} active` : this.label(),
  );
}
