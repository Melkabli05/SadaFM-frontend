import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy, Component, DestroyRef, TemplateRef, computed, effect, inject,
  input, linkedSignal, output, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule, type MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { VoiceRoomApi } from '../../room/data-access/voice-room-api';

type InviteState = 'idle' | 'sending' | 'sent' | 'failed' | 'unknown' | 'unavailable';
interface InviteScope {
  account: string;
  room: string;
  participant: string;
  conversation: string | null;
  persistent: boolean;
}

@Component({
  selector: 'app-chat-room-invite',
  imports: [MatButtonModule, MatIconModule, MatDialogModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button matButton="tonal" type="button" class="invite-trigger"
      [disabled]="disabled()"
      [attr.aria-label]="inviteLabel() + ' for ' + participantName()"
      [attr.aria-busy]="state() === 'sending'"
      aria-haspopup="dialog"
      [title]="inviteLabel()"
      (click)="openPreview()">
      <mat-icon aria-hidden="true">{{ inviteIcon() }}</mat-icon>
      <span class="invite-label" dir="auto">{{ inviteLabel() }}</span>
      <span class="invite-label-compact" aria-hidden="true">{{ compactLabel() }}</span>
    </button>
    <span class="sr-only" role="status" aria-atomic="true">{{ announcement() }}</span>

    <ng-template #preview>
      <h2 mat-dialog-title>Invite to room</h2>
      <mat-dialog-content>
        <div class="room-preview">
          <span class="room-icon"><mat-icon aria-hidden="true">headphones</mat-icon></span>
          <div class="room-copy">
            <strong dir="auto">{{ roomTitle() || 'Live room' }}</strong>
            @if (roomLanguage()) {
              <span dir="auto">{{ roomLanguage() }}</span>
            }
          </div>
        </div>
        @if (persistent()) {
          <p>Send <bdi>{{ participantName() }}</bdi> a room invitation in this chat.</p>
        } @else {
          <p>Request an alert inviting <bdi>{{ participantName() }}</bdi> to this room.</p>
        }
        @switch (state()) {
          @case ('sent') {
            <p class="invite-success" role="status">{{ persistent() ? 'Invitation sent.' : 'Invitation request accepted.' }}</p>
          }
          @case ('sending') {
            <p role="status">Requesting invitation…</p>
          }
          @case ('unknown') {
            <p class="invite-error" role="alert">{{ persistent()
              ? 'Couldn’t confirm the invitation. Retry uses the same invitation ID.'
              : 'Couldn’t confirm the request. Sending again may create another alert.' }}</p>
          }
          @case ('unavailable') {
            <p class="invite-error" role="alert">Can’t invite this person.</p>
          }
          @case ('failed') {
            <p class="invite-error" role="alert">Couldn’t request the invitation. Try again.</p>
          }
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close>{{ state() === 'sending' || state() === 'sent' ? 'Close' : 'Cancel' }}</button>
        @if (state() !== 'sent' && state() !== 'unavailable') {
          <button matButton="filled" type="button"
            [disabled]="state() === 'sending' || disabled()"
            [attr.aria-busy]="state() === 'sending'"
            (click)="invite()">
            {{ state() === 'unknown' ? (persistent() ? 'Retry' : 'Send again') : state() === 'failed' ? 'Try again' : 'Send invitation' }}
          </button>
        }
      </mat-dialog-actions>
    </ng-template>
  `,
  styles: `
    :host { display: inline-flex; flex: none; }
    .invite-trigger { min-block-size: var(--touch-min); padding-inline: var(--sp-s); }
    .invite-label { display: block; max-inline-size: 7rem; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    .invite-label-compact { display: none; }
    .room-preview {
      display: flex; align-items: center; gap: var(--sp-s); padding: var(--sp-m);
      border-radius: var(--shape-l); background: var(--mat-sys-surface-container);
    }
    .room-icon {
      flex: none; display: grid; place-items: center; inline-size: var(--touch-min);
      block-size: var(--touch-min); border-radius: var(--shape-m);
      color: var(--mat-sys-on-primary-container); background: var(--mat-sys-primary-container);
    }
    .room-copy { display: grid; gap: var(--sp-xxs); min-inline-size: 0; overflow-wrap: anywhere; }
    .room-copy > span { color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
    .room-copy > strong { font-weight: 500; }
    p { margin-block: var(--sp-m) 0; overflow-wrap: anywhere; }
    .invite-error { color: var(--mat-sys-error); }
    .invite-success { color: var(--positive-ink); }
    mat-dialog-actions button { min-block-size: var(--touch-min); }
    @media (width < 480px) {
      .invite-label { display: none; }
      .invite-label-compact { display: block; }
    }
    @media (width < 360px) {
      .invite-label-compact { display: none; }
      .invite-trigger { min-inline-size: var(--touch-min); padding-inline: var(--sp-xs); }
      .invite-trigger mat-icon { margin: 0; }
    }
  `,
})
export class ChatRoomInvite {
  private readonly api = inject(VoiceRoomApi);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly preview = viewChild.required<TemplateRef<unknown>>('preview');
  private previewRef?: MatDialogRef<unknown>;
  private previewScope?: InviteScope;
  readonly accountId = input.required<string>();
  readonly roomId = input.required<string>();
  readonly roomTitle = input.required<string>();
  readonly roomLanguage = input<string | null>(null);
  readonly participantId = input.required<string>();
  readonly participantName = input.required<string>();
  readonly disabled = input(false);
  readonly conversationId = input<string | null>(null);
  readonly persistent = input(false);
  readonly confirmedClientIds = input<ReadonlySet<string>>(new Set());
  readonly reconcile = output<string>();
  private readonly scope = computed<InviteScope>(() => ({
    account: this.accountId(), room: this.roomId(), participant: this.participantId(),
    conversation: this.conversationId(), persistent: this.persistent(),
  }));
  private readonly clientMessageId = linkedSignal({ source: this.scope, computation: (): string | null => null });
  readonly state = linkedSignal({ source: this.scope, computation: (): InviteState => 'idle' });
  readonly inviteLabel = computed(() => {
    switch (this.state()) {
      case 'sending': return 'Inviting…';
      case 'sent': return this.persistent() ? 'Invitation sent' : 'Invite requested';
      case 'unavailable': return 'Invite unavailable';
      case 'failed': return 'Retry invite';
      case 'unknown': return 'Invite unconfirmed';
      default: return this.roomTitle() ? 'Invite to ' + this.roomTitle() : 'Invite to room';
    }
  });
  readonly inviteIcon = computed(() => {
    switch (this.state()) {
      case 'sent': return 'check';
      case 'sending': return 'schedule';
      case 'unavailable':
      case 'failed': return 'error_outline';
      case 'unknown': return 'help_outline';
      default: return 'person_add';
    }
  });
  readonly compactLabel = computed(() => {
    switch (this.state()) {
      case 'sent': return this.persistent() ? 'Sent' : 'Requested';
      case 'sending': return 'Inviting…';
      case 'unavailable': return 'Unavailable';
      case 'failed': return 'Retry';
      case 'unknown': return 'Check';
      default: return 'Invite';
    }
  });
  readonly announcement = computed(() => {
    switch (this.state()) {
      case 'sending': return 'Requesting room invitation.';
      case 'sent': return this.persistent() ? 'Room invitation sent in this chat.' : 'Room invitation request accepted.';
      case 'unavailable': return 'Can’t invite this person.';
      case 'failed': return 'Couldn’t request the invitation.';
      case 'unknown': return 'Couldn’t confirm the invitation request.';
      default: return '';
    }
  });

  constructor() {
    effect(() => {
      const scope = this.scope();
      if (this.previewScope && this.previewScope !== scope) this.previewRef?.close();
    });
    effect(() => {
      const id = this.clientMessageId();
      if (!id || !this.confirmedClientIds().has(id) || this.state() === 'sent') return;
      this.state.set('sent');
      this.previewRef?.close();
    });
    this.destroyRef.onDestroy(() => this.previewRef?.close());
  }

  openPreview(): void {
    if (this.previewRef || this.disabled()) return;
    this.previewScope = this.scope();
    const ref = this.dialog.open(this.preview(), { autoFocus: 'first-heading', width: 'min(400px, calc(100vw - 32px))' });
    this.previewRef = ref;
    ref.afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.previewRef === ref) {
        this.previewRef = undefined;
        this.previewScope = undefined;
      }
    });
  }

  invite(): void {
    const scope = this.scope();
    if ((this.previewScope && this.previewScope !== scope) || this.disabled() || !scope.room || !scope.account || !scope.participant ||
        scope.account === scope.participant || this.state() === 'sending' || this.state() === 'sent' || this.state() === 'unavailable') return;
    if (scope.persistent && !scope.conversation) return;
    const previouslyUnconfirmed = this.state() === 'unknown';
    this.state.set('sending');
    const request = scope.persistent && scope.conversation
      ? this.api.inviteToChat(scope.room, scope.participant, scope.conversation, this.invitationKey())
      : this.api.inviteToRoom(scope.room, scope.participant);
    request
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (this.scope() !== scope || this.state() === 'sent') return;
          this.state.set('sent');
          this.previewRef?.close();
          if (scope.persistent && scope.conversation) this.reconcile.emit(scope.conversation);
        },
        error: (error: unknown) => {
          if (this.scope() !== scope || this.state() === 'sent') return;
          if (error instanceof HttpErrorResponse && error.status === 403) {
            this.state.set('unavailable');
            return;
          }
          const refused = error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500 && error.status !== 408;
          this.state.set(refused && !(scope.persistent && previouslyUnconfirmed) ? 'failed' : 'unknown');
          if (scope.persistent && scope.conversation && this.state() === 'unknown') {
            this.reconcile.emit(scope.conversation);
          }
        },
      });
  }

  private invitationKey(): string {
    const id = this.clientMessageId() ?? globalThis.crypto.randomUUID();
    this.clientMessageId.set(id);
    return id;
  }
}
