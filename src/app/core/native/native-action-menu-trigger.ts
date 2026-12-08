import {
  Directive,
  ElementRef,
  HostListener,
  inject,
  input,
  type OnInit,
  output,
} from '@angular/core';
import { MatMenuTrigger } from '@angular/material/menu';
import { NATIVE_ACTION_MENU_PRESENTER, type NativeActionMenuGroup } from './native-action-menu';

@Directive({
  selector: '[appNativeActionMenu]',
  standalone: true,
})
export class NativeActionMenuTrigger implements OnInit {
  readonly appNativeActionMenu = input.required<readonly NativeActionMenuGroup[]>();
  readonly nativeActionMenuLabel = input('More actions');
  readonly nativeActionMenuSelect = output<string>();

  private readonly presenter = inject(NATIVE_ACTION_MENU_PRESENTER, { optional: true });
  private readonly materialTrigger = inject(MatMenuTrigger, { optional: true });
  private readonly host = inject(ElementRef<HTMLElement>);

  ngOnInit(): void {
    this.disableMaterialMenu();
  }

  @HostListener('click', ['$event'])
  async open(event: MouseEvent): Promise<void> {
    if (!this.presenter) return;
    event.preventDefault();
    event.stopPropagation();

    const anchorEvent = new MouseEvent(event.type, {
      clientX: event.clientX,
      clientY: event.clientY,
    });
    Object.defineProperty(anchorEvent, 'target', { value: this.host.nativeElement });

    const id = await this.presenter.present({
      event: anchorEvent,
      label: this.nativeActionMenuLabel(),
      groups: this.appNativeActionMenu(),
    });
    if (id !== undefined) this.nativeActionMenuSelect.emit(id);
  }

  private disableMaterialMenu(): void {
    if (this.presenter && this.materialTrigger) this.materialTrigger.menu = null;
  }
}
