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
    <button matIconButton type="button" [matMenuTriggerFor]="inviteMenu"
      [disabled]="state() === 'sending'"
      [attr.aria-label]="'Room invitation for ' + participantName()"
      [attr.aria-busy]="state() === 'sending'"
      [title]="state() === 'sent' ? 'Invite sent' : 'Invite to current room'">
      <mat-icon aria-hidden="true">{{ state() === 'sent' ? 'check' : state() === 'sending' ? 'hourglass_top' : 'person_add' }}</mat-icon>
    </button>
    <mat-menu #inviteMenu="matMenu">
      <button mat-menu-item type="button" [disabled]="state() === 'sent' || disabled()" (click)="invite()">
        <mat-icon aria-hidden="true">headphones</mat-icon>
        <span>{{ state() === 'sent' ? 'Invite sent' : state() === 'failed' ? 'Retry invitation' : 'Invite to my room' }}</span>
      </button>
      <button mat-menu-item type="button" disabled>
        <span dir="auto">{{ roomTitle() }}</span>
      </button>
    </mat-menu>
    <span class="sr-only" role="status" aria-atomic="true">{{ announcement() }}</span>
  `,
  styles: `:host { display: inline-flex; flex: none; }`,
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
