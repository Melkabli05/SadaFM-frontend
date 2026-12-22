import {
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
import { MatDialog, MatDialogModule, type MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { StatusCue } from '../../../../shared/ui/status-cue/status-cue';
import { firstValueFrom } from 'rxjs';

export type ChatRoomInviteState =
  'idle' | 'sending' | 'sent' | 'already' | 'failed' | 'unknown' | 'unavailable';

@Component({
  selector: 'app-chat-room-invite',
  imports: [AppButton, MatIconModule, MatDialogModule, StatusCue],
  templateUrl: './chat-room-invite.html',
  styleUrl: './chat-room-invite.scss',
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
      case 'already':
        return 'Already invited';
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
      case 'already':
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
      case 'already':
        return 'Invited';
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
      case 'already':
        return 'This person was already invited to this room.';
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
      if (
        this.previewRef &&
        (this.previewScope !== scope || state === 'sent' || state === 'already')
      ) {
        this.previewRef.close();
      }
    });
    inject(DestroyRef).onDestroy(() => this.previewRef?.close());
  }

  protected closePreview(): void {
    this.previewRef?.close();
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
