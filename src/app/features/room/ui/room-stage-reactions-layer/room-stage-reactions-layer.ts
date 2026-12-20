import { Component, input } from '@angular/core';
import { AnimatedEmoji } from '../../../../shared/ui/animated-emoji/animated-emoji';
import type { StageReaction } from '../../models/live-room.model';

@Component({
  selector: 'app-room-stage-reactions-layer',
  imports: [AnimatedEmoji],
  template: `
    @if (reactions().length > 0) {
      <div class="stage-reactions-layer" aria-hidden="true">
        @for (reaction of reactions(); track reaction.id) {
          <div
            class="stage-reaction"
            [attr.id]="'stageReaction-' + reaction.id"
            [style.--reaction-lane]="reaction.lane"
          >
            <span class="stage-reaction-emoji-row">
              <span class="stage-reaction-emoji">
                <app-animated-emoji [emoji]="reaction.emoji" [active]="true" [size]="34" />
              </span>
              @if (reaction.count > 1) {
                <span class="stage-reaction-count">×{{ reaction.count }}</span>
              }
            </span>
            <span class="stage-reaction-name">{{ reaction.reactorName }}</span>
          </div>
        }
      </div>
    }
  `,
  styleUrl: './room-stage-reactions-layer.scss',
})
export class RoomStageReactionsLayer {
  readonly reactions = input.required<readonly StageReaction[]>();
}
