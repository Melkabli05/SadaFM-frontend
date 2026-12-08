import { inject, Service, type Type } from '@angular/core';
import {
  MAT_DIALOG_DEFAULT_OPTIONS,
  MatDialog,
  type MatDialogConfig,
  type MatDialogRef,
} from '@angular/material/dialog';
import { Observable } from 'rxjs';
import { NATIVE_DIALOG_PRESENTER } from '../native/native-dialog-presenter';

export interface AppDialogRef<C, R> {
  readonly id: string;
  readonly componentInstance: C | null;
  afterClosed(): Observable<R | undefined>;
  close(result?: R): void;
}

export interface AppDialogHandle {
  readonly id: string;
  readonly componentInstance: unknown;
  close(): void;
}

class MaterialAppDialogRef<C, R> implements AppDialogRef<C, R> {
  constructor(private readonly ref: MatDialogRef<C, R>) {}

  get id(): string {
    return this.ref.id;
  }

  get componentInstance(): C | null {
    return this.ref.componentInstance;
  }

  afterClosed(): Observable<R | undefined> {
    return this.ref.afterClosed();
  }

  close(result?: R): void {
    this.ref.close(result);
  }
}

@Service()
export class AppDialogService {
  private readonly material = inject(MatDialog, { optional: true });
  private readonly native = inject(NATIVE_DIALOG_PRESENTER, { optional: true });
  private readonly defaults = inject(MAT_DIALOG_DEFAULT_OPTIONS, { optional: true });

  open<C, D = unknown, R = unknown>(
    component: Type<C>,
    config: MatDialogConfig<D> = {},
  ): AppDialogRef<C, R> {
    if (this.native) return this.native.open<C, D, R>(component, this.withDefaults(config));
    if (this.material) {
      return new MaterialAppDialogRef(this.material.open<C, D, R>(component, config));
    }
    throw new Error('No dialog presenter is available.');
  }

  get openDialogs(): readonly AppDialogHandle[] {
    if (this.native) return this.native.openDialogs;
    return (this.material?.openDialogs ?? []).map((ref) => ({
      id: ref.id,
      componentInstance: ref.componentInstance,
      close: () => ref.close(),
    }));
  }

  getDialogById(id: string): AppDialogHandle | undefined {
    if (this.native) return this.native.getDialogById(id);
    const ref = this.material?.getDialogById(id);
    return ref
      ? { id: ref.id, componentInstance: ref.componentInstance, close: () => ref.close() }
      : undefined;
  }

  hasOpenDialog(id: string): boolean {
    return this.getDialogById(id) !== undefined;
  }

  closeTopmost(): boolean {
    if (this.native) return this.native.closeTopmost();
    const ref = this.material?.openDialogs.at(-1);
    if (!ref) return false;
    ref.close();
    return true;
  }

  closeDialogsOf(componentType: Type<unknown>): void {
    if (this.native) {
      this.native.closeDialogsOf(componentType);
      return;
    }
    for (const ref of this.material?.openDialogs ?? []) {
      if (ref.componentInstance instanceof componentType) ref.close();
    }
  }

  closeAll(): void {
    if (this.native) this.native.closeAll();
    else this.material?.closeAll();
  }

  private withDefaults<D>(config: MatDialogConfig<D>): MatDialogConfig<D> {
    return { ...this.defaults, ...config };
  }
}
