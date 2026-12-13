import { Component, input, output, type OutputEmitterRef } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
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
  imports: [
    EngagementIcon,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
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
            <span>Let listeners hop on stage for 30 seconds.</span>
          </div>
        </div>
        <mat-slide-toggle
          [checked]="enabled()"
          (change)="enabledChange.emit($event.checked)"
          aria-label="Allow 30-second Micro-Mic turns"
        />
      </div>

      @if (speakers().length > 0) {
        <div class="studio-sublist">
          <span class="studio-step-label">On the 30s mic now</span>
          @for (speaker of speakers(); track speaker.id) {
            <div class="studio-person-row">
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
          <span class="studio-step-label">Invite from listeners</span>

          <mat-form-field class="full-width">
            <mat-label>Invite note</mat-label>
            <input
              matInput
              dir="auto"
              maxlength="100"
              enterkeyhint="done"
              [value]="inviteNote()"
              (input)="onTextInput($event, inviteNoteChange)"
              placeholder="Great point in chat — want to hop on mic?"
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
                      @if (listener.statusLabel) {
                        <small class="studio-person-status">{{ listener.statusLabel }}</small>
                      }
                    </span>
                  </span>
                  <div class="studio-person-actions">
                    <button
                      matButton="outlined"
                      type="button"
                      [disabled]="listener.invited"
                      [attr.aria-label]="
                        (listener.invited ? 'Already invited ' : 'Invite ') + listener.name
                      "
                      (click)="invite.emit(listener.id)"
                    >
                      {{ listener.invited ? 'Invited' : 'Invite' }}
                    </button>
                    <button
                      matButton="tonal"
                      type="button"
                      [disabled]="isStageFull()"
                      [attr.aria-label]="'Give ' + listener.name + ' a 30-second turn'"
                      (click)="promote.emit(listener.id)"
                    >
                      30s turn
                    </button>
                  </div>
                </div>
              }
            </div>
          } @else {
            <p class="studio-hint-note">
              {{
                participantCount() > 0
                  ? 'No listeners match that name.'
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
