import { Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatRadioModule } from '@angular/material/radio';
import { DialogHeader } from '../../../../shared/ui/dialog-header/dialog-header';
import { AppButton } from '../../../../shared/ui/app-button/app-button';
import { UserAvatar } from '../../../../shared/ui/user-avatar/user-avatar';

export interface SuccessorCandidate {
  readonly id: string;
  readonly name: string;
  readonly initial: string;
  readonly avatarUrl: string | null;
  readonly chipClass: string;
  readonly roleLabel: string;
}

export interface ChooseSuccessorDialogData {
  readonly candidates: readonly SuccessorCandidate[];
}

export type ChooseSuccessorDialogResult =
  { readonly action: 'assign'; readonly successorUserId: string } | { readonly action: 'end-room' };

@Component({
  selector: 'app-choose-successor-dialog',
  imports: [MatDialogModule, AppButton, MatRadioModule, UserAvatar, DialogHeader],
  template: `
    <app-dialog-header title="Choose the next host" />
    <mat-dialog-content class="successor-body">
      <p class="successor-copy">Choose who will host after you leave.</p>
      <mat-radio-group
        class="segmented-list successor-list"
        aria-label="Choose next host"
        [value]="selectedId()"
        (change)="selectedId.set($event.value)"
      >
        @for (candidate of candidates; track candidate.id) {
          <mat-radio-button
            class="successor-option"
            [class.selected]="selectedId() === candidate.id"
            [value]="candidate.id"
          >
            <span class="successor-person">
              <app-user-avatar
                class="successor-avatar"
                [avatarUrl]="candidate.avatarUrl"
                [name]="candidate.name"
                [fallbackText]="candidate.initial"
                [chipClass]="candidate.chipClass"
                aria-hidden="true"
              />
              <span class="successor-meta">
                <strong dir="auto">{{ candidate.name }}</strong>
                <span class="successor-role">{{ candidate.roleLabel }}</span>
              </span>
            </span>
          </mat-radio-button>
        }
      </mat-radio-group>
    </mat-dialog-content>
    <mat-dialog-actions align="end" class="successor-actions">
      <app-button
        variant="outlined"
        buttonClass="btn-danger-outlined"
        type="button"
        (clicked)="endRoom()"
      >
        End room
      </app-button>
      <app-button variant="text" type="button" (clicked)="cancel()">Cancel</app-button>
      <app-button
        variant="primary"
        type="button"
        [disabled]="!selectedId()"
        (clicked)="assignHost()"
      >
        Transfer &amp; leave
      </app-button>
    </mat-dialog-actions>
  `,
  styles: `
    .successor-body {
      display: grid;
      gap: var(--sp-m);
    }

    .successor-copy {
      margin: 0;
    }

    .successor-list {
      max-block-size: min(45dvh, 20rem);
      overflow-y: auto;
    }

    .successor-option {
      border-radius: var(--segment-start) var(--segment-start) var(--segment-end) var(--segment-end);
      background: var(--mat-sys-surface-container);
      padding: var(--sp-xs);
    }

    .successor-option.selected {
      background: var(--mat-sys-primary-container);
      box-shadow: inset 0 0 0 1px var(--mat-sys-primary);
    }

    .successor-option:focus-within {
      outline: 2px solid var(--focus-ring);
      outline-offset: -2px;
    }

    .successor-person {
      display: flex;
      align-items: center;
      gap: var(--sp-s);
    }

    .successor-avatar {
      inline-size: 2.25rem;
      block-size: 2.25rem;
      border-radius: var(--r-full);
      object-fit: cover;
      flex: 0 0 auto;
      display: grid;
      place-items: center;
      font-weight: var(--type-title-emphasized);
    }

    .successor-meta {
      display: grid;
      min-inline-size: 0;
      line-height: 1.3;
      overflow-wrap: anywhere;
    }

    .successor-role {
      font-size: var(--mat-sys-label-medium-size);
    }

    .successor-actions {
      flex-wrap: wrap;
      gap: var(--sp-xs);
    }
  `,
})
export class ChooseSuccessorDialog {
  private readonly dialogRef = inject(
    MatDialogRef<ChooseSuccessorDialog, ChooseSuccessorDialogResult>,
  );
  private readonly data = inject<ChooseSuccessorDialogData>(MAT_DIALOG_DATA);
  readonly candidates = this.data.candidates;
  readonly selectedId = signal<string | null>(this.candidates[0]?.id ?? null);

  cancel(): void {
    this.dialogRef.close();
  }

  assignHost(): void {
    const id = this.selectedId();
    if (id) {
      this.dialogRef.close({ action: 'assign', successorUserId: id });
    }
  }

  endRoom(): void {
    this.dialogRef.close({ action: 'end-room' });
  }
}
