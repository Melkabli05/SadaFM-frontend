import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { UserAvatar } from '../../../../shared/ui/user-avatar/user-avatar';
import type { ToolbarPendingRequest } from '../../models/live-room.model';
import {
  canHostAcceptRaisedHand,
  canHostDeclineRaisedHand,
  hasPendingInvite,
} from '../../utils/stage-request.utils';

@Component({
  selector: 'app-room-hands-queue-menu',
  imports: [MatButtonModule, MatIconModule, MatMenuModule, MatTooltipModule, UserAvatar],
  styleUrl: './room-hands-queue-menu.scss',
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
    >
      <mat-icon>front_hand</mat-icon>
      @if (pendingRequests().length > 0) {
        <span class="header-badge-count" id="pendingReqBadge" aria-hidden="true">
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
          <div class="mod-menu-stage-full is-warning" role="status">
            <mat-icon aria-hidden="true">info</mat-icon>
            <span>Stage is full — move a speaker off stage first.</span>
          </div>
        }
        <div class="mod-req-list segmented-list" role="group" aria-label="Raised hands queue">
          @for (req of pendingRequests(); track req.id) {
            <div class="mod-req-row" role="presentation" [attr.data-request-id]="req.id">
              <button
                mat-menu-item
                type="button"
                class="mod-req-user"
                [attr.aria-label]="profileAriaLabel(req)"
                (click)="viewRequestProfile.emit(req.id)"
              >
                <span class="mod-req-profile">
                  <app-user-avatar
                    class="mod-req-avatar"
                    [avatarUrl]="req.avatarUrl"
                    [name]="req.name"
                    [fallbackText]="req.initial"
                    [chipClass]="req.chipClass"
                    aria-hidden="true"
                  />
                  <span class="mod-req-meta">
                    <span class="mod-req-name">
                      <bdi>{{ req.name }}</bdi>
                      @if (hasPendingInvite(req)) {
                        <span class="mod-req-invited-chip">Invite pending</span>
                      }
                    </span>
                    <span class="mod-req-sub">#{{ req.position }} in queue</span>
                  </span>
                </span>
              </button>
              <div class="mod-req-actions">
                <button
                  mat-menu-item
                  type="button"
                  class="mod-req-btn is-approve"
                  [disabled]="!canAcceptRequest(req)"
                  [matTooltip]="acceptTooltip(req)"
                  [attr.aria-label]="'Accept ' + req.name + ' onto stage'"
                  (click)="$event.stopPropagation(); approveRequest.emit(req.id)"
                >
                  <span class="mod-req-action-icon"><mat-icon>check</mat-icon></span>
                </button>
                <button
                  mat-menu-item
                  type="button"
                  class="mod-req-btn is-reject"
                  [disabled]="!canDeclineRequest(req)"
                  matTooltip="Decline hand"
                  [attr.aria-label]="declineAriaLabel(req)"
                  (click)="$event.stopPropagation(); dismissRequest.emit(req.id)"
                >
                  <span class="mod-req-action-icon"><mat-icon>close</mat-icon></span>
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
      return 'Stage is full — move a speaker off stage first';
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
}
