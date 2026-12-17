import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  computed,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule, type MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';

export type ChatRoomInviteState =
  'idle' | 'sending' | 'sent' | 'failed' | 'unknown' | 'unavailable';

@Component({
  selector: 'app-chat-room-invite',
  imports: [MatButtonModule, MatIconModule, MatDialogModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      matButton="tonal"
      type="button"
      class="invite-trigger"
      [disabled]="disabled()"
      [attr.aria-label]="inviteLabel() + ' for ' + participantName()"
      [attr.aria-busy]="state() === 'sending'"
      aria-haspopup="dialog"
      [title]="inviteLabel()"
      (click)="openPreview()"
    >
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
          <p>
            Send <bdi>{{ participantName() }}</bdi> a room invitation in this chat.
          </p>
        } @else {
          <p>
            Request an alert inviting <bdi>{{ participantName() }}</bdi> to this room.
          </p>
        }
        @switch (state()) {
          @case ('sent') {
            <p class="invite-success" role="status">
              {{ persistent() ? 'Invitation sent.' : 'Invitation request accepted.' }}
            </p>
          }
          @case ('sending') {
            <p role="status">Requesting invitation…</p>
          }
          @case ('unknown') {
            <p class="invite-error" role="alert">
              {{
                persistent()
                  ? 'Couldn’t confirm the invitation. Retry uses the same invitation ID.'
                  : 'Couldn’t confirm the request. Sending again may create another alert.'
              }}
            </p>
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
        <button matButton type="button" mat-dialog-close>
          {{ state() === 'sending' || state() === 'sent' ? 'Close' : 'Cancel' }}
        </button>
        @if (state() !== 'sent' && state() !== 'unavailable') {
          <button
            matButton="filled"
            type="button"
            [disabled]="state() === 'sending' || disabled()"
            [attr.aria-busy]="state() === 'sending'"
            (click)="requestSend()"
          >
            {{
              state() === 'unknown'
                ? persistent()
                  ? 'Retry'
                  : 'Send again'
                : state() === 'failed'
                  ? 'Try again'
                  : 'Send invitation'
            }}
          </button>
        }
      </mat-dialog-actions>
    </ng-template>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }
    .invite-trigger {
      min-block-size: var(--touch-min);
      padding-inline: var(--sp-s);
    }
    .invite-label {
      display: block;
      max-inline-size: 7rem;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .invite-label-compact {
      display: none;
    }
    .room-preview {
      display: flex;
      align-items: center;
      gap: var(--sp-s);
      padding: var(--sp-m);
      border-radius: var(--shape-l);
      background: var(--mat-sys-surface-container);
    }
    .room-icon {
      flex: none;
      display: grid;
      place-items: center;
      inline-size: var(--touch-min);
      block-size: var(--touch-min);
      border-radius: var(--shape-m);
      color: var(--mat-sys-on-primary-container);
      background: var(--mat-sys-primary-container);
    }
    .room-copy {
      display: grid;
      gap: var(--sp-xxs);
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .room-copy > span {
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }
    .room-copy > strong {
      font-weight: 500;
    }
    p {
      margin-block: var(--sp-m) 0;
      overflow-wrap: anywhere;
    }
    .invite-error {
      color: var(--mat-sys-error);
    }
    .invite-success {
      color: var(--positive-ink);
    }
    mat-dialog-actions button {
      min-block-size: var(--touch-min);
    }
    @media (width < 480px) {
      .invite-label {
        display: none;
      }
      .invite-label-compact {
        display: block;
      }
    }
    @media (width < 360px) {
      .invite-label-compact {
        display: none;
      }
      .invite-trigger {
        min-inline-size: var(--touch-min);
        padding-inline: var(--sp-xs);
      }
      .invite-trigger mat-icon {
        margin: 0;
      }
    }
  `,
})
export class ChatRoomInvite {
  private readonly dialog = inject(MatDialog);
  private readonly preview = viewChild.required<TemplateRef<unknown>>('preview');
  private previewRef?: MatDialogRef<unknown>;
  private previewScope?: string;

  readonly scopeKey = input.required<string>();
  readonly state = input.required<ChatRoomInviteState>();
  readonly roomTitle = input.required<string>();
  readonly roomLanguage = input<string | null>(null);
  readonly participantName = input.required<string>();
  readonly disabled = input(false);
  readonly persistent = input(false);
  readonly sendRequested = output();

  readonly inviteLabel = computed(() => {
    switch (this.state()) {
      case 'sending':
        return 'Inviting…';
      case 'sent':
        return this.persistent() ? 'Invitation sent' : 'Invite requested';
      case 'unavailable':
        return 'Invite unavailable';
      case 'failed':
        return 'Retry invite';
      case 'unknown':
        return 'Invite unconfirmed';
      default:
        return this.roomTitle() ? 'Invite to ' + this.roomTitle() : 'Invite to room';
    }
  });
  readonly inviteIcon = computed(() => {
    switch (this.state()) {
      case 'sent':
        return 'check';
      case 'sending':
        return 'schedule';
      case 'unavailable':
      case 'failed':
        return 'error_outline';
      case 'unknown':
        return 'help_outline';
      default:
        return 'person_add';
    }
  });
  readonly compactLabel = computed(() => {
    switch (this.state()) {
      case 'sent':
        return this.persistent() ? 'Sent' : 'Requested';
      case 'sending':
        return 'Inviting…';
      case 'unavailable':
        return 'Unavailable';
      case 'failed':
        return 'Retry';
      case 'unknown':
        return 'Check';
      default:
        return 'Invite';
    }
  });
  readonly announcement = computed(() => {
    switch (this.state()) {
      case 'sending':
        return 'Requesting room invitation.';
      case 'sent':
        return this.persistent()
          ? 'Room invitation sent in this chat.'
          : 'Room invitation request accepted.';
      case 'unavailable':
        return 'Can’t invite this person.';
      case 'failed':
        return 'Couldn’t request the invitation.';
      case 'unknown':
        return 'Couldn’t confirm the invitation request.';
      default:
        return '';
    }
  });

  constructor() {
    effect(() => {
      const scope = this.scopeKey();
      const state = this.state();
      if (this.previewRef && (this.previewScope !== scope || state === 'sent')) {
        this.previewRef.close();
      }
    });
    inject(DestroyRef).onDestroy(() => this.previewRef?.close());
  }

  protected requestSend(): void {
    const state = this.state();
    if (
      this.previewScope === this.scopeKey() &&
      !this.disabled() &&
      (state === 'idle' || state === 'failed' || state === 'unknown')
    ) {
      this.sendRequested.emit();
    }
  }

  protected openPreview(): void {
    if (this.previewRef || this.disabled()) return;
    this.previewScope = this.scopeKey();
    const ref = this.dialog.open(this.preview(), {
      autoFocus: 'first-heading',
      width: 'min(400px, calc(100vw - 32px))',
    });
    this.previewRef = ref;
    void firstValueFrom(ref.afterClosed(), { defaultValue: undefined }).then(() => {
      if (this.previewRef === ref) {
        this.previewRef = undefined;
        this.previewScope = undefined;
      }
    });
  }
}
