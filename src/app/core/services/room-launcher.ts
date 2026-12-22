import { BreakpointObserver } from '@angular/cdk/layout';
import { computed, DestroyRef, inject, Service, signal } from '@angular/core';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { IdentityStore } from '../auth/identity';
import { errorMessage } from '../http/http-error.interceptor';
import { LANGUAGE_CATALOG } from '../utils/language-codes';
import {
  LAST_ROOM_PREFS_STORAGE_KEY,
  LAST_ROOM_TITLE_STORAGE_PREFIX,
} from '../../shared/constants/storage-keys.constants';
import { CreateVoiceRoomPayload } from '../../shared/models/voice-room.model';
import { BrowserStorage } from './browser-storage';
import { GoogleAnalyticsService } from './google-analytics';
import { ToastNotifier } from './toast-notifier';
import { RoomsApi } from '../../features/rooms/data-access/rooms-api';
import type { StartRoomDialogData } from '../../layout/ui/start-room-dialog/start-room-dialog';

interface SavedRoomPrefs {
  readonly targetLanguage: string;
  readonly nativeLanguage: string;
  readonly maxStageSeats: number;
}

const VALID_LANG_CODES = new Set(LANGUAGE_CATALOG.map((lang) => lang.code));

function isSavedRoomPrefs(value: unknown): value is SavedRoomPrefs {
  if (typeof value !== 'object' || value === null) return false;
  const target: unknown = Reflect.get(value, 'targetLanguage');
  const native: unknown = Reflect.get(value, 'nativeLanguage');
  const seats: unknown = Reflect.get(value, 'maxStageSeats');
  return (
    typeof target === 'string' &&
    VALID_LANG_CODES.has(target) &&
    typeof native === 'string' &&
    VALID_LANG_CODES.has(native) &&
    typeof seats === 'number' &&
    Number.isInteger(seats) &&
    seats >= 2 &&
    seats <= 12
  );
}

function normalizeCatalogCode(code: string | null | undefined): string | null {
  if (!code) return null;
  const base = code.split('-')[0]?.toLowerCase() ?? '';
  return VALID_LANG_CODES.has(base) ? base : null;
}

@Service()
export class RoomLauncher {
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly bottomSheet = inject(MatBottomSheet);
  private readonly dialog = inject(MatDialog);
  private readonly identity = inject(IdentityStore);
  private readonly roomsApi = inject(RoomsApi);
  private readonly router = inject(Router);
  private readonly storage = inject(BrowserStorage);
  private readonly analytics = inject(GoogleAnalyticsService);
  private readonly toast = inject(ToastNotifier);
  private creatingRoom = false;
  private readonly roomFormState = signal<'idle' | 'opening' | 'open'>('idle');
  readonly startRoomOpening = computed(() => this.roomFormState() === 'opening');

  openStartRoom(
    destroyRef?: DestroyRef,
    preferredTargetLanguage?: string | null,
    suggestedTopic?: string | null,
  ): void {
    if (this.creatingRoom || this.roomFormState() !== 'idle') return;

    if (!this.identity.isAuthenticated()) {
      this.identity.signIn('login', '/rooms');
      return;
    }

    if (this.identity.needsOnboarding()) {
      void this.router.navigate(['/profile']);
      return;
    }

    const dialogId = 'start-room';
    this.roomFormState.set('opening');
    void import('../../layout/ui/start-room-dialog/start-room-dialog').then(
      (dialogModule) => {
        if (
          destroyRef?.destroyed ||
          this.creatingRoom ||
          this.dialog.getDialogById(dialogId)
        ) {
          this.roomFormState.set('idle');
          return;
        }
        const defaults = this.resolveDefaults(
          preferredTargetLanguage,
          suggestedTopic,
        );
        let handledInDialog = false;
        const profile = this.identity.me();
        const preferredLanguageCodes = [
          ...new Set(
            [
              profile?.nativeLanguage,
              ...(profile?.learningLanguages ?? []).map(
                (entry) => entry.languageCode,
              ),
            ]
              .map(normalizeCatalogCode)
              .filter((code): code is string => code !== null),
          ),
        ];
        const data: StartRoomDialogData = {
          defaults,
          preferredLanguageCodes,
          submit: async (config) => {
            handledInDialog = true;
            return this.submitRoom(config, destroyRef);
          },
        };
        const onClosed = (config: CreateVoiceRoomPayload | undefined): void => {
          this.roomFormState.set('idle');
          if (
            handledInDialog ||
            !config ||
            destroyRef?.destroyed ||
            this.creatingRoom
          )
            return;
          void this.submitRoom(config, destroyRef).then((err) => {
            if (err && !destroyRef?.destroyed) {
              this.toast.show(err);
            }
          });
        };

        if (this.breakpoints.isMatched('(max-width: 767px)')) {
          const ref = this.bottomSheet.open<
            InstanceType<typeof dialogModule.StartRoomDialog>,
            StartRoomDialogData,
            CreateVoiceRoomPayload
          >(dialogModule.StartRoomDialog, {
            ariaLabel: 'Start a room',
            panelClass: 'sada-room-creation-sheet',
            autoFocus: 'dialog',
            data,
            maxHeight: 'min(92dvh, 48rem)',
          });
          this.roomFormState.set('open');
          ref.afterDismissed().subscribe(onClosed);
          return;
        }

        const ref = this.dialog.open<
          InstanceType<typeof dialogModule.StartRoomDialog>,
          StartRoomDialogData,
          CreateVoiceRoomPayload
        >(dialogModule.StartRoomDialog, {
          id: dialogId,
          panelClass: 'sada-room-creation-dialog',
          width: '560px',
          maxWidth: 'calc(100vw - 24px)',
          autoFocus: 'first-tabbable',
          data,
        });
        this.roomFormState.set('open');
        ref.afterClosed().subscribe(onClosed);
      },
    ).catch(() => {
      this.roomFormState.set('idle');
      if (!destroyRef?.destroyed) {
        this.toast.show("Couldn't open the room form. Try again.");
      }
    });
  }

