import { ChangeDetectionStrategy, Component, inject, type Signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_SNACK_BAR_DATA, MatSnackBarModule, MatSnackBarRef } from '@angular/material/snack-bar';

export interface NotificationToastData {
  readonly title: string;
  readonly label: Signal<string>;
  readonly activate: () => void;
}

@Component({
  imports: [MatButtonModule, MatSnackBarModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span matSnackBarLabel>{{ data.title }}</span>
    <span matSnackBarActions>
      <button matButton matSnackBarAction (click)="activate()">{{ data.label() }}</button>
    </span>
  `,
})
export class NotificationToast {
  protected readonly data = inject<NotificationToastData>(MAT_SNACK_BAR_DATA);
  private readonly ref = inject(MatSnackBarRef<NotificationToast>);

  activate(): void {
    this.ref.dismissWithAction();
    this.data.activate();
  }
}
