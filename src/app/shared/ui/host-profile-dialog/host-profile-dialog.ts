import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  resource,
  signal,
  TemplateRef,
  viewChild,
} from '@angular/core';
import { ClipboardModule } from '@angular/cdk/clipboard';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_BOTTOM_SHEET_DATA,
  MatBottomSheet,
  MatBottomSheetRef,
} from '@angular/material/bottom-sheet';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule, MatMenuTrigger } from '@angular/material/menu';
import { MatChipsModule } from '@angular/material/chips';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { countryNameFor } from '../../../core/utils/language-codes';
import { RoomsApi } from '../../../features/rooms/data-access/rooms-api';
import type { HostProfileDialogData } from '../../models/profile-preview.model';
import type { VoiceRoomDto } from '../../models/voice-room.model';
import { FollowButton } from '../follow-button/follow-button';
import { SectionHeader } from '../section-header/section-header';
import { UserAvatar } from '../user-avatar/user-avatar';
import {
  profileLanguageExchange,
  profilePreviewLanguages,
} from '../../utils/profile-preview.utils';
import { SocialRelationshipStore } from '../../../core/auth/social-relationship.store';
import { ChatsAvailability } from '../../../core/services/chats-availability';

export function openHostProfileDialog(
  dialog: MatDialog,
  data: HostProfileDialogData,
  onViewProfile: (userId?: string) => void,
  bottomSheet?: MatBottomSheet,
): void {
  const isCompactViewport =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(max-width: 39.99rem)').matches ?? window.innerWidth < 640);
  if (bottomSheet && isCompactViewport) {
    const ref = bottomSheet.open<HostProfileDialog, HostProfileDialogData, string>(
      HostProfileDialog,
      {
        data,
        panelClass: 'host-profile-bottom-sheet',
      },
    );
    ref.afterDismissed().subscribe((action) => {
      if (action === 'view-profile') onViewProfile(data.isYou ? undefined : data.profile.id);
    });
    return;
  }
  const ref = dialog.open<HostProfileDialog, HostProfileDialogData, string>(HostProfileDialog, {
    width: 'min(760px, calc(100vw - 48px))',
    maxWidth: 'calc(100vw - 32px)',
    maxHeight: 'calc(100dvh - 48px)',
    panelClass: ['SadaFM-dialog', 'host-profile-dialog-panel'],
    data,
  });
  ref.afterClosed().subscribe((action) => {
    if (action === 'view-profile') {
      onViewProfile(data.isYou ? undefined : data.profile.id);
    }
  });
}

