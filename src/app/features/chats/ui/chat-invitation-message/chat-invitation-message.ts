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
import { StatusCue, type StatusCueTone } from '../../../../shared/ui/status-cue/status-cue';
import type { RoomInvitationStatus } from '../../../rooms/data-access/room-availability-feed';

const STATUS_TEXT: Record<RoomInvitationStatus, string> = {
  available: 'Live now',
  unavailable: 'No longer available',
  checking: 'Checking room…',
  unknown: 'Couldn’t confirm',
  offline: 'You’re offline',
  pending: '',
};

const STATUS_TONE: Record<RoomInvitationStatus, StatusCueTone> = {
  available: 'primary',
  unavailable: 'negative',
  checking: 'pending',
  unknown: 'neutral',
  offline: 'neutral',
  pending: 'neutral',
};

const STATUS_ICON: Record<RoomInvitationStatus, string> = {
  available: 'sensors',
  unavailable: 'event_busy',
  checking: 'schedule',
  unknown: 'help_outline',
  offline: 'wifi_off',
  pending: 'schedule',
};

@Component({
  selector: 'app-chat-invitation-message',
  imports: [MatIconModule, AppButton, StatusCue],
  templateUrl: './chat-invitation-message.html',
  styleUrl: './chat-invitation-message.scss',
  host: {
    role: 'group',
    'aria-label': 'Room invitation',
    tabindex: '-1',
    '[attr.data-state]': 'displayStatus()',
  },
})
export class ChatInvitationMessage {
  readonly title = input.required<string>();
  readonly language = input.required<string>();
  readonly status = input.required<RoomInvitationStatus>();
  readonly returning = input(false);
  readonly switching = input(false);
  readonly opening = input(false);
  readonly navigationFailed = input(false);
  readonly displayStatus = computed(() => this.returning() || this.opening() ? 'available' : this.status());
  readonly announceCheck = input(false);
  readonly action = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly statusPresentation = linkedSignal<
    RoomInvitationStatus,
    { status: RoomInvitationStatus; text: string; changed: boolean }
  >({
    source: this.displayStatus,
    computation: (status, previous) => ({
      status,
      text: STATUS_TEXT[status],
      changed: previous !== undefined,
    }),
  });
  readonly statusTone = computed(() => STATUS_TONE[this.displayStatus()]);
  readonly statusIcon = computed(() => STATUS_ICON[this.displayStatus()]);
  readonly actionLabel = computed(() => {
    if (this.opening()) return this.returning() ? 'Opening room…' : 'Joining room…';
    switch (this.displayStatus()) {
      case 'available':
        return this.returning() ? 'Return to room' : this.switching() ? 'Switch rooms' : 'Join room';
      case 'unknown':
        return 'Check room';
      default:
        return null;
    }
  });

  activate(event: MouseEvent): void {
    if (this.opening()) return;
    if (event.detail === 0) {
      // Keep keyboard focus within the card when its action becomes unavailable.
      this.host.nativeElement.focus({ preventScroll: true });
    }
    this.action.emit();
  }
}
