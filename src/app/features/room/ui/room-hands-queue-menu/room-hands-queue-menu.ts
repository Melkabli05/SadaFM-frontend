import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NativeActionMenuTrigger } from '../../../../core/native/native-action-menu-trigger';
import type { NativeActionMenuGroup } from '../../../../core/native/native-action-menu';
import type { ToolbarPendingRequest } from '../../models/live-room.model';
import {
  canHostAcceptRaisedHand,
  canHostDeclineRaisedHand,
  hasPendingInvite,
} from '../../utils/stage-request.utils';

@Component({
  selector: 'app-room-hands-queue-menu',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    NativeActionMenuTrigger,
  ],
  styles: ':host { display: contents; }',
  template: `
    <button
      matIconButton
      class="room-header-icon-btn room-header-queue-btn"
      [class.is-has-requests]="pendingRequests().length > 0"
      id="modQueueBtn"
      type="button"
      [attr.aria-label]="
        pendingRequests().length > 0
          ? 'Raised hands queue, ' + pendingRequests().length + ' waiting'
          : 'Raised hands queue'
      "
      [matTooltip]="
        pendingRequests().length > 0
          ? pendingRequests().length +
            ' raised ' +
            (pendingRequests().length === 1 ? 'hand' : 'hands')
          : 'Raised hands'
      "
      [matMenuTriggerFor]="modQueueMenu"
      [appNativeActionMenu]="nativeMenuGroups()"
      nativeActionMenuLabel="Raised hands queue"
      (nativeActionMenuSelect)="onNativeMenuSelect($event)"
    >
      <mat-icon>front_hand</mat-icon>
      @if (pendingRequests().length > 0) {
        <span class="header-badge-count" id="pendingReqBadge">
          {{ pendingRequests().length }}
        </span>
      }
    </button>
    <mat-menu #modQueueMenu="matMenu" class="SadaFM-menu mod-queue-menu" xPosition="before">
      <div class="mod-menu-header">
        <span class="mod-menu-section-label">Raised hands</span>
        <span class="mod-menu-count">{{ pendingRequests().length }}</span>
      </div>
      @if (pendingRequests().length === 0) {
        <div class="mod-menu-empty">
          <mat-icon aria-hidden="true">front_hand</mat-icon>
          <span>No hands raised yet.</span>
        </div>
      } @else {
        @if (isStageFull()) {
          <div class="mod-menu-stage-full" role="status">
            <mat-icon aria-hidden="true">info</mat-icon>
            <span>Stage is full — move someone down first.</span>
          </div>
        }
        <div class="mod-req-list" role="list" aria-label="Raised hands queue">
          @for (req of pendingRequests(); track req.id) {
            <div class="mod-req-row" role="listitem" [attr.data-request-id]="req.id">
              <button
                type="button"
                class="mod-req-user"
                [attr.aria-label]="profileAriaLabel(req)"
                (click)="viewRequestProfile.emit(req.id)"
              >
                <span class="mod-req-avatar" [class]="req.chipClass" aria-hidden="true">
                  @if (req.avatarUrl; as url) {
                    <img [src]="url" alt="" referrerpolicy="no-referrer" width="36" height="36" />
                  } @else {
                    {{ req.initial }}
                  }
                </span>
                <span class="mod-req-meta">
                  <span class="mod-req-name">
                    {{ req.name }}
                    @if (hasPendingInvite(req)) {
                      <span class="mod-req-invited-chip">Invite pending</span>
                    }
                  </span>
                  <span class="mod-req-sub">#{{ req.position }} in queue</span>
                </span>
              </button>
              <div class="mod-req-actions">
                <button
                  matIconButton
                  type="button"
                  class="mod-req-btn is-approve"
                  [disabled]="!canAcceptRequest(req)"
                  [matTooltip]="acceptTooltip(req)"
                  [attr.aria-label]="'Accept ' + req.name + ' onto stage'"
                  (click)="$event.stopPropagation(); approveRequest.emit(req.id)"
                >
                  <mat-icon>check</mat-icon>
                </button>
                <button
                  matIconButton
                  type="button"
                  class="mod-req-btn is-reject"
                  [disabled]="!canDeclineRequest(req)"
                  matTooltip="Decline hand"
                  [attr.aria-label]="declineAriaLabel(req)"
                  (click)="$event.stopPropagation(); dismissRequest.emit(req.id)"
                >
                  <mat-icon>close</mat-icon>
                </button>
              </div>
            </div>
          }
        </div>
      }
    </mat-menu>
  `,
})
export class RoomHandsQueueMenu {
  readonly pendingRequests = input<readonly ToolbarPendingRequest[]>([]);
  readonly isStageFull = input(false);

  readonly approveRequest = output<string>();
  readonly dismissRequest = output<string>();
  readonly viewRequestProfile = output<string>();

  readonly nativeMenuGroups = computed<readonly NativeActionMenuGroup[]>(() => {
    const requests = this.pendingRequests();
    if (requests.length === 0) {
      return [{ label: 'Raised hands', message: 'No hands raised yet.', items: [] }];
    }

    return [
      {
        label: `Raised hands · ${requests.length}`,
        ...(this.isStageFull() ? { message: 'Stage is full — move someone down first.' } : {}),
        items: [],
      },
      ...requests.map((request) => ({
        label: `${request.position}. ${request.name}${this.hasPendingInvite(request) ? ' · Invite pending' : ''}`,
        items: [
          { id: `profile:${request.id}`, label: 'View profile', icon: 'person' },
          {
            id: `approve:${request.id}`,
            label: 'Accept onto stage',
            icon: 'check',
            disabled: !this.canAcceptRequest(request),
          },
          {
            id: `decline:${request.id}`,
            label: 'Decline hand',
            icon: 'close',
            disabled: !this.canDeclineRequest(request),
          },
        ],
      })),
    ];
  });

  hasPendingInvite(req: ToolbarPendingRequest): boolean {
    return hasPendingInvite(req.stageRequest);
  }

  canAcceptRequest(req: ToolbarPendingRequest): boolean {
    return canHostAcceptRaisedHand(req.stageRequest, this.isStageFull());
  }

  canDeclineRequest(req: ToolbarPendingRequest): boolean {
    return canHostDeclineRaisedHand(req.stageRequest);
  }

  acceptTooltip(req: ToolbarPendingRequest): string {
    if (this.isStageFull()) {
      return 'Stage is full — move someone down first';
    }
    return this.hasPendingInvite(req)
      ? 'Accept onto stage (clears pending invite)'
      : 'Accept onto stage';
  }

  profileAriaLabel(req: ToolbarPendingRequest): string {
    return `View ${req.name}'s profile`;
  }

  declineAriaLabel(req: ToolbarPendingRequest): string {
    return `Decline ${req.name}'s raised hand`;
  }

  onNativeMenuSelect(id: string): void {
    const separator = id.indexOf(':');
    if (separator < 0) return;
    const action = id.slice(0, separator);
    const requestId = id.slice(separator + 1);
    if (!requestId) return;

    if (action === 'profile') this.viewRequestProfile.emit(requestId);
    if (action === 'approve') this.approveRequest.emit(requestId);
    if (action === 'decline') this.dismissRequest.emit(requestId);
  }
}
