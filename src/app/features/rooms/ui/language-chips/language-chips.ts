import { Component, input, output } from '@angular/core';
import { MatChipListboxChange, MatChipsModule } from '@angular/material/chips';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { LanguageFilterChip, RoomLangFilter } from '../../constants/rooms.constants';

@Component({
  selector: 'app-language-chips',
  imports: [MatButtonModule, MatChipsModule, MatIconModule],
  templateUrl: './language-chips.html',
  styleUrl: './language-chips.scss',
})
export class LanguageChips {
  readonly chips = input.required<readonly LanguageFilterChip[]>();
  readonly selected = input.required<RoomLangFilter>();
  readonly filterChange = output<RoomLangFilter>();
  readonly browseLanguages = output<void>();

  onSelectionChange(event: MatChipListboxChange): void {
    const selected = this.chips().find((chip) => chip.value === event.value);
    this.filterChange.emit(selected?.value ?? 'all');
  }
}
