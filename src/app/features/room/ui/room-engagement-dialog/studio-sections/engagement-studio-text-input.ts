import { Component, input, output } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { IonInput, IonNote } from '@ionic/angular';
import { isNative } from '../../../../../core/native/platform';

@Component({
  selector: 'app-engagement-studio-text-input',
  imports: [MatFormFieldModule, MatInputModule, IonInput, IonNote],
  template: `
    @if (useIonicControls) {
      <ion-input
        [id]="inputId()"
        [label]="label()"
        labelPlacement="floating"
        fill="outline"
        [dir]="direction()"
        [maxlength]="maxLength()"
        [enterkeyhint]="enterKeyHint()"
        [autocomplete]="autocomplete()"
        [autocapitalize]="autocapitalize()"
        [attr.aria-label]="ariaLabel()"
        [value]="value()"
        [placeholder]="placeholder()"
        [clearInput]="clearInput()"
        (ionInput)="valueChange.emit($event.detail.value ?? '')"
      />
      @if (error()) {
        <ion-note color="danger">{{ error() }}</ion-note>
      }
      @if (hint()) {
        <ion-note>{{ hint() }}</ion-note>
      }
    } @else {
      <mat-form-field class="full-width" subscriptSizing="dynamic">
        <mat-label>{{ label() }}</mat-label>
        <input
          matInput
          [id]="inputId()"
          [dir]="direction()"
          [attr.maxlength]="maxLength()"
          [attr.enterkeyhint]="enterKeyHint()"
          [autocomplete]="autocomplete()"
          [autocapitalize]="autocapitalize()"
          [attr.aria-label]="ariaLabel()"
          [value]="value()"
          [placeholder]="placeholder()"
          (input)="onWebInput($event)"
        />
        @if (error()) {
          <mat-error>{{ error() }}</mat-error>
        }
        @if (hint()) {
          <mat-hint align="end">{{ hint() }}</mat-hint>
        }
      </mat-form-field>
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .full-width {
      width: 100%;
    }
  `,
})
export class EngagementStudioTextInput {
  readonly useIonicControls = isNative();
  readonly inputId = input.required<string>();
  readonly label = input.required<string>();
  readonly value = input('');
  readonly maxLength = input<number | null>(null);
  readonly placeholder = input('');
  readonly clearInput = input(false);
  readonly direction = input<'auto' | 'ltr' | 'rtl'>('auto');
  readonly enterKeyHint = input('next');
  readonly autocomplete = input('off');
  readonly autocapitalize = input('sentences');
  readonly ariaLabel = input<string | null>(null);
  readonly error = input<string | null>(null);
  readonly hint = input<string | null>(null);

  readonly valueChange = output<string>();

  onWebInput(event: Event): void {
    this.valueChange.emit((event.target as HTMLInputElement | null)?.value ?? '');
  }
}
