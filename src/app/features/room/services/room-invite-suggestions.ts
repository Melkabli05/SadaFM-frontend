import { Injectable, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { map, of, switchMap } from 'rxjs';
import type { UserSummaryResponse } from '../../../core/auth/auth.models';
import { UsersApi } from '../../../core/auth/users-api';
import { VoiceRoomApi } from '../data-access/voice-room-api';

const FRESH_FOR_MS = 20_000;
const SUGGESTION_PAGE_SIZE = 30;

interface InviteScope {
  readonly roomId: string;
  readonly accountId: string;
}

/** Owned by the room page, so the completed snapshot and any in-flight check survive dialog closure. */
@Injectable()
export class RoomInviteSuggestions {
  private readonly users = inject(UsersApi);
  private readonly rooms = inject(VoiceRoomApi);
  private readonly scope = signal<InviteScope | undefined>(undefined);
  private readonly snapshot = rxResource({
    params: this.scope,
    stream: ({ params: { accountId, roomId } }) =>
      this.users.followingPage(accountId, SUGGESTION_PAGE_SIZE).pipe(
        switchMap((page) => {
          const candidates = new Map(
            (Array.isArray(page) ? page : page.content)
              .filter((person) => person.id !== accountId)
              .map((person) => [person.id, person] as const),
          );
          return (
            candidates.size
              ? this.rooms.roomInviteCandidates(roomId, [...candidates.keys()])
              : of<readonly string[]>([])
          ).pipe(
            map((ids) => {
              const eligible = new Set(ids);
              return {
                people: [...candidates.values()].filter(({ id }) => eligible.has(id)),
                checkedAt: Date.now(),
              };
            }),
          );
        }),
      ),
  });

  readonly loading = this.snapshot.isLoading;
  readonly error = this.snapshot.error;

  matches(roomId: string, accountId: string): boolean {
    const scope = this.scope();
    return scope?.roomId === roomId && scope.accountId === accountId;
  }

  people(): readonly UserSummaryResponse[] | undefined {
    return this.snapshot.hasValue() ? this.snapshot.value().people : undefined;
  }

  open(roomId: string, accountId: string): void {
    if (!accountId || !roomId) return;
    if (!this.matches(roomId, accountId)) {
      this.scope.set({ roomId, accountId });
      return;
    }
    this.refresh();
  }

  refresh(force = false): void {
    if (!this.scope() || this.loading()) return;
    const checkedAt = this.snapshot.hasValue() ? this.snapshot.value().checkedAt : 0;
    if (force || Date.now() - checkedAt >= FRESH_FOR_MS) this.snapshot.reload();
  }

  clearIfOutside(roomId: string, accountId: string): void {
    if (!this.matches(roomId, accountId)) this.scope.set(undefined);
  }

  removeIneligible(id: string): void {
    if (!this.snapshot.hasValue()) return;
    this.snapshot.update(
      (snapshot) =>
        snapshot && {
          ...snapshot,
          people: snapshot.people.filter((person) => person.id !== id),
        },
    );
  }
}
