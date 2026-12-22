import { DOCUMENT } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatRippleModule } from '@angular/material/core';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink, RouterLinkActive } from '@angular/router';
import type { ColorScheme } from '../../../core/models/theme.model';
import type { AppView } from '../../models/layout.model';
import { CountBadge } from '../../../shared/ui/count-badge/count-badge';
import { AppButton } from '../../../shared/ui/app-button/app-button';
import { UserIdentity } from '../../../shared/ui/user-identity/user-identity';

@Component({
  selector: 'app-sidebar',
  imports: [
    RouterLink,
    RouterLinkActive,
    MatButtonModule,
    AppButton,
    MatCardModule,
    MatIconModule,
    MatListModule,
    MatRippleModule,
    MatTooltipModule,
    UserIdentity,
    CountBadge,
  ],
  host: {
    class: 'sidebar',
    '[class.sidebar-collapsed]': 'collapsed()',
    role: 'complementary',
  },
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.scss',
})
export class Sidebar {
  private readonly document = inject(DOCUMENT);

  /** Rail tooltips open toward the content: inline-end in both directions. */
  readonly tooltipPosition = computed<'left' | 'right'>(() =>
    this.document.documentElement.dir === 'rtl' ? 'left' : 'right',
  );

  readonly collapsed = input.required<boolean>();
  readonly chatsBadgeCount = input(0);
  readonly chatsLabel = input('Chats');
  readonly unreadNotificationsCount = input(0);
  readonly chatsAvailable = input(false);
  readonly profileName = input('Jilali');
  readonly avatarUrl = input<string | null>(null);
  readonly inRoom = input(false);
  readonly activeView = input<AppView>('rooms');
  readonly colorScheme = input<ColorScheme>('light');
  readonly notificationsOpen = input(false);

  readonly toggleCollapse = output<void>();
  readonly toggleNotifications = output<void>();
  readonly closeNotifications = output<void>();
  readonly startRoom = output<void>();
  readonly toggleTheme = output<void>();

  readonly toggleLabel = computed(() => (this.collapsed() ? 'Show sidebar' : 'Hide sidebar'));

  readonly themeIcon = computed(() => (this.colorScheme() === 'dark' ? 'light_mode' : 'dark_mode'));

  readonly themeLabel = computed(() =>
    this.colorScheme() === 'dark' ? 'Light mode' : 'Dark mode',
  );

  readonly avatarInitial = computed(() => {
    const trimmed = this.profileName().trim();
    return trimmed ? trimmed.charAt(0).toUpperCase() : 'J';
  });
}
