import { InjectionToken } from '@angular/core';

export interface NativeActionMenuItem {
  readonly id: string;
  readonly label: string;
  readonly icon?: string;
  readonly disabled?: boolean;
  readonly destructive?: boolean;
  readonly checked?: boolean;
}

export interface NativeActionMenuGroup {
  readonly label?: string;
  readonly message?: string;
  readonly items: readonly NativeActionMenuItem[];
}

export interface NativeActionMenuRequest {
  readonly event: Event;
  readonly label: string;
  readonly groups: readonly NativeActionMenuGroup[];
}

export interface NativeActionMenuPresenter {
  present(request: NativeActionMenuRequest): Promise<string | undefined>;
}

export const NATIVE_ACTION_MENU_PRESENTER = new InjectionToken<NativeActionMenuPresenter>(
  'NATIVE_ACTION_MENU_PRESENTER',
);
