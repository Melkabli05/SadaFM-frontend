import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, linkedSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { VoiceRoomApi } from '../../room/data-access/voice-room-api';

type InviteState = 'idle' | 'sending' | 'sent' | 'failed';

@Component({
  selector: 'app-chat-room-invite',
  imports: [MatButtonModule, MatIconModule, MatMenuModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button matButton="tonal" type="button" class="invite-trigger" [matMenuTriggerFor]="inviteMenu"
      [disabled]="state() === 'sending' || disabled()"
      [attr.aria-label]="inviteLabel() + ' for ' + participantName()"
      [attr.aria-busy]="state() === 'sending'"
      [title]="inviteLabel()">
      <span class="invite-label" [class.invite-label-wide]="state() === 'idle'" dir="auto">
        {{ inviteLabel() }}
      </span>
      @if (state() === 'idle') {
        <span class="invite-label-compact" aria-hidden="true">Invite</span>
      }
    </button>
    <mat-menu #inviteMenu="matMenu">
      <button mat-menu-item type="button" [disabled]="state() === 'sent' || disabled()" (click)="invite()">
        <mat-icon aria-hidden="true">headphones</mat-icon>
        <span class="invite-menu-label" dir="auto">{{ state() === 'failed' ? 'Try again' : inviteLabel() }}</span>
      </button>
    </mat-menu>
    <span class="sr-only" role="status" aria-atomic="true">{{ announcement() }}</span>
  `,
  styles: `
    :host { display: inline-flex; flex: none; }
    .invite-trigger { min-block-size: var(--touch-min); padding-inline: var(--sp-s); }
    .invite-label {
      display: block;
      max-inline-size: 8rem;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .invite-label-compact { display: none; }
    .invite-menu-label { overflow-wrap: anywhere; }
    @media (width < 400px) {
      .invite-label-wide { display: none; }
      .invite-label-compact {
        display: block;
        max-inline-size: 6rem;
        white-space: normal;
      }
    }
  `,
})
export class ChatRoomInvite {
  private readonly api = inject(VoiceRoomApi);
  private readonly destroyRef = inject(DestroyRef);
  readonly accountId = input.required<string>();
  readonly roomId = input.required<string>();
  readonly roomTitle = input.required<string>();
  readonly participantId = input.required<string>();
  readonly participantName = input.required<string>();
  readonly disabled = input(false);
  private readonly scope = computed(() => ({
    account: this.accountId(), room: this.roomId(), participant: this.participantId(),
  }));
  readonly state = linkedSignal({ source: this.scope, computation: (): InviteState => 'idle' });
  readonly inviteLabel = computed(() => {
    switch (this.state()) {
      case 'sending': return 'Inviting…';
      case 'sent': return 'Invite sent';
      case 'failed': return 'Retry invite';
      default: return this.roomTitle() ? 'Invite to ' + this.roomTitle() : 'Invite to room';
    }
  });
  readonly announcement = computed(() => {
    switch (this.state()) {
      case 'sending': return 'Sending room invitation.';
      case 'sent': return 'Room invitation sent.';
      case 'failed': return 'Could not send invitation. Open room invitation options to retry.';
      default: return '';
    }
  });

  invite(): void {
    const scope = this.scope();
    if (this.disabled() || !scope.room || !scope.account || !scope.participant ||
        scope.account === scope.participant || this.state() === 'sending' || this.state() === 'sent') return;
    this.state.set('sending');
    this.api.inviteToRoom(scope.room, scope.participant)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => { if (this.scope() === scope) this.state.set('sent'); },
        error: () => { if (this.scope() === scope) this.state.set('failed'); },
      });
  }
}
