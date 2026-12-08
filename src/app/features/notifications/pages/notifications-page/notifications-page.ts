import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { NotificationInbox } from '../../ui/notification-inbox/notification-inbox';

@Component({
  selector: 'app-notifications-page',
  imports: [NotificationInbox],
  templateUrl: './notifications-page.html',
  styleUrl: './notifications-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationsPage {
  readonly active = signal(true);

  ionViewWillEnter(): void {
    this.active.set(true);
  }

  ionViewWillLeave(): void {
    this.active.set(false);
  }
}
