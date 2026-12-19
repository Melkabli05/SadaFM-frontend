import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

export type StatusCueTone = 'positive' | 'primary' | 'pending' | 'neutral' | 'negative';

@Component({
  selector: 'app-status-cue',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  templateUrl: './status-cue.html',
  styleUrl: './status-cue.scss',
})
export class StatusCue {
  readonly label = input.required<string>();
  readonly tone = input<StatusCueTone>('neutral');
  readonly icon = input<string | null>(null);
}
