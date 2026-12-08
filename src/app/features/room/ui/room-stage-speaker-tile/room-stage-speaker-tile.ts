import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { MatRippleModule } from '@angular/material/core';
import { MatIconModule } from '@angular/material/icon';
import { type MatMenu, MatMenuModule } from '@angular/material/menu';
import { NativeActionMenuTrigger } from '../../../../core/native/native-action-menu-trigger';
import type { NativeActionMenuGroup } from '../../../../core/native/native-action-menu';
import { AnimatedEmoji } from '../../../../shared/ui/animated-emoji/animated-emoji';
import type { MicroMicIntent, RoomSpeaker } from '../../models/live-room.model';
import { microMicIntentLabel } from '../../utils/room-engagement-suggestions';

@Component({
  selector: 'app-room-stage-speaker-tile',
  imports: [
    AnimatedEmoji,
    MatIconModule,
    MatMenuModule,
    MatRippleModule,
    NativeActionMenuTrigger,
    NgTemplateOutlet,
  ],
  styles: `
    :host {
      display: contents;
    }

    .speaker-tile.is-reconnecting .speaker-avatar {
      opacity: 0.65;
    }
  `,
  template: `
    @let sp = speaker();
    <ng-template #tileContent>
      <span class="speaker-avatar-shell">
        <span class="speaker-avatar" [class]="sp.chipClass" matRipple>
          @if (sp.avatarUrl; as url) {
            <img
              [src]="url"
              alt=""
              referrerpolicy="no-referrer"
              width="100%"
              height="100%"
              style="object-fit: cover; border-radius: inherit"
            />
          } @else {
            {{ sp.initial }}
          }
        </span>

        @if (sp.role === 'host') {
          <span class="speaker-badge speaker-badge-host" aria-hidden="true" title="Host">
            <mat-icon>star</mat-icon>
          </span>
        }

        @if (reactionEmoji(); as speakerEmoji) {
          <span class="speaker-badge speaker-badge-reaction" aria-hidden="true">
            <app-animated-emoji [emoji]="speakerEmoji" [active]="true" [size]="18" />
          </span>
        }

        @if (sp.reconnecting) {
          <span
            class="speaker-badge speaker-badge-mic is-reconnecting"
            title="Reconnecting"
            aria-hidden="true"
          >
            <mat-icon>sync</mat-icon>
          </span>
        } @else if (sp.muted) {
          <span
            class="speaker-badge speaker-badge-mic is-muted"
            [class.is-host-muted]="isHostMuted()"
            [class.is-turn-muted]="isTurnMuted()"
            [attr.id]="sp.isYou ? 'hostMicBadge' : null"
            [title]="
              isHostMuted()
                ? 'Muted by host'
                : isTurnMuted()
                  ? 'Mic locked until your turn'
                  : 'Muted'
            "
            aria-hidden="true"
          >
            <mat-icon>mic_off</mat-icon>
          </span>
        } @else if (sp.speaking) {
          <span class="speaker-badge speaker-badge-wave" aria-hidden="true">
            <span class="wave-bar"></span>
            <span class="wave-bar"></span>
            <span class="wave-bar"></span>
          </span>
        } @else if (sp.isYou) {
          <span class="speaker-badge speaker-badge-mic" id="hostMicBadge" aria-hidden="true">
            <mat-icon>mic</mat-icon>
          </span>
        }
      </span>

      <span class="speaker-name-row">
        <span class="speaker-name">{{ sp.name }}</span>
        @if (roleLabel(); as label) {
          <span
            class="speaker-role-tag"
            [class.is-host]="sp.role === 'host' && !sp.reconnecting"
            [class.is-micro-mic]="sp.seatMode === 'MICRO_MIC' && !sp.reconnecting"
          >
            {{ label }}
          </span>
        }
        @if (isTurnActive() && !sp.reconnecting) {
          <span class="speaker-turn-cue is-active">Spotlight</span>
        } @else if (isTurnNext() && !sp.reconnecting) {
          <span class="speaker-turn-cue is-next">Next up</span>
        }
      </span>
    </ng-template>

    @if (menu(); as activeMenu) {
      <button
        type="button"
        class="speaker-tile"
        [class.is-speaking]="sp.speaking && !sp.muted && !sp.reconnecting"
        [class.is-muted]="sp.muted"
        [class.is-reconnecting]="sp.reconnecting"
        [class.is-host]="sp.role === 'host'"
        [class.is-possible-echo]="possibleEcho()"
        [class.is-turn-active]="isTurnActive() && !sp.reconnecting"
        [class.is-turn-next]="isTurnNext() && !isTurnActive() && !sp.reconnecting"
        [attr.data-speaker-id]="sp.id"
        [attr.data-possible-echo]="possibleEcho() ? 'true' : null"
        [attr.aria-label]="ariaLabel()"
        [matMenuTriggerFor]="activeMenu"
        [matMenuTriggerData]="{ speaker: sp }"
        [appNativeActionMenu]="nativeMenuGroups()"
        [nativeActionMenuLabel]="sp.name + ' actions'"
        (nativeActionMenuSelect)="nativeMenuSelect.emit({ action: $event, speaker: sp })"
      >
        <ng-container [ngTemplateOutlet]="tileContent" />
      </button>
    } @else {
      <button
        type="button"
        class="speaker-tile"
        [class.is-speaking]="sp.speaking && !sp.muted && !sp.reconnecting"
        [class.is-muted]="sp.muted"
        [class.is-reconnecting]="sp.reconnecting"
        [class.is-host]="sp.role === 'host'"
        [class.is-possible-echo]="possibleEcho()"
        [class.is-turn-active]="isTurnActive() && !sp.reconnecting"
        [class.is-turn-next]="isTurnNext() && !isTurnActive() && !sp.reconnecting"
        [attr.data-speaker-id]="sp.id"
        [attr.data-possible-echo]="possibleEcho() ? 'true' : null"
        [attr.aria-label]="ariaLabel()"
        (click)="selectProfile.emit(sp)"
      >
        <ng-container [ngTemplateOutlet]="tileContent" />
      </button>
    }
  `,
})
export class RoomStageSpeakerTile {
  readonly speaker = input.required<RoomSpeaker>();
  readonly reactionEmoji = input<string | undefined>(undefined);
  readonly possibleEcho = input(false);
  readonly isTurnActive = input(false);
  readonly isTurnNext = input(false);
  readonly microMicIntent = input<MicroMicIntent | null>(null);
  readonly menu = input<MatMenu | null>(null);
  readonly nativeMenuGroups = input<readonly NativeActionMenuGroup[]>([]);

