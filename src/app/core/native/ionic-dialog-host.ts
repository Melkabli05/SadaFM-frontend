import {
  AfterViewInit,
  Component,
  type Injector,
  Input,
  type Type,
  ViewContainerRef,
  viewChild,
} from '@angular/core';

@Component({
  selector: 'app-ionic-dialog-host',
  template: '<ng-container #content></ng-container>',
  styles:
    ':host { display: flex; flex-direction: column; min-height: 0; max-height: 100%; overflow: auto; }',
})
export class IonicDialogHost implements AfterViewInit {
  @Input({ required: true }) component!: Type<unknown>;
  @Input({ required: true }) injector!: Injector;
  readonly content = viewChild.required('content', { read: ViewContainerRef });
  @Input() onComponentCreated: ((component: unknown) => void) | null = null;

  ngAfterViewInit(): void {
    const ref = this.content().createComponent(this.component, { injector: this.injector });
    this.onComponentCreated?.(ref.instance);
  }
}
