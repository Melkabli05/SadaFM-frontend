import { InjectionToken, type Type } from '@angular/core';
import type { MatDialogConfig } from '@angular/material/dialog';
import type { AppDialogHandle, AppDialogRef } from '../services/app-dialog';

export interface NativeDialogPresenter {
  readonly openDialogs: readonly AppDialogHandle[];
  open<C, D, R>(component: Type<C>, config: MatDialogConfig<D>): AppDialogRef<C, R>;
  getDialogById(id: string): AppDialogHandle | undefined;
  closeTopmost(): boolean;
  closeDialogsOf(componentType: Type<unknown>): void;
  closeAll(): void;
}

export const NATIVE_DIALOG_PRESENTER = new InjectionToken<NativeDialogPresenter>(
  'NATIVE_DIALOG_PRESENTER',
);
