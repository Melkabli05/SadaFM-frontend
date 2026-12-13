import { Component, input, output } from '@angular/core';
import { MatRippleModule } from '@angular/material/core';
import { UserIdentity } from '../../../../shared/ui/user-identity/user-identity';
import type { RoomMentionCandidate } from '../../models/live-room.model';
import { mentionOptionId } from '../../utils/comment-mention.utils';

@Component({
  selector: 'app-room-mention-menu',
  imports: [MatRippleModule, UserIdentity],
  templateUrl: './room-mention-menu.html',
  styleUrl: './room-mention-menu.scss',
})
export class RoomMentionMenu {
  readonly open = input(false);
  readonly candidates = input<readonly RoomMentionCandidate[]>([]);
  readonly highlightedIndex = input(0);
  readonly announcement = input('');

  readonly candidateSelected = output<{ candidate: RoomMentionCandidate; event: Event }>();

  readonly optionId = mentionOptionId;
}
