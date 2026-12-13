import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { FilterChipRow } from '../../../../shared/ui/filter-chip-row/filter-chip-row';
import { LanguageFilterChip, RoomLangFilter } from '../../constants/rooms.constants';

@Component({
  selector: 'app-language-chips',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, FilterChipRow],
  templateUrl: './language-chips.html',
  styleUrl: './language-chips.scss',
})
export class LanguageChips {
  readonly chips = input.required<readonly LanguageFilterChip[]>();
  readonly selected = input.required<RoomLangFilter>();
  readonly filterChange = output<RoomLangFilter>();
  readonly browseLanguages = output<void>();

  onSelectionChange(value: RoomLangFilter): void {
    const selected = this.chips().find((chip) => chip.value === value);
    this.filterChange.emit(selected?.value ?? 'all');
  }
}
