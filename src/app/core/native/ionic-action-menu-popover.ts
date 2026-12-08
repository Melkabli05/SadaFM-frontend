import { Component, inject, Input } from '@angular/core';
import {
  IonContent,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  PopoverController,
} from '@ionic/angular';
import { MatIconModule } from '@angular/material/icon';
import type { NativeActionMenuGroup } from './native-action-menu';

@Component({
  selector: 'app-ionic-action-menu-popover',
  imports: [IonContent, IonItem, IonLabel, IonList, IonListHeader, MatIconModule],
  template: `
    <ion-content>
      <ion-list lines="none">
        @if (heading) {
          <ion-list-header>{{ heading }}</ion-list-header>
        }
        @for (group of groups; track $index) {
          @if (group.label) {
            <ion-list-header>{{ group.label }}</ion-list-header>
          }
          @if (group.message) {
            <ion-item lines="none" class="action-menu-hint">
              <ion-label class="ion-text-wrap">{{ group.message }}</ion-label>
            </ion-item>
          }
          @for (item of group.items; track item.id) {
            <ion-item
              button
              detail="false"
              [disabled]="item.disabled ?? false"
              [class.action-menu-danger]="item.destructive ?? false"
              (click)="select(item.id)"
            >
              @if (item.icon) {
                <mat-icon slot="start" aria-hidden="true">{{ item.icon }}</mat-icon>
              }
              <ion-label>{{ item.label }}</ion-label>
              @if (item.checked) {
                <mat-icon slot="end" aria-hidden="true">check</mat-icon>
              }
            </ion-item>
          }
        }
      </ion-list>
    </ion-content>
  `,
})
export class IonicActionMenuPopover {
  private readonly popovers = inject(PopoverController);

  @Input({ required: true }) groups: readonly NativeActionMenuGroup[] = [];
  @Input() heading: string | null = null;

  select(id: string): void {
    void this.popovers.dismiss(id, 'select');
  }
}
