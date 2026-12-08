import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID, Service } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { environment } from '../../../environments/environment';
import { NATIVE_TOAST_PRESENTER } from './native-toast-presenter';

@Service()
export class ToastNotifier {
  private readonly snackBar = inject(MatSnackBar);
  private readonly nativeToast = inject(NATIVE_TOAST_PRESENTER, { optional: true });
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  show(msg: string, durationMs = 2400): void {
    if (!this.isBrowser) return;
    if (environment.nativeShell && this.nativeToast) {
      void this.nativeToast.show(msg, durationMs);
      return;
    }
    this.showBrowser(msg, durationMs);
  }

  private showBrowser(msg: string, durationMs: number): void {
    this.snackBar.open(msg, undefined, {
      duration: durationMs,
      horizontalPosition: 'center',
      verticalPosition: 'bottom',
      panelClass: ['SadaFM-snackbar'],
    });
  }

  showAction(msg: string, actionLabel: string, onAction: () => void, durationMs = 4500): void {
    if (!this.isBrowser) return;
    if (environment.nativeShell && this.nativeToast) {
      void this.nativeToast.show(msg, durationMs, actionLabel, onAction);
      return;
    }
    const ref = this.snackBar.open(msg, actionLabel, {
      duration: durationMs,
      horizontalPosition: 'center',
      verticalPosition: 'bottom',
      panelClass: ['SadaFM-snackbar'],
    });
    const sub = ref.onAction().subscribe(() => {
      sub.unsubscribe();
      onAction();
    });
  }
}
