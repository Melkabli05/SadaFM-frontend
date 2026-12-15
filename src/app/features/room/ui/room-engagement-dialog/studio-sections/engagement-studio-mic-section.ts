import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
  type OutputEmitterRef,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { UserAvatar } from '../../../../../shared/ui/user-avatar/user-avatar';
import { EngagementIcon } from '../../engagement-icon/engagement-icon';
import { readTextInputValue } from '../../../utils/input-event.utils';

export interface StudioMicPerson {
  readonly id: string;
  readonly name: string;
  readonly initial: string;
  readonly avatarUrl?: string | null;
  readonly chipClass: string;
  readonly statusLabel?: string | null;
  readonly highlighted?: boolean;
  readonly invited?: boolean;
  readonly remainingLabel?: string | null;
}

@Component({
  selector: 'app-engagement-studio-mic-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EngagementIcon,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
    MatMenuModule,
    MatSlideToggleModule,
    UserAvatar,
  ],
  styleUrl: './engagement-studio-mic-section.scss',
  template: `
    <div class="studio-field-stack" data-mode="MIC">
      <div class="studio-toggle-card">
        <div class="studio-toggle-identity">
          <app-engagement-icon kind="MIC" size="md" />
          <div class="studio-toggle-copy">
            <strong>30-second mic</strong>
            <span>Give listeners a short turn to speak.</span>
          </div>
        </div>
        <mat-slide-toggle
          [checked]="enabled()"
          (change)="enabledChange.emit($event.checked)"
          aria-label="Allow 30-second mic turns"
        />
      </div>

      @if (speakers().length > 0) {
        <div class="studio-sublist">
          <span class="studio-step-label">Speaking turns</span>
          @for (speaker of speakers(); track speaker.id) {
            <div class="studio-person-row studio-speaker-row">
              <span class="studio-person-identity">
                <app-user-avatar
                  class="studio-person-avatar"
                  [avatarUrl]="speaker.avatarUrl"
                  [name]="speaker.name"
                  [fallbackText]="speaker.initial"
                  [chipClass]="speaker.chipClass"
                  aria-hidden="true"
                />
                <span class="studio-person-meta">
                  <strong dir="auto">{{ speaker.name }}</strong>
                  @if (speaker.remainingLabel) {
                    <small class="studio-person-status">{{ speaker.remainingLabel }}</small>
                  }
                </span>
              </span>
              <button
                matButton="tonal"
                type="button"
                [attr.aria-label]="'Add 30 seconds for ' + speaker.name"
                (click)="extend.emit(speaker.id)"
              >
                +30s
              </button>
            </div>
          }
        </div>
      }

      @if (participantCount() > 0) {
        <div class="studio-sublist">
          <span class="studio-step-label">Listeners</span>
          @if (isStageFull()) {
            <p class="studio-hint-note">
              The stage is full. You can send invitations, but listeners need a free spot to join.
            </p>
          }

          <details class="studio-invite-note">
            <summary>Invite note (optional)</summary>
            <mat-form-field class="full-width">
              <mat-label>Invite note</mat-label>
              <input
                matInput
                dir="auto"
                maxlength="100"
                enterkeyhint="done"
                [value]="inviteNote()"
                (input)="onTextInput($event, inviteNoteChange)"
                placeholder="Want to share your take?"
              />
            </mat-form-field>

            <div class="studio-chip-row" role="group" aria-label="Quick invite notes">
              @for (note of inviteNotes(); track note) {
                <button
                  type="button"
                  class="studio-preset-chip"
                  dir="auto"
                  [class.is-chosen]="inviteNote() === note"
                  [attr.aria-pressed]="inviteNote() === note"
                  (click)="inviteNoteChange.emit(note)"
                >
                  {{ note }}
                </button>
              }
            </div>
          </details>

          @if (participantCount() > 4) {
            <mat-form-field class="full-width">
              <mat-label>Search listeners</mat-label>
              <input
                matInput
                dir="auto"
                enterkeyhint="search"
                [value]="query()"
                (input)="onTextInput($event, queryChange)"
                placeholder="Type a name"
                maxlength="100"
              />
            </mat-form-field>
          }

          @if (listeners().length > 0) {
            <div class="studio-people-list" role="list">
              @for (listener of listeners(); track listener.id) {
                <div
                  class="studio-person-row"
                  [class.is-highlighted]="listener.highlighted"
                  role="listitem"
                >
                  <span class="studio-person-identity">
                    <app-user-avatar
                      class="studio-person-avatar"
                      [avatarUrl]="listener.avatarUrl"
                      [name]="listener.name"
                      [fallbackText]="listener.initial"
                      [chipClass]="listener.chipClass"
                      aria-hidden="true"
                    />
                    <span class="studio-person-meta">
                      <strong dir="auto">{{ listener.name }}</strong>
                      <small class="studio-person-status">
                        {{
                          listener.invited
                            ? 'Invitation pending'
                            : listener.statusLabel || 'Listening'
                        }}
                      </small>
                    </span>
                  </span>
                  <div class="studio-person-actions">
                    <button
                      matButton="tonal"
                      type="button"
                      [disabled]="listener.invited"
                      [attr.aria-label]="
                        (listener.invited ? 'Already invited ' : 'Invite ') + listener.name
                      "
                      (click)="invite.emit(listener.id)"
                    >
                      {{ listener.invited ? 'Invited' : 'Invite' }}
                    </button>
                    @if (!isStageFull()) {
                      <button
                        matIconButton
                        type="button"
                        [matMenuTriggerFor]="listenerActions"
                        [attr.aria-label]="'More actions for ' + listener.name"
                      >
                        <mat-icon aria-hidden="true">more_horiz</mat-icon>
                      </button>
                      <mat-menu #listenerActions="matMenu">
                        <button
                          mat-menu-item
                          type="button"
                          [disabled]="isStageFull()"
                          (click)="promote.emit(listener.id)"
                        >
                          Give a 30-second turn
                        </button>
                      </mat-menu>
                    }
                  </div>
                </div>
              }
            </div>
          } @else {
            <p class="studio-hint-note">
              {{
                participantCount() > 0
                  ? 'No matches. Try another name.'
                  : 'Listeners will show up here once they join.'
              }}
            </p>
          }
        </div>
      } @else {
        <p class="studio-hint-note">Listeners will show up here once they join.</p>
      }
    </div>
  `,
})
export class EngagementStudioMicSection {
  readonly enabled = input(false);
  readonly isStageFull = input(false);
  readonly speakers = input<readonly StudioMicPerson[]>([]);
  readonly listeners = input<readonly StudioMicPerson[]>([]);
  readonly participantCount = input(0);
  readonly inviteNote = input('');
  readonly inviteNotes = input<readonly string[]>([]);
  readonly query = input('');

  readonly enabledChange = output<boolean>();
  readonly inviteNoteChange = output<string>();
  readonly queryChange = output<string>();
  readonly invite = output<string>();
  readonly promote = output<string>();
  readonly extend = output<string>();

  onTextInput(event: Event, output: OutputEmitterRef<string>): void {
    const value = readTextInputValue(event);
    if (value !== null) output.emit(value);
  }
}