@Component({
  selector: 'app-host-profile-dialog',
  imports: [
    ClipboardModule,
    MatButtonModule,
    MatChipsModule,
    MatDialogModule,
    MatIconModule,
    MatMenuModule,
    FollowButton,
    SectionHeader,
    UserAvatar,
  ],
  templateUrl: './host-profile-dialog.html',
  styleUrl: './host-profile-dialog.scss',
})
export class HostProfileDialog {
  readonly data =
    inject<HostProfileDialogData | null>(MAT_BOTTOM_SHEET_DATA, {
      optional: true,
    }) ?? inject<HostProfileDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<HostProfileDialog, string>, {
    optional: true,
  });
  private readonly bottomSheetRef = inject(MatBottomSheetRef<HostProfileDialog, string>, {
    optional: true,
  });
  private readonly relationships = inject(SocialRelationshipStore);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly menuTrigger = viewChild(MatMenuTrigger);
  private readonly moreButton = viewChild<ElementRef<HTMLButtonElement>>('moreButton');
  private readonly roomsApi = inject(RoomsApi);
  private readonly router = inject(Router);
  readonly chats = inject(ChatsAvailability);

  readonly following = computed(() =>
    this.relationships.followedByMe(this.data.profile.id, this.data.stats.followedByMe),
  );
  readonly followerCount = computed(() =>
    Math.max(
      0,
      this.data.stats.followerCount +
        Number(this.following()) -
        Number(this.data.stats.followedByMe),
    ),
  );
  readonly followBusy = computed(() => this.relationships.busyIds().has(this.data.profile.id));
  readonly alertsBusy = signal(false);
  readonly copyStatus = signal('');
  readonly blocking = signal(false);
  readonly canBlock = computed(
    () =>
      !this.data.isYou &&
      !!this.data.onBlock &&
      !this.relationships.isBlocked(this.data.profile.id),
  );
  readonly hasVisibleStats = computed(
    () => this.followerCount() > 0 || this.data.stats.followingCount > 0,
  );
  readonly languageExchange = computed(() => profileLanguageExchange(this.data.profile));
  readonly hasLanguageExchange = computed(
    () =>
      this.languageExchange().theyCanHelpWith.length > 0 ||
      this.languageExchange().youCanHelpWith.length > 0,
  );
  readonly liveAlertsMuted = resource({
    params: () =>
      !this.data.isYou && this.following() ? this.data.loadLiveAlertsMuted : undefined,
    loader: ({ params }) => params(),
  });
  readonly activeRoom = resource<VoiceRoomDto | null, string | undefined>({
    params: () =>
      !this.data.isYou && this.data.target.kind === 'member' ? this.data.profile.id : undefined,
    loader: async ({ params }) => {
      if (!params) return null;
      try {
        const presence = await firstValueFrom(this.roomsApi.getUserPresence(params));
        if (!presence.live || !presence.roomId) return null;
        const rooms = await firstValueFrom(this.roomsApi.listRooms());
        return rooms.find((room) => room.id === presence.roomId) ?? null;
      } catch {
        return null;
      }
    },
  });

  readonly previewData = computed(() => {
    const { target, profile, isYou } = this.data;
    const statusParts =
      target.kind === 'member'
        ? []
        : [target.kind === 'host' ? 'Host' : target.kind === 'speaker' ? 'Speaker' : 'Listener'];
    if (target.kind !== 'listener' && target.muted !== undefined) {
      statusParts.push(target.muted ? 'Muted' : 'On mic');
    }
    if (isYou && statusParts.length) statusParts.push('You');
    const status = statusParts.join(' · ');
    return {
      status,
      name: profile.displayName,
      username: profile.username,
      location: countryNameFor(profile.countryCode),
      bio: profile.bio?.trim() ?? '',
      avatarUrl: profile.avatarUrl ?? null,
      initial: profile.displayName.charAt(0).toUpperCase(),
      langs: profilePreviewLanguages(profile),
    };
  });
  readonly profileLink = computed(() => {
    const path = `/people/${encodeURIComponent(this.data.profile.id)}`;
    return typeof window === 'undefined' ? path : new URL(path, window.location.origin).toString();
  });

  readonly otherLanguages = computed(() => {
    const matchedCodes = new Set(
      [...this.languageExchange().theyCanHelpWith, ...this.languageExchange().youCanHelpWith].map(
        (language) => language.code.toLowerCase(),
      ),
    );
    return this.previewData().langs.filter(
      (language) => !matchedCodes.has(language.code.toLowerCase()),
    );
  });

  close(action?: string): void {
    this.bottomSheetRef?.dismiss(action);
    this.dialogRef?.close(action);
  }

  dismissProfileMenu(event?: PointerEvent): void {
    const trigger = this.menuTrigger();
    const button = this.moreButton()?.nativeElement;
    if (!trigger?.menuOpen || (event && button && event.composedPath().includes(button))) return;

    // Scroll and pointer dismissal must not pull focus (and the viewport) back to the trigger.
    trigger.restoreFocus = false;
    trigger.closeMenu();
    trigger.restoreFocus = true;
  }

  async confirmBlock(template: TemplateRef<unknown>): Promise<void> {
    const block = this.data.onBlock;
    if (!block || !this.canBlock() || this.blocking()) return;
    this.blocking.set(true);
    this.menuTrigger()?.closeMenu();
    try {
      const confirmed = await firstValueFrom(
        this.dialog
          .open<unknown, string, boolean>(template, {
            data: this.previewData().name,
            autoFocus: 'first-tabbable',
          })
          .afterClosed(),
      );
      if (confirmed && !this.destroyRef.destroyed && this.canBlock() && (await block())) {
        if (!this.destroyRef.destroyed) this.close();
      }
    } finally {
      if (!this.destroyRef.destroyed) this.blocking.set(false);
    }
  }

  onProfileLinkCopied(copied: boolean): void {
    this.copyStatus.set(copied ? 'Profile link copied.' : '');
  }

  async onToggleLiveAlerts(): Promise<void> {
    const update = this.data.onLiveAlertsMutedChange;
    if (
      !update ||
      !this.following() ||
      this.followBusy() ||
      this.alertsBusy() ||
      !this.liveAlertsMuted.hasValue()
    )
      return;
    const previous = this.liveAlertsMuted.value();
    this.alertsBusy.set(true);
    this.liveAlertsMuted.set(!previous);
    try {
      if (!(await update(!previous))) this.liveAlertsMuted.set(previous);
    } finally {
      this.alertsBusy.set(false);
    }
  }

  async onToggleFollow(): Promise<void> {
    const toggle = this.data.onToggleFollow;
    if (!toggle || this.followBusy() || this.alertsBusy()) return;
    const next = !this.following();
    await toggle(next);
  }

  openChat(): void {
    const { profile, isYou } = this.data;
    if (isYou || !this.chats.available() || this.relationships.isBlocked(profile.id)) return;
    this.close();
    void this.router.navigate(['/chats'], {
      queryParams: { recipientId: profile.id },
      info: {
        chatRecipient: {
          id: profile.id,
          displayName: profile.displayName,
          avatarUrl: profile.avatarUrl,
          nativeLanguage: profile.nativeLanguage,
        },
      },
    });
  }

  joinActiveRoom(room: VoiceRoomDto): void {
    this.close();
    void this.router.navigate(['/room', room.id]);
  }
}
