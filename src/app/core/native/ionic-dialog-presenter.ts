import { Injector, inject, Service, type Type } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef, type MatDialogConfig } from '@angular/material/dialog';
import { ModalController, type ModalOptions } from '@ionic/angular';
import { ReplaySubject } from 'rxjs';
import type { AppDialogHandle, AppDialogRef } from '../services/app-dialog';
import type { NativeDialogPresenter } from './native-dialog-presenter';
import { IonicDialogHost } from './ionic-dialog-host';

interface DialogCloseBridge<R> {
  close(result?: R): void;
}

class IonicAppDialogRef<C, R> implements AppDialogRef<C, R> {
  private readonly closed = new ReplaySubject<R | undefined>(1);
  private modal: HTMLIonModalElement | null = null;
  private instance: C | null = null;
  private closedBeforeAttach = false;
  private closeResult: R | undefined;

  constructor(
    readonly id: string,
    readonly componentType: Type<C>,
    private readonly remove: () => void,
  ) {}

  get componentInstance(): C | null {
    return this.instance;
  }

  attach(modal: HTMLIonModalElement): void {
    if (this.closedBeforeAttach) {
      modal.remove();
      this.finish(this.closeResult);
      return;
    }
    this.modal = modal;
    void modal.onDidDismiss<R>().then(({ data }) => {
      this.finish(data);
    });
  }

  setComponentInstance(component: unknown): void {
    if (component instanceof this.componentType) this.instance = component;
  }

  afterClosed(): ReplaySubject<R | undefined> {
    return this.closed;
  }

  close(result?: R): void {
    if (!this.modal) {
      this.closedBeforeAttach = true;
      this.closeResult = result;
      return;
    }
    void this.modal.dismiss(result, 'native-dialog-close');
  }

  get isClosedBeforeAttach(): boolean {
    return this.closedBeforeAttach;
  }

  fail(): void {
    this.finish(undefined);
  }

  private finish(result: R | undefined): void {
    this.closed.next(result);
    this.closed.complete();
    this.remove();
  }
}

interface DialogRecord extends AppDialogHandle {
  readonly componentType: Type<unknown>;
  readonly disableClose: boolean;
  setComponentInstance(instance: unknown): void;
}

@Service()
export class IonicDialogPresenter implements NativeDialogPresenter {
  private readonly controller = inject(ModalController);
  private readonly injector = inject(Injector);
  private readonly refs: DialogRecord[] = [];
  private nextId = 0;

  get openDialogs(): readonly AppDialogHandle[] {
    return this.refs;
  }

  open<C, D, R>(component: Type<C>, config: MatDialogConfig<D>): AppDialogRef<C, R> {
    const id = config.id ?? `sadafm-dialog-${++this.nextId}`;
    const ref = new IonicAppDialogRef<C, R>(id, component, () => this.removeById(id));
    let instance: unknown = null;
    const record: DialogRecord = {
      id,
      componentType: component,
      disableClose: config.disableClose ?? false,
      get componentInstance() {
        return instance;
      },
      setComponentInstance(value) {
        instance = value;
      },
      close: () => ref.close(),
    };
    this.refs.push(record);

    const closeBridge: DialogCloseBridge<R> = { close: (result) => ref.close(result) };
    const childInjector = Injector.create({
      parent: this.injector,
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: config.data },
        { provide: MatDialogRef, useValue: closeBridge },
      ],
    });
    const accessibleLabel =
      config.ariaLabel ??
      component.name
        .replace(/Dialog$/, '')
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .trim() + ' dialog';
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const options: ModalOptions = {
      id,
      component: IonicDialogHost,
      componentProps: {
        component,
        injector: childInjector,
        onComponentCreated: (instance: unknown) => {
          ref.setComponentInstance(instance);
          record.setComponentInstance(ref.componentInstance);
        },
      },
      cssClass: ['sadafm-native-dialog', ...this.classNames(config.panelClass)],
      animated:
        !prefersReducedMotion &&
        config.enterAnimationDuration !== '0ms' &&
        config.exitAnimationDuration !== '0ms',
      backdropDismiss: !config.disableClose,
      canDismiss: async (_data, role) => !config.disableClose || role === 'native-dialog-close',
      htmlAttributes: {
        ...(config.ariaLabelledBy ? { 'aria-labelledby': config.ariaLabelledBy } : {}),
        ...(!config.ariaLabelledBy ? { 'aria-label': accessibleLabel } : {}),
        ...(config.ariaDescribedBy ? { 'aria-describedby': config.ariaDescribedBy } : {}),
        ...(config.role ? { role: config.role } : {}),
      },
    };
    void this.controller
      .create(options)
      .then(async (modal) => {
        ref.attach(modal);
        if (ref.isClosedBeforeAttach) return;
        this.applySize(modal, config);
        await modal.present();
      })
      .catch(() => ref.fail());
    return ref;
  }

  getDialogById(id: string): AppDialogHandle | undefined {
    return this.refs.find((ref) => ref.id === id);
  }

  closeTopmost(): boolean {
    const ref = this.refs.at(-1);
    if (!ref || ref.disableClose) return false;
    ref.close();
    return true;
  }

  closeDialogsOf(componentType: Type<unknown>): void {
    for (const ref of this.refs) {
      if (ref.componentType === componentType) ref.close();
    }
  }

  closeAll(): void {
    for (const ref of [...this.refs]) ref.close();
  }

  private classNames(value: string | string[] | undefined): string[] {
    if (!value) return [];
    return Array.isArray(value) ? value : value.split(/\s+/).filter(Boolean);
  }

  private applySize<D>(modal: HTMLIonModalElement, config: MatDialogConfig<D>): void {
    if (config.width) modal.style.setProperty('--width', this.cssLength(config.width));
    if (config.height) modal.style.setProperty('--height', this.cssLength(config.height));
    if (config.maxWidth) modal.style.setProperty('--max-width', this.cssLength(config.maxWidth));
    if (config.maxHeight) modal.style.setProperty('--max-height', this.cssLength(config.maxHeight));
    if (this.classNames(config.panelClass).includes('spd-sheet-panel')) {
      modal.breakpoints = [0, 1];
      modal.initialBreakpoint = 1;
      modal.handle = true;
    }
  }

  private removeById(id: string): void {
    const index = this.refs.findIndex((ref) => ref.id === id);
    if (index >= 0) this.refs.splice(index, 1);
  }

  private cssLength(value: string | number): string {
    return typeof value === 'number' ? `${value}px` : value;
  }
}
