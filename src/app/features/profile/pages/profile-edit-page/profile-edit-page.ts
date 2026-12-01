import { Component, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import type { ProfileSaveResult } from '../../../../core/auth/auth.models';
import type { HasUnsavedProfileChanges } from '../../guards/unsaved-profile.guard';
import type {
  ProfileEditSaveEvent,
  ProfileServerFieldErrors,
} from '../../models/profile.model';
import { ProfileFacade } from '../../store/profile.facade';
import { ProfileEditForm } from '../../ui/profile-edit-form/profile-edit-form';
import {
  mapProfileSaveErrors,
  type ProfileLanguageRow,
} from '../../utils/profile-format.utils';

@Component({
  selector: 'app-profile-edit-page',
  imports: [ProfileEditForm],
  styles: ':host { display: block; width: 100%; min-width: 0; }',
  template: `
    <app-profile-edit-form
      [profile]="facade.me()"
      [stats]="facade.socialStats() ?? null"
      [onboarding]="false"
      [saving]="facade.savingProfile()"
      [languageBusy]="facade.languageBusy()"
      [isLive]="facade.isInLiveRoom()"
      [serverErrors]="serverErrors()"
      [focusSection]="fragment()"
      (saved)="onSaved($event)"
      (discarded)="onDiscarded()"
      (cropFileRequested)="onCropFileRequested($event)"
      (uploadError)="facade.notify($event)"
      (serverErrorCleared)="clearServerError($event)"
      (addLanguageRequested)="openAddLanguage()"
      (editLanguageRequested)="openEditLanguage($event)"
      (removeLanguageRequested)="onRemoveLanguage($event)"
      (setPrimaryLanguageRequested)="onSetPrimaryLanguage($event)"
    />
  `,
})
export class ProfileEditPage implements HasUnsavedProfileChanges {
  readonly facade = inject(ProfileFacade);
  private readonly route = inject(ActivatedRoute);
  private readonly editForm = viewChild(ProfileEditForm);

  readonly serverErrors = signal<ProfileServerFieldErrors>({});
  readonly fragment = toSignal(this.route.fragment, {
    initialValue: this.route.snapshot.fragment,
  });

  hasUnsavedChanges(): boolean {
    return this.editForm()?.dirty() ?? false;
  }

  onSaved(event: ProfileEditSaveEvent): void {
    this.serverErrors.set({});
    this.facade.saveProfile(event, (res) => this.handleSaveResult(res));
  }

  onDiscarded(): void {
    this.serverErrors.set({});
    this.facade.discardProfile();
  }

  clearServerError(field: 'username' | 'avatar' | 'languages'): void {
    this.serverErrors.update((prev) => ({ ...prev, [field]: null }));
  }

  onCropFileRequested(file: File): void {
    void this.facade.openAvatarCropDialog(file, (result) => {
      this.serverErrors.update((prev) => ({ ...prev, avatar: null }));
      this.editForm()?.applyCroppedAvatar(result.blob, result.previewUrl);
      this.facade.uploadAvatar(result.blob, (res) => this.handleSaveResult(res));
    });
  }

  openAddLanguage(): void {
    const me = this.facade.me();
    if (!me) return;
    this.facade.openLanguageEditor(
      {
        mode: 'add',
        existingCodes: this.facade.languageRows().map((row) => row.code),
        primaryNativeCode: me.nativeLanguage,
        allowNativeRole: true,
      },
      (result) => {
        this.facade.changeLanguage(result.code, result.role, result.level ?? undefined);
      },
    );
  }

  openEditLanguage(row: ProfileLanguageRow): void {
    const me = this.facade.me();
    if (!me) return;
    this.facade.openLanguageEditor(
      {
        mode: 'edit',
        existingCodes: this.facade.languageRows().map((r) => r.code),
        primaryNativeCode: me.nativeLanguage,
        initialCode: row.code,
        initialRole: row.role,
        initialLevel: row.level ?? 'BEGINNER',
        allowNativeRole: true,
      },
      (result) => {
        this.facade.changeLanguage(result.code, result.role, result.level ?? undefined);
      },
    );
  }

  onRemoveLanguage(row: ProfileLanguageRow): void {
    if (row.isPrimaryNative) return;
    this.facade.changeLanguage(row.code);
  }

  onSetPrimaryLanguage(row: ProfileLanguageRow): void {
    if (row.role !== 'NATIVE' || row.isPrimaryNative) return;
    this.facade.setPrimaryNativeLanguage(row.code);
  }

  private handleSaveResult(res: ProfileSaveResult): void {
    if (res.ok) {
      this.editForm()?.clearPendingAvatar();
      this.serverErrors.set({});
      return;
    }
    const mapped = mapProfileSaveErrors(res);
    if (mapped) {
      this.serverErrors.set(mapped);
    }
  }
}
