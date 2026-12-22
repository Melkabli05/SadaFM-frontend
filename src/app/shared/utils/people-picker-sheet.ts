import type { MatBottomSheetConfig } from '@angular/material/bottom-sheet';
import { keepSheetAboveKeyboard } from './keep-sheet-above-keyboard';

export const PEOPLE_PICKER_SHEET = {
  panelClass: 'sada-people-picker-sheet',
  autoFocus: 'dialog',
} as const satisfies MatBottomSheetConfig;

export function keepPeoplePickerAboveKeyboard(): void {
  keepSheetAboveKeyboard(PEOPLE_PICKER_SHEET.panelClass);
}
