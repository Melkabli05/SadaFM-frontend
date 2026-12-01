import { Component, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatTabsModule } from '@angular/material/tabs';
import {
  ActivatedRoute,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import type { ProfileSaveResult } from '../../../../core/auth/auth.models';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
import { parseProfileTab } from '../../constants/profile.constants';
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
  selector: 'app-profile-page',
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    MatTabsModule,
    SkeletonLoader,
    ProfileEditForm,
  ],
  templateUrl: './profile-page.html',
  styleUrl: './profile-page.scss',
})
export class ProfilePage {
  readonly facade = inject(ProfileFacade);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly onboardingForm = viewChild(ProfileEditForm);

  readonly onboardingErrors = signal<ProfileServerFieldErrors>({});

  private readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  readonly legacyTabTarget = computed(() => parseProfileTab(this.queryParams().get('tab')));

  constructor() {
    effect(() => {
      const legacyTab = this.legacyTabTarget();
      if (!legacyTab) return;
      const commands = legacyTab === 'overview' ? ['/profile'] : ['/profile', legacyTab];
      void this.router.navigate(commands, {
        queryParams: { tab: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  }

  onOnboardingSaved(event: ProfileEditSaveEvent): void {
    this.onboardingErrors.set({});
    this.facade.saveProfile(event, (res) => this.handleOnboardingResult(res));
  }

  clearOnboardingError(field: 'username' | 'avatar' | 'languages'): void {
    this.onboardingErrors.update((prev) => ({ ...prev, [field]: null }));
  }

  onOnboardingCropRequested(file: File): void {
    void this.facade.openAvatarCropDialog(file, (result) => {
      this.onboardingForm()?.applyCroppedAvatar(result.blob, result.previewUrl);
    });
  }

  openOnboardingAddLanguage(): void {
    const formComp = this.onboardingForm();
    if (!formComp) return;
    this.facade.openLanguageEditor(
      {
        mode: 'add',
        existingCodes: formComp.languageRows().map((row) => row.code),
        primaryNativeCode: formComp.model().nativeLanguage,
        allowNativeRole: false,
      },
      (result) => {
        formComp.upsertOnboardingLearning(result.code, result.level ?? 'BEGINNER');
      },
    );
  }

  openOnboardingEditLanguage(row: ProfileLanguageRow): void {
    const formComp = this.onboardingForm();
    if (!formComp || row.isPrimaryNative) return;
    this.facade.openLanguageEditor(
      {
        mode: 'edit',
        existingCodes: formComp.languageRows().map((r) => r.code),
        primaryNativeCode: formComp.model().nativeLanguage,
        initialCode: row.code,
        initialRole: 'LEARNING',
        initialLevel: row.level ?? 'BEGINNER',
        allowNativeRole: false,
      },
      (result) => {
        formComp.upsertOnboardingLearning(result.code, result.level ?? 'BEGINNER');
      },
    );
  }

  private handleOnboardingResult(res: ProfileSaveResult): void {
    if (res.ok) {
      this.onboardingForm()?.clearPendingAvatar();
      this.onboardingErrors.set({});
      return;
    }
    const mapped = mapProfileSaveErrors(res);
    if (mapped) {
      this.onboardingErrors.set(mapped);
    }
  }
}
