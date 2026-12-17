import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import type { RoomInvitationStatus } from '../../../rooms/data-access/room-availability-feed';

const STATUS_TEXT: Record<RoomInvitationStatus, string> = {
  available: 'Live now',
  unavailable: 'No longer available',
  checking: 'Checking room…',
  unknown: 'Couldn’t confirm',
  offline: 'You’re offline',
  pending: '',
};

@Component({
  selector: 'app-chat-invitation-message',
  imports: [MatIconModule, AppButton],
  templateUrl: './chat-invitation-message.html',
  styleUrl: './chat-invitation-message.scss',
  host: {
    role: 'group',
    'aria-label': 'Room invitation',
    tabindex: '-1',
    '[attr.data-state]': 'status()',
  },
})
export class ChatInvitationMessage {
  readonly title = input.required<string>();
  readonly language = input.required<string>();
  readonly status = input.required<RoomInvitationStatus>();
  readonly returning = input(false);
  readonly announceCheck = input(false);
  readonly action = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly statusPresentation = linkedSignal<
    RoomInvitationStatus,
    { status: RoomInvitationStatus; text: string; changed: boolean }
  >({
    source: this.status,
    computation: (status, previous) => ({
      status,
      text: STATUS_TEXT[status],
      changed: previous !== undefined,
    }),
  });
  readonly actionLabel = computed(() => {
    switch (this.status()) {
      case 'available':
        return this.returning() ? 'Return to room' : 'Join room';
      case 'unknown':
        return 'Check room';
      default:
        return null;
    }
  });

  activate(event: MouseEvent): void {
    if (this.status() === 'unknown' && event.detail === 0) {
      // The Check button is replaced by a status while the stream reconnects.
      this.host.nativeElement.focus({ preventScroll: true });
    }
    this.action.emit();
  }
}
