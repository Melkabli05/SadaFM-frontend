import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { CountBadge } from '../../../shared/ui/count-badge/count-badge';
import { UserAvatar } from '../../../shared/ui/user-avatar/user-avatar';

@Component({
  selector: 'app-mobile-tabbar',
  host: {
    '[class.with-chats]': 'chatsAvailable()',
    '[class.navigation-tucked]': 'navigationTucked()',
  },
  imports: [
    RouterLink,
    RouterLinkActive,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    UserAvatar,
    CountBadge,
  ],
  templateUrl: './mobile-tabbar.html',
  styleUrl: './mobile-tabbar.scss',
})
export class MobileTabbar {
  readonly profileName = input('Jilali');
  readonly avatarUrl = input<string | null>(null);
  readonly navigationTucked = input(false);
  readonly inRoom = input(false);
  readonly showRoomAction = input(true);
  readonly startRoomOpening = input(false);
  readonly chatsBadgeCount = input(0);
  readonly chatsLabel = input('Chats');
  readonly unreadNotificationsCount = input(0);
  readonly chatsAvailable = input(false);

  readonly startRoom = output<void>();
}