  readonly selectProfile = output<RoomSpeaker>();
  readonly nativeMenuSelect = output<{ action: string; speaker: RoomSpeaker }>();

  readonly isHostMuted = computed(() => {
    const sp = this.speaker();
    return sp.muted && sp.muteReason === 'host';
  });
  readonly isTurnMuted = computed(() => {
    const sp = this.speaker();
    return sp.muted && sp.muteReason === 'turn';
  });

  readonly roleLabel = computed(() => {
    const sp = this.speaker();
    if (sp.reconnecting) return 'Reconnecting…';
    if (sp.role === 'host') return 'Host';
    if (sp.seatMode === 'MICRO_MIC') {
      const intentText = this.microMicIntent() ? microMicIntentLabel(this.microMicIntent()) : '';
      if (intentText) {
        return sp.isYou ? `You · 30s · ${intentText}` : `30s · ${intentText}`;
      }
      return sp.isYou ? 'You · 30s' : '30s mic';
    }
    return sp.isYou ? 'You' : '';
  });

  readonly ariaLabel = computed(() => {
    const sp = this.speaker();
    const role =
      sp.role === 'host'
        ? 'Host'
        : sp.seatMode === 'MICRO_MIC'
          ? '30-second Micro-Mic speaker'
          : 'Speaker';
    const turnNote = this.isTurnActive()
      ? ', in the spotlight'
      : this.isTurnNext()
        ? ', up next'
        : '';
    const state = sp.reconnecting
      ? 'reconnecting'
      : this.isHostMuted()
        ? 'muted by host'
        : this.isTurnMuted()
          ? 'mic locked until turn'
          : sp.muted
            ? 'muted'
            : sp.speaking
              ? 'speaking'
              : 'mic on';
    const actionLabel = this.menu() ? 'Speaker options' : 'View profile';
    return `${sp.name}, ${role}, ${state}${turnNote}. ${actionLabel}`;
  });
}