  private resolveDefaults(
    preferredTargetLanguage?: string | null,
    suggestedTopic?: string | null,
  ): StartRoomDialogData['defaults'] {
    const saved = this.storage.getJson<SavedRoomPrefs | null>(
      'local',
      LAST_ROOM_PREFS_STORAGE_KEY,
      (v): v is SavedRoomPrefs | null => v === null || isSavedRoomPrefs(v),
      null,
    );
    const userId = this.identity.userId();
    const savedTitle = userId ? this.readSavedRoomTitle(userId) : null;
    const me = this.identity.me();
    const profileLearn = normalizeCatalogCode(
      me?.learningLanguages[0]?.languageCode,
    );
    const profileNative = normalizeCatalogCode(me?.nativeLanguage);
    const preferredTarget = normalizeCatalogCode(preferredTargetLanguage);
    const nativeCandidate = saved?.nativeLanguage ?? profileNative ?? 'en';
    const targetLanguage =
      preferredTarget ??
      saved?.targetLanguage ??
      profileLearn ??
      (nativeCandidate === 'es' ? 'en' : 'es');
    const nativeLanguage =
      nativeCandidate === targetLanguage
        ? targetLanguage === 'en'
          ? 'es'
          : 'en'
        : nativeCandidate;
    const prompt = suggestedTopic?.trim();
    return {
      ...(prompt
        ? { title: prompt.slice(0, 80), topic: prompt.slice(0, 255) }
        : savedTitle
          ? { title: savedTitle }
          : {}),
      targetLanguage,
      nativeLanguage,
      maxStageSeats: saved?.maxStageSeats ?? 8,
    };
  }

  private async submitRoom(
    config: CreateVoiceRoomPayload,
    destroyRef?: DestroyRef,
  ): Promise<string | null> {
    if (this.creatingRoom || destroyRef?.destroyed) return null;
    this.creatingRoom = true;
    const userId = this.identity.userId();
    try {
      const session = await firstValueFrom(this.roomsApi.createRoom(config));
      this.creatingRoom = false;
      if (userId) this.saveLastRoomTitle(userId, session.room.title);
      this.storage.setJson('local', LAST_ROOM_PREFS_STORAGE_KEY, {
        targetLanguage: config.targetLanguage,
        nativeLanguage: config.nativeLanguage,
        maxStageSeats: config.maxStageSeats ?? 8,
      } satisfies SavedRoomPrefs);
      const reusedExisting = session.room.title !== config.title;
      // A reused room is not a new creation: the backend returned the room
      // the user already had open instead of creating one.
      if (!reusedExisting) {
        const learning = this.identity.me()?.learningLanguages ?? [];
        const base = (code: string): string =>
          code.split('-')[0]?.toLowerCase() ?? '';
        this.analytics.sendEvent('room_created', {
          language: config.targetLanguage,
          native_language: config.nativeLanguage,
          target_language: config.targetLanguage,
          matches_target: learning.some(
            (entry) => base(entry.languageCode) === base(config.targetLanguage),
          )
            ? 'true'
            : 'false',
        });
      }
      const navigated = await this.router.navigate(['/room', session.room.id]);
      if (navigated && reusedExisting && !destroyRef?.destroyed) {
        this.toast.show('You already have a room open — taking you there.');
      }
      return null;
    } catch (err: unknown) {
      this.creatingRoom = false;
      return errorMessage(err, "Couldn't start the room.");
    }
  }

  private readSavedRoomTitle(userId: string): string | null {
    const key = `${LAST_ROOM_TITLE_STORAGE_PREFIX}${userId}`;
    const saved = this.storage.getString('local', key);
    if (saved === null) return null;
    const title = saved.trim();
    return title.length > 0 && title.length <= 80 ? title : null;
  }

  private saveLastRoomTitle(userId: string, value: string): void {
    const title = value.trim();
    if (title.length === 0 || title.length > 80) return;
    const key = `${LAST_ROOM_TITLE_STORAGE_PREFIX}${userId}`;
    if (this.storage.getString('local', key) !== title) {
      this.storage.setString('local', key, title);
    }
  }
}
