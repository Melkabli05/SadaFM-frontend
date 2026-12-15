import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-language-picker-trigger',
  imports: [MatButtonModule, MatIconModule],
  templateUrl: './language-picker-trigger.html',
  styleUrl: './language-picker-trigger.scss',
})
export class LanguagePickerTrigger {
  readonly buttonId = input('');
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly flagCode = input<string | null>(null);
  readonly nativeName = input<string | null>(null);
  readonly rtlNativeName = input(false);
  readonly fallbackIcon = input('translate');
  readonly presentation = input<'plain' | 'practice' | 'speaker'>('plain');
  readonly languageCode = input<string | null>(null);
  readonly motionRevision = input(0);
  readonly placeholder = input(false);
  readonly required = input(false);
  readonly invalid = input(false);
  readonly describedBy = input<string | null>(null);
  readonly disabled = input(false);
  /** Right-align label/value on mobile (e.g. the native-language side). */
  readonly alignEnd = input(false);
  readonly activate = output<Event>();
}
