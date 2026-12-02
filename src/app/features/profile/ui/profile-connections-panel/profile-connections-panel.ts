import { NgTemplateOutlet } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { type ResourceStatus } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import type { UserSummaryResponse } from '../../../../core/auth/auth.models';
import type { ProfileConnectionList } from '../../models/profile.model';

@Component({
  selector: 'app-profile-connections-panel',
  imports: [NgTemplateOutlet, MatButtonModule, MatButtonToggleModule, MatIconModule],
  templateUrl: './profile-connections-panel.html',
  styleUrl: './profile-connections-panel.scss',
})
export class ProfileConnectionsPanel {
  readonly activeList = input<ProfileConnectionList | null>(null);
  readonly status = input<ResourceStatus>('idle');
  readonly accounts = input<readonly UserSummaryResponse[]>([]);
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly more = input(false);
  readonly unblockingIds = input<ReadonlySet<string>>(new Set());

  readonly listSelected = output<ProfileConnectionList>();
  readonly loadMore = output<ProfileConnectionList>();
  readonly retry = output<void>();
  readonly closed = output<void>();
  readonly unblock = output<string>();

  onSegmentChange(value: unknown): void {
    if (value === 'followers' || value === 'following' || value === 'blocks') {
      this.listSelected.emit(value);
    }
  }
}
