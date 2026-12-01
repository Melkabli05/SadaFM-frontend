import { Component, type ElementRef, input, output, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-profile-photo-field',
  imports: [MatButtonModule, MatIconModule],
  styles: `
    :host {
      display: contents;
    }

    .pe-avatar-row {
      display: flex;
      align-items: center;
      gap: var(--sp-l);
      flex-wrap: wrap;
    }

    .pe-avatar-circle {
      width: 64px;
      height: 64px;
      border-radius: var(--r-full);
      overflow: hidden;
      flex: 0 0 auto;
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
      display: flex;
      align-items: center;
      justify-content: center;
      border: 1px solid var(--mat-sys-outline-variant);
    }

    .pe-avatar-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .pe-avatar-initials {
      font-size: var(--type-page-title);
      font-weight: var(--mat-sys-title-large-weight);
      line-height: 1;
      user-select: none;
    }

    .pe-avatar-controls {
      display: flex;
      flex-direction: column;
      gap: var(--sp-s);
      min-width: 0;
      flex: 1 1 12rem;
    }

    .pe-avatar-btns {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--sp-s);
    }

    .pe-caption {
      margin: 0;
      font-size: var(--mat-sys-body-medium-size);
      line-height: var(--mat-sys-body-medium-line-height);
      color: var(--muted);
    }

    .pe-inline-error {
      margin: 0;
      font-size: var(--mat-sys-body-small-size);
      font-weight: var(--mat-sys-label-large-weight);
      color: var(--mat-sys-error);
    }
  `,
  template: `
    <div class="pe-avatar-row">
      <div
        class="pe-avatar-circle"
        role="img"
        [attr.aria-label]="previewImageUrl() ? 'Current profile photo' : 'Profile initial preview'"
      >
        @if (previewImageUrl(); as currentImg) {
          <img
            class="pe-avatar-img"
            [src]="currentImg"
            alt=""
            referrerpolicy="no-referrer"
            (error)="imageError.emit(currentImg)"
          />
        } @else {
          <span class="pe-avatar-initials" aria-hidden="true">{{ previewInitials() }}</span>
        }
      </div>

      <div class="pe-avatar-controls">
        <input
          #avatarFileInput
          type="file"
          accept="image/jpeg,image/png"
          hidden
          (change)="fileSelected.emit($event)"
        />
        <div class="pe-avatar-btns">
          <button
            matButton="tonal"
            type="button"
            id="avatarUpload"
            [disabled]="saving()"
            (click)="triggerUpload()"
          >
            <mat-icon aria-hidden="true">photo_camera</mat-icon>
            <span>{{ previewImageUrl() ? 'Change photo' : 'Upload photo' }}</span>
          </button>
          @if (hasPendingAvatar()) {
            <button
              matButton="text"
              type="button"
              [disabled]="saving()"
              (click)="clearPending.emit()"
            >
              Undo
            </button>
          }
        </div>
        <p class="pe-caption">JPEG or PNG, max 5 MB.</p>
        @if (avatarError(); as avatarErr) {
          <p class="pe-inline-error" role="alert">{{ avatarErr }}</p>
        }
      </div>
    </div>
  `,
})
export class ProfilePhotoField {
  private readonly fileInputRef = viewChild<ElementRef<HTMLInputElement>>('avatarFileInput');

  readonly previewImageUrl = input<string | null>(null);
  readonly previewInitials = input.required<string>();
  readonly hasPendingAvatar = input(false);
  readonly saving = input(false);
  readonly avatarError = input<string | null | undefined>(null);

  readonly fileSelected = output<Event>();
  readonly clearPending = output<void>();
  readonly imageError = output<string>();

  triggerUpload(): void {
    this.fileInputRef()?.nativeElement.click();
  }
}
