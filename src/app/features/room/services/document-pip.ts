import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  effect,
  inject,
  Injector,
  PLATFORM_ID,
  Service,
  type Signal,
  signal,
} from '@angular/core';
import type { BackendReaction } from '../../../shared/models/voice-room.model';
import type { RoomSpeakerRole } from '../models/live-room.model';
import type { AudioSessionState } from '../models/livekit.model';

export interface MiniPlayerSpeaker {
  readonly id: string;
  readonly name: string;
  readonly initial: string;
  readonly avatarUrl?: string | null;
  readonly chipClass: string;
  readonly role: RoomSpeakerRole;
  readonly muted: boolean;
  readonly speaking: boolean;
}

export interface MiniPlayerChatPeek {
  readonly id: string;
  readonly author: string;
  readonly text: string;
}

export interface MiniPlayerViewState {
  readonly roomTitle: string;
  readonly language: string;
  readonly participantCount: number;
  readonly speakers: readonly MiniPlayerSpeaker[];
  readonly activeSpeakers: readonly string[];
  readonly isHost: boolean;
  readonly canModerate: boolean;
  readonly handCount: number;
  readonly latestMessage: MiniPlayerChatPeek | null;
  readonly canUseMic: boolean;
  readonly muted: boolean;
  readonly mutedByHost: boolean;
  readonly canRaiseHand: boolean;
  readonly handRaised: boolean;
  readonly deafened: boolean;
  readonly audioSessionState: AudioSessionState;
  readonly isDark: boolean;
}

export interface MiniPlayerActions {
  readonly onOpenRoom?: () => void;
  readonly onToggleMute: () => void;
  readonly onToggleHand: () => void;
  readonly onToggleDeafened: () => void;
  readonly onSendReaction: (reaction: BackendReaction) => void;
  readonly onResumeAudio: () => void;
  readonly onEndRoom?: () => void;
  readonly onLeaveRoom: () => void;
}

interface QuickReactionOption {
  readonly code: BackendReaction;
  readonly emoji: string;
  readonly label: string;
}

const QUICK_REACTIONS: readonly QuickReactionOption[] = [
  { code: 'CLAP', emoji: '👏', label: 'Applause' },
  { code: 'HEART', emoji: '❤️', label: 'Heart' },
  { code: 'FIRE', emoji: '🔥', label: 'Fire' },
  { code: 'THUMBS_UP', emoji: '👍', label: 'Thumbs up' },
  { code: 'LAUGH', emoji: '😂', label: 'Laugh' },
];

const MAX_STAGE_AVATARS = 5;
const SVG_NS = 'http://www.w3.org/2000/svg';
const MATERIAL_THEME_TOKENS = [
  '--mat-sys-surface',
  '--mat-sys-surface-container-low',
  '--mat-sys-surface-container-high',
  '--mat-sys-surface-container-highest',
  '--mat-sys-outline',
  '--mat-sys-outline-variant',
  '--mat-sys-on-surface',
  '--mat-sys-on-surface-variant',
  '--mat-sys-primary-container',
  '--mat-sys-on-primary-container',
  '--mat-sys-secondary-container',
  '--mat-sys-on-secondary-container',
  '--mat-sys-tertiary',
  '--mat-sys-on-tertiary',
  '--mat-sys-tertiary-container',
  '--mat-sys-on-tertiary-container',
  '--mat-sys-error',
  '--mat-sys-error-container',
  '--mat-sys-on-error-container',
  '--positive',
  '--on-positive',
  '--positive-container',
  '--on-positive-container',
  '--mat-sys-body-medium-size',
  '--mat-sys-label-large-size',
  '--mat-sys-title-medium-size',
] as const;

function createSvgIcon(doc: Document, paths: readonly string[], size = 18): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const path = doc.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

const ICONS = {
  mic: [
    'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z',
    'M19 10v2a7 7 0 0 1-14 0v-2',
    'M12 19v3',
  ],
  micOff: [
    'm2 2 20 20',
    'M18.89 13.23A7.12 7.12 0 0 0 19 12v-2',
    'M5 10v2a7 7 0 0 0 12 5',
    'M15 9.34V5a3 3 0 0 0-5.68-1.33',
    'M9 9v3a3 3 0 0 0 5.12 2.12',
    'M12 19v3',
  ],
  hand: [
    'M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2',
    'M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2',
    'M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8',
    'M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15',
  ],
  headphones: [
    'M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3',
  ],
  volumeOff: ['M11 5 6 9H2v6h4l5 4V5Z', 'm22 9-6 6', 'm16 9 6 6'],
  smile: [
    'M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Z',
    'M8 14s1.5 2 4 2 4-2 4-2',
    'M9 9h.01',
    'M15 9h.01',
  ],
  power: ['M12 2v10', 'M18.4 6.6a9 9 0 1 1-12.77.04'],
  logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'm16 17 5-5-5-5', 'M21 12H9'],
  openRoom: [
    'M15 3h6v6',
    'M10 14 21 3',
    'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
  ],
} as const;

interface SpeakerNodeRefs {
  readonly root: HTMLDivElement;
  readonly avatar: HTMLDivElement;
  readonly badge: HTMLSpanElement;
  readonly eq: HTMLSpanElement;
  readonly srState: HTMLSpanElement;
  readonly avatarUrl: string;
}

interface MiniPlayerRenderState {
  lastMicIconMuted: boolean | null;
  lastDeafenIconState: boolean | null;
  lastExitHostState: boolean | null;
}

@Service()
export class DocumentPipService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  private readonly isOpenState = signal(false);
  readonly isOpen = this.isOpenState.asReadonly();

  private pipWindow: Window | null = null;
  private stopSyncEffect: (() => void) | null = null;
  private burstTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.close());
  }

  get supported(): boolean {
    if (!isPlatformBrowser(this.platformId)) return false;
    const win = this.document.defaultView;
    return Boolean(
      win?.documentPictureInPicture &&
      typeof win.documentPictureInPicture.requestWindow === 'function',
    );
  }

  async open(state: Signal<MiniPlayerViewState>, actions: MiniPlayerActions): Promise<boolean> {
    if (!this.supported) return false;
    const hostWin = this.document.defaultView;
    const pipApi = hostWin?.documentPictureInPicture;
    if (!hostWin || !pipApi) return false;

    if (this.pipWindow && !this.pipWindow.closed) {
      this.pipWindow.focus();
      return true;
    }

    try {
      const pipWin = await pipApi.requestWindow({
        width: 360,
        height: 232,
      });
      this.pipWindow = pipWin;
      this.isOpenState.set(true);

      const refs = this.buildMiniPlayerDom(pipWin, hostWin, actions);
      this.bindSyncEffect(pipWin, hostWin, state, refs);

      pipWin.addEventListener(
        'pagehide',
        () => {
          this.cleanupWindowState();
        },
        { once: true },
      );
      return true;
    } catch {
      this.cleanupWindowState();
      return false;
    }
  }

  close(): void {
    const win = this.pipWindow;
    this.cleanupWindowState();
    if (win && !win.closed) {
      try {
        win.close();
      } catch {
        /* Ignore close errors on already-closed PiP window. */
      }
    }
  }

  private cleanupWindowState(): void {
    if (this.burstTimer !== null) {
      clearTimeout(this.burstTimer);
      this.burstTimer = null;
    }
    this.stopSyncEffect?.();
    this.stopSyncEffect = null;
    this.pipWindow = null;
    this.isOpenState.set(false);
  }

  private buildMiniPlayerDom(pipWin: Window, hostWin: Window, actions: MiniPlayerActions) {
    const doc = pipWin.document;
    doc.title = 'SadaFM Mini Controls';
    doc.documentElement.lang = hostWin.document.documentElement.lang || 'en';
    doc.documentElement.dir = hostWin.document.documentElement.dir || 'ltr';

    const style = doc.createElement('style');
    style.textContent = `
      :root {
        color-scheme: light;
        --pip-bg: var(--mat-sys-surface, #ffffff);
        --pip-surface: var(--mat-sys-surface-container-low, #f0f4f9);
        --pip-surface-high: var(--mat-sys-surface-container-high, #dce7ef);
        --pip-outline: var(--mat-sys-outline, #70818E);
        --pip-outline-variant: var(--mat-sys-outline-variant, #b8c9d5);
        --pip-border: var(--pip-outline);
        --pip-surface-low: var(--pip-surface-high);
        --pip-text: var(--mat-sys-on-surface, #18242E);
        --pip-muted: var(--mat-sys-on-surface-variant, #435766);
        --pip-primary: var(--mat-sys-primary-container, #b8ecfc);
        --pip-on-primary: var(--mat-sys-on-primary-container, #003547);
        --pip-danger: var(--mat-sys-error-container, #ffdad6);
        --pip-on-danger: var(--mat-sys-on-error-container, #410002);
        --pip-error: var(--mat-sys-error, #ba1a1a);
        --pip-live: var(--positive, #176b43);
        --pip-on-live: var(--on-positive, #ffffff);
        --pip-live-soft: var(--positive-container, #d5f3e2);
        --pip-on-live-soft: var(--on-positive-container, #124a31);
        --pip-secondary: var(--mat-sys-secondary-container, #ffdbe4);
        --pip-on-secondary: var(--mat-sys-on-secondary-container, #5E2338);
        --pip-hand-bg: var(--pip-primary);
        --pip-hand-ink: var(--pip-on-primary);
        --pip-warn: var(--pip-surface-high);
        --pip-on-warn: var(--pip-text);
        --pip-danger-outline: var(--pip-error);
        --avatar-tone-aqua-bg: var(--mat-sys-primary-container, #b8ecfc);
        --avatar-tone-aqua-ink: var(--mat-sys-on-primary-container, #003547);
        --avatar-tone-positive-bg: var(--positive-container, #d5f3e2);
        --avatar-tone-positive-ink: var(--on-positive-container, #124a31);
        --avatar-tone-coral-bg: var(--mat-sys-secondary-container, #ffdbe4);
        --avatar-tone-coral-ink: var(--mat-sys-on-secondary-container, #5E2338);
        --avatar-tone-lavender-bg: var(--mat-sys-tertiary-container, #e4e2ff);
        --avatar-tone-lavender-ink: var(--mat-sys-on-tertiary-container, #28265f);
        --avatar-tone-neutral-bg: var(--mat-sys-surface-container-low, #f0f4f9);
        --avatar-tone-neutral-ink: var(--mat-sys-on-surface, #18242E);
        --avatar-tone-neutral-strong-bg: var(--mat-sys-surface-container-highest, #d3e1eb);
        --avatar-tone-neutral-strong-ink: var(--mat-sys-on-surface, #18242E);
        --pip-font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans Arabic", sans-serif;
        --pip-font-label: var(--mat-sys-label-large-size, 14px);
        --pip-font-body: var(--mat-sys-body-medium-size, 14px);
        --pip-font-title: var(--mat-sys-title-medium-size, 20px);
        --pip-radius-card: 26px;
        --pip-radius-control: 16px;
      }
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        height: 100%;
        font-family: var(--pip-font-family);
        background: var(--pip-bg);
        color: var(--pip-text);
        overflow: hidden;
      }
      .pip-shell {
        position: relative;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        height: 100%;
        padding: 8px 10px 10px;
        gap: 8px;
      }
      .pip-card {
        flex: 1 1 auto;
        min-height: 0;
        background: var(--pip-surface);
        border: 1px solid color-mix(in srgb, var(--pip-outline-variant) 52%, transparent);
        border-radius: var(--pip-radius-card);
        padding: 12px 14px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 8px;
      }
      .pip-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        min-width: 0;
      }
      .pip-meta-left {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        flex: 1;
      }
      .pip-live {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: var(--pip-font-label);
        font-weight: 600;
        color: var(--pip-on-live-soft);
        letter-spacing: 0.02em;
        background: var(--pip-live-soft);
        border-radius: 999px;
        padding: 5px 9px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .pip-dot {
        width: 7px;
        height: 7px;
        border-radius: 999px;
        background: currentColor;
        flex: 0 0 auto;
        /* Static live dot: no looping pulse. */
      }
      .pip-hands-pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        border: 0;
        border-radius: 999px;
        padding: 2px 8px;
        background: var(--pip-hand-bg);
        color: var(--pip-hand-ink);
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        flex: 0 0 auto;
        min-height: 48px;
        min-width: 48px;
        justify-content: center;
      }
      .pip-hands-pill[hidden] { display: none; }
      .pip-focus-btn {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        border: 0;
        background: var(--pip-primary);
        color: var(--pip-on-primary);
        border-radius: var(--pip-radius-control);
        min-height: 48px;
        padding: 0 12px;
        font: inherit;
        font-size: var(--pip-font-label);
        font-weight: 600;
        cursor: pointer;
        flex: 0 0 auto;
      }
      .pip-focus-btn:hover { filter: brightness(0.96); }
      .pip-title {
        margin: 0;
        font-size: var(--pip-font-title);
        font-weight: 700;
        line-height: 1.25;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .pip-stage-row {
        display: flex;
        align-items: center;
        gap: 10px;
        min-height: 38px;
        min-width: 0;
      }
      .pip-avatars {
        display: flex;
        align-items: center;
        gap: 6px;
        flex: 0 0 auto;
      }
      .pip-speaker {
        position: relative;
        width: 34px;
        height: 34px;
        flex: 0 0 auto;
      }
      .pip-avatar {
        width: 34px;
        height: 34px;
        border-radius: 999px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 13px;
        font-weight: 600;
        overflow: hidden;
        border: 2px solid transparent;
        background: var(--avatar-tone-aqua-bg);
        color: var(--avatar-tone-aqua-ink);
        transition: border-color 160ms ease, box-shadow 160ms ease, transform 160ms ease;
      }
      .pip-avatar.avatar-chip-blue { background: var(--avatar-tone-aqua-bg); color: var(--avatar-tone-aqua-ink); }
      .pip-avatar.avatar-chip-green { background: var(--avatar-tone-positive-bg); color: var(--avatar-tone-positive-ink); }
      .pip-avatar.avatar-chip-red { background: var(--avatar-tone-coral-bg); color: var(--avatar-tone-coral-ink); }
      .pip-avatar.avatar-chip-lav { background: var(--avatar-tone-lavender-bg); color: var(--avatar-tone-lavender-ink); }
      .pip-avatar.avatar-chip-warm { background: var(--avatar-tone-neutral-bg); color: var(--avatar-tone-neutral-ink); }
      .pip-avatar.avatar-chip-purple { background: var(--avatar-tone-neutral-strong-bg); color: var(--avatar-tone-neutral-strong-ink); }
      .pip-avatar.is-host { border-color: var(--pip-outline); }
      .pip-speaker.is-speaking .pip-avatar {
        border-color: var(--pip-live);
        box-shadow: 0 0 0 3px color-mix(in srgb, var(--pip-live) 24%, transparent);
      }
      .pip-avatar img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
      .pip-eq {
        position: absolute;
        inset-inline-end: -2px;
        inset-block-end: -2px;
        display: none;
        align-items: flex-end;
        justify-content: center;
        gap: 1.5px;
        width: 15px;
        height: 15px;
        padding: 3px;
        border-radius: 999px;
        background: var(--pip-live);
        border: 1.5px solid var(--pip-surface);
      }
      .pip-speaker.is-speaking .pip-eq { display: flex; }
      .pip-eq i {
        display: block;
        width: 2px;
        height: 6px;
        border-radius: 1px;
        background: var(--pip-on-live);
      }
      .pip-eq i:nth-child(1) { height: 4px; }
      .pip-eq i:nth-child(2) { height: 8px; }
      .pip-eq i:nth-child(3) { height: 5px; }
      .pip-mute-badge {
        position: absolute;
        inset-inline-end: -2px;
        inset-block-end: -2px;
        display: none;
        align-items: center;
        justify-content: center;
        width: 15px;
        height: 15px;
        border-radius: 999px;
        background: var(--pip-surface-high);
        color: var(--pip-muted);
        border: 1px solid var(--pip-outline-variant);
      }
      .pip-speaker.is-muted:not(.is-speaking) .pip-mute-badge { display: flex; }
      .pip-overflow {
        min-width: 26px;
        height: 26px;
        padding: 0 6px;
        border-radius: 999px;
        background: var(--pip-surface-high);
        border: 0;
        color: var(--pip-muted);
        font-size: 13px;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .pip-overflow[hidden] { display: none; }
      .pip-activity {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
        flex: 1;
      }
      .pip-sub {
        margin: 0;
        font-size: 13px;
        font-weight: 500;
        color: var(--pip-text);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .pip-sub.is-quiet {
        color: var(--pip-muted);
        font-weight: 400;
      }
      .pip-chat-peek {
        margin: 0;
        font-size: 13px;
        color: var(--pip-muted);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .pip-chat-peek[hidden] { display: none; }
      .pip-status {
        display: none;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 5px 9px;
        border-radius: 10px;
        background: var(--pip-warn);
        color: var(--pip-on-warn);
        font-size: 13px;
        font-weight: 500;
      }
      .pip-status.is-visible { display: flex; }
      .pip-status-btn {
        border: 0;
        border-radius: 999px;
        min-height: 48px;
        min-width: 48px;
        padding: 3px 12px;
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        background: color-mix(in srgb, var(--pip-bg) 80%, transparent);
        color: var(--pip-text);
        cursor: pointer;
      }
      .pip-reaction-tray {
        position: absolute;
        inset-inline: 12px;
        inset-block-end: 58px;
        display: none;
        align-items: center;
        justify-content: space-around;
        gap: 4px;
        padding: 6px 8px;
        border-radius: 999px;
        background: var(--pip-surface);
        border: 1px solid var(--pip-border);
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.16);
        z-index: 4;
      }
      .pip-reaction-tray.is-open { display: flex; }
      .pip-react-choice {
        border: 0;
        background: transparent;
        width: 48px;
        height: 48px;
        border-radius: 999px;
        font-size: 18px;
        line-height: 1;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: transform 120ms ease, background-color 120ms ease;
      }
      .pip-react-choice:hover {
        background: var(--pip-surface-low);
        transform: scale(1.14);
      }
      .pip-actions {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex: 0 0 auto;
      }
      .pip-actions-left {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }
      .pip-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        min-height: 48px;
        padding: 0 13px;
        border-radius: var(--pip-radius-control);
        border: 0;
        background: var(--pip-surface-high);
        color: var(--pip-text);
        font: inherit;
        font-size: var(--pip-font-label);
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        transition: transform 120ms ease, background-color 140ms ease, border-color 140ms ease;
      }
      .pip-btn:active { transform: scale(0.96); }
      .pip-btn.is-icon {
        width: 48px;
        height: 48px;
        padding: 0;
        border-radius: 50%;
        flex: 0 0 auto;
      }
      .pip-btn.is-primary {
        background: var(--pip-primary);
        color: var(--pip-on-primary);
        border-color: transparent;
      }
      .pip-btn.is-danger {
        background: var(--pip-danger);
        color: var(--pip-on-danger);
        border-color: transparent;
      }
      .pip-btn.is-danger-outline {
        background: color-mix(in srgb, var(--pip-danger) 62%, var(--pip-bg));
        color: var(--pip-error);
        border-color: transparent;
      }
      .pip-btn[hidden] { display: none; }
      .pip-btn:disabled { opacity: 0.55; cursor: not-allowed; }
      .pip-react-burst {
        font-size: 16px;
        line-height: 1;
      }
      .pip-sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
      button:focus-visible {
        outline: 2px solid var(--pip-text);
        outline-offset: 2px;
      }
      @media (prefers-reduced-motion: reduce) {
        .pip-btn, .pip-avatar, .pip-react-choice { transition: none !important; }
        .pip-btn:active, .pip-react-choice:hover { transform: none !important; }
      }
      @media (forced-colors: active) {
        .pip-card, .pip-reaction-tray { border: 1px solid CanvasText; }
        .pip-btn, .pip-focus-btn, .pip-hands-pill, .pip-status-btn, .pip-react-choice {
          border: 1px solid ButtonText;
          forced-color-adjust: none;
          background: ButtonFace;
          color: ButtonText;
        }
        .pip-btn[aria-pressed='true'] {
          background: Highlight;
          color: HighlightText;
        }
        button:focus-visible { outline: 2px solid Highlight; }
        .pip-speaker.is-speaking .pip-avatar { border-color: Highlight; box-shadow: none; }
        .pip-dot, .pip-eq { background: Highlight; }
      }
    `;
    doc.head.append(style);

    const shell = doc.createElement('div');
    shell.className = 'pip-shell';

    const card = doc.createElement('div');
    card.className = 'pip-card';

    const head = doc.createElement('div');
    head.className = 'pip-head';

    const metaLeft = doc.createElement('div');
    metaLeft.className = 'pip-meta-left';

    const live = doc.createElement('span');
    live.className = 'pip-live';
    const dot = doc.createElement('span');
    dot.className = 'pip-dot';
    const langText = doc.createElement('span');
    live.append(dot, langText);

    const handsPill = doc.createElement('button');
    handsPill.type = 'button';
    handsPill.className = 'pip-hands-pill';
    handsPill.hidden = true;
    handsPill.title = 'Review raised hands in room';
    handsPill.addEventListener('click', () => hostWin.focus());

    metaLeft.append(live, handsPill);

    const focusBtn = doc.createElement('button');
    focusBtn.type = 'button';
    focusBtn.className = 'pip-focus-btn';
    const focusLabel = doc.createElement('span');
    focusLabel.textContent = 'Open';
    focusBtn.title = 'Open room';
    focusBtn.setAttribute('aria-label', 'Open room');
    focusBtn.append(createSvgIcon(doc, ICONS.openRoom, 16), focusLabel);
    focusBtn.addEventListener('click', () => {
      hostWin.focus();
      this.close();
      actions.onOpenRoom?.();
    });
    head.append(metaLeft, focusBtn);

    const title = doc.createElement('h1');
    title.className = 'pip-title';
    title.setAttribute('dir', 'auto');

    const stageRow = doc.createElement('div');
    stageRow.className = 'pip-stage-row';

    const avatarsWrap = doc.createElement('div');
    avatarsWrap.className = 'pip-avatars';

    const overflowBadge = doc.createElement('span');
    overflowBadge.className = 'pip-overflow';
    overflowBadge.hidden = true;

    const activityWrap = doc.createElement('div');
    activityWrap.className = 'pip-activity';

    const speakerLine = doc.createElement('p');
    speakerLine.className = 'pip-sub';
    speakerLine.setAttribute('dir', 'auto');

    const chatPeek = doc.createElement('p');
    chatPeek.className = 'pip-chat-peek';
    chatPeek.setAttribute('dir', 'auto');
    chatPeek.hidden = true;

    activityWrap.append(speakerLine, chatPeek);
    stageRow.append(avatarsWrap, overflowBadge, activityWrap);

    const statusBar = doc.createElement('div');
    statusBar.className = 'pip-status';
    const statusText = doc.createElement('span');
    statusText.setAttribute('role', 'status');
    const resumeBtn = doc.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.className = 'pip-status-btn';
    resumeBtn.textContent = 'Resume';
    resumeBtn.addEventListener('click', () => actions.onResumeAudio());
    statusBar.append(statusText, resumeBtn);

    card.append(head, title, stageRow, statusBar);

    const reactionTray = doc.createElement('div');
    reactionTray.className = 'pip-reaction-tray';
    reactionTray.id = 'pipReactionTray';
    reactionTray.setAttribute('role', 'group');
    reactionTray.setAttribute('aria-label', 'Quick reactions');

    const actionRow = doc.createElement('div');
    actionRow.className = 'pip-actions';

    const actionsLeft = doc.createElement('div');
    actionsLeft.className = 'pip-actions-left';

    const micBtn = doc.createElement('button');
    micBtn.type = 'button';
    micBtn.className = 'pip-btn';
    const micIconSlot = doc.createElement('span');
    micIconSlot.style.display = 'inline-flex';
    const micLabel = doc.createElement('span');
    micBtn.append(micIconSlot, micLabel);
    micBtn.addEventListener('click', () => actions.onToggleMute());

    const handBtn = doc.createElement('button');
    handBtn.type = 'button';
    handBtn.className = 'pip-btn';
    const handLabel = doc.createElement('span');
    handBtn.append(createSvgIcon(doc, ICONS.hand, 16), handLabel);
    handBtn.addEventListener('click', () => actions.onToggleHand());

    const deafenBtn = doc.createElement('button');
    deafenBtn.type = 'button';
    deafenBtn.className = 'pip-btn is-icon';
    deafenBtn.addEventListener('click', () => actions.onToggleDeafened());

    const reactBtn = doc.createElement('button');
    reactBtn.type = 'button';
    reactBtn.className = 'pip-btn is-icon';
    reactBtn.setAttribute('aria-label', 'Send reaction');
    reactBtn.title = 'Quick reactions';
    reactBtn.setAttribute('aria-expanded', 'false');
    reactBtn.setAttribute('aria-controls', 'pipReactionTray');
    reactBtn.setAttribute('aria-haspopup', 'true');
    const setReactButtonDefault = () => {
      reactBtn.replaceChildren(createSvgIcon(doc, ICONS.smile, 17));
    };
    setReactButtonDefault();

    for (const option of QUICK_REACTIONS) {
      const choice = doc.createElement('button');
      choice.type = 'button';
      choice.className = 'pip-react-choice';
      choice.textContent = option.emoji;
      choice.setAttribute('aria-label', option.label);
      choice.title = option.label;
      choice.addEventListener('click', () => {
        actions.onSendReaction(option.code);
        reactionTray.classList.remove('is-open');
        reactBtn.setAttribute('aria-expanded', 'false');
        reactBtn.focus();
        reactBtn.setAttribute('aria-controls', 'pipReactionTray');
        reactBtn.setAttribute('aria-haspopup', 'true');
        const burst = doc.createElement('span');
        burst.className = 'pip-react-burst';
        burst.textContent = option.emoji;
        reactBtn.replaceChildren(burst);
        if (this.burstTimer !== null) clearTimeout(this.burstTimer);
        this.burstTimer = setTimeout(() => {
          this.burstTimer = null;
          setReactButtonDefault();
        }, 900);
      });
      reactionTray.append(choice);
    }

    const closeReactionTray = (returnFocus: boolean) => {
      reactionTray.classList.remove('is-open');
      reactBtn.setAttribute('aria-expanded', 'false');
      if (returnFocus) reactBtn.focus();
    };
    reactBtn.addEventListener('click', () => {
      const isOpen = reactionTray.classList.toggle('is-open');
      reactBtn.setAttribute('aria-expanded', String(isOpen));
      if (isOpen) {
        reactionTray.querySelector<HTMLButtonElement>('.pip-react-choice')?.focus();
      }
    });
    doc.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && reactionTray.classList.contains('is-open')) {
        event.preventDefault();
        closeReactionTray(true);
      }
    });

    actionsLeft.append(micBtn, handBtn, deafenBtn, reactBtn);

    const exitBtn = doc.createElement('button');
    exitBtn.type = 'button';
    exitBtn.className = 'pip-btn';
    const exitIconSlot = doc.createElement('span');
    exitIconSlot.style.display = 'inline-flex';
    const exitLabel = doc.createElement('span');
    exitBtn.append(exitIconSlot, exitLabel);

    let currentIsHost = false;
    exitBtn.addEventListener('click', () => {
      if (currentIsHost && actions.onEndRoom) {
        hostWin.focus();
        actions.onEndRoom();
        return;
      }
      actions.onLeaveRoom();
    });

    actionRow.append(actionsLeft, exitBtn);
    shell.append(card, reactionTray, actionRow);
    doc.body.replaceChildren(shell);

    const renderState: MiniPlayerRenderState = {
      lastMicIconMuted: null,
      lastDeafenIconState: null,
      lastExitHostState: null,
    };

    return {
      doc,
      langText,
      handsPill,
      title,
      avatarsWrap,
      overflowBadge,
      speakerLine,
      chatPeek,
      statusBar,
      statusText,
      resumeBtn,
      micBtn,
      micIconSlot,
      micLabel,
      handBtn,
      handLabel,
      deafenBtn,
      exitBtn,
      exitIconSlot,
      exitLabel,
      setHostMode: (isHost: boolean) => {
        currentIsHost = isHost;
      },
      speakerNodeCache: new Map<string, SpeakerNodeRefs>(),
      lastRenderedSignature: '',
      ...renderState,
    };
  }

  private syncStageAvatars(
    doc: Document,
    speakers: readonly MiniPlayerSpeaker[],
    avatarsWrap: HTMLDivElement,
    overflowBadge: HTMLSpanElement,
    cache: Map<string, SpeakerNodeRefs>,
  ): void {
    const prioritized = [...speakers].sort((a, b) => {
      const aSpeak = a.speaking && !a.muted ? 1 : 0;
      const bSpeak = b.speaking && !b.muted ? 1 : 0;
      if (aSpeak !== bSpeak) return bSpeak - aSpeak;
      if (a.role !== b.role) return a.role === 'host' ? -1 : 1;
      return 0;
    });

    const visible = prioritized.slice(0, MAX_STAGE_AVATARS);
    const overflowCount = Math.max(0, prioritized.length - MAX_STAGE_AVATARS);

    const visibleIds = new Set(visible.map((s) => s.id));
    for (const [id] of cache) {
      if (!visibleIds.has(id)) {
        cache.delete(id);
      }
    }

    const fragment = doc.createDocumentFragment();
    for (const sp of visible) {
      const url = sp.avatarUrl?.trim() ?? '';
      let refs = cache.get(sp.id);
      if (!refs || refs.avatarUrl !== url) {
        const root = doc.createElement('div');
        root.className = 'pip-speaker';

        const avatar = doc.createElement('div');
        avatar.className = `pip-avatar ${sp.chipClass}${sp.role === 'host' ? ' is-host' : ''}`;

        avatar.setAttribute('aria-hidden', 'true');
        if (url) {
          const img = doc.createElement('img');
          img.src = url;
          img.alt = '';
          img.referrerPolicy = 'no-referrer';
          img.addEventListener('error', () => {
            avatar.textContent = sp.initial;
          });
          avatar.append(img);
        } else {
          avatar.textContent = sp.initial;
        }

        const eq = doc.createElement('span');
        eq.className = 'pip-eq';
        eq.setAttribute('aria-hidden', 'true');
        eq.append(doc.createElement('i'), doc.createElement('i'), doc.createElement('i'));

        const badge = doc.createElement('span');
        badge.className = 'pip-mute-badge';
        badge.setAttribute('aria-hidden', 'true');
        badge.append(createSvgIcon(doc, ICONS.micOff, 9));

        const srState = doc.createElement('span');
        srState.className = 'pip-sr-only';
        root.append(avatar, eq, badge, srState);
        refs = { root, avatar, badge, eq, srState, avatarUrl: url };
        cache.set(sp.id, refs);
      }

      const roleLabel = sp.role === 'host' ? 'Host' : 'Speaker';
      const stateLabel = sp.muted ? 'Muted' : sp.speaking ? 'Speaking' : 'On stage';
      refs.root.title = `${sp.name} · ${roleLabel} · ${stateLabel}`;
      refs.srState.textContent = `${sp.name}, ${roleLabel}, ${stateLabel.toLowerCase()}`;
      refs.root.classList.toggle('is-speaking', sp.speaking && !sp.muted);
      refs.root.classList.toggle('is-muted', sp.muted);
      fragment.append(refs.root);
    }

    avatarsWrap.replaceChildren(fragment);
    avatarsWrap.hidden = visible.length === 0;

    if (overflowCount > 0) {
      overflowBadge.hidden = false;
      overflowBadge.textContent = `+${overflowCount}`;
      overflowBadge.title = `${overflowCount} more on stage`;
    } else {
      overflowBadge.hidden = true;
    }
  }

  private bindSyncEffect(
    pipWin: Window,
    hostWin: Window,
    state: Signal<MiniPlayerViewState>,
    refs: ReturnType<DocumentPipService['buildMiniPlayerDom']>,
  ): void {
    this.stopSyncEffect?.();
    const ref = effect(
      () => {
        if (pipWin.closed) return;
        const view = state();
        this.syncThemeTokens(pipWin, hostWin, view.isDark);
        refs.langText.textContent = `Live · ${view.language} · ${view.participantCount} in room`;
        refs.title.textContent = view.roomTitle;

        if (view.canModerate && view.handCount > 0) {
          refs.handsPill.hidden = false;
          refs.handsPill.textContent =
            view.handCount === 1 ? '✋ 1 hand' : `✋ ${view.handCount} hands`;
        } else {
          refs.handsPill.hidden = true;
        }

        this.syncStageAvatars(
          refs.doc,
          view.speakers,
          refs.avatarsWrap,
          refs.overflowBadge,
          refs.speakerNodeCache,
        );

        const isActiveSpeech = view.activeSpeakers.length > 0;
        refs.speakerLine.classList.toggle('is-quiet', !isActiveSpeech);
        if (isActiveSpeech) {
          refs.speakerLine.textContent =
            view.activeSpeakers.length === 1
              ? `${view.activeSpeakers[0]} speaking`
              : `Speaking: ${view.activeSpeakers.join(', ')}`;
        } else {
          refs.speakerLine.textContent =
            view.speakers.length > 0 ? `${view.speakers.length} on stage` : 'Listening in room';
        }

        if (view.latestMessage) {
          refs.chatPeek.hidden = false;
          refs.chatPeek.textContent = `💬 ${view.latestMessage.author}: ${view.latestMessage.text}`;
        } else {
          refs.chatPeek.hidden = true;
        }

        const audio = view.audioSessionState;
        const showBanner =
          audio.status === 'blocked' ||
          audio.status === 'interrupted' ||
          audio.status === 'reconnecting' ||
          audio.status === 'failed';
        refs.statusBar.classList.toggle('is-visible', showBanner);
        if (audio.status === 'blocked') {
          refs.statusText.textContent = 'Audio paused';
          refs.resumeBtn.hidden = false;
        } else if (audio.status === 'interrupted') {
          refs.statusText.textContent =
            audio.reason === 'network' ? 'Connection lost' : 'Audio paused';
          refs.resumeBtn.hidden = false;
        } else if (audio.status === 'reconnecting') {
          refs.statusText.textContent = 'Reconnecting…';
          refs.resumeBtn.hidden = true;
        } else if (audio.status === 'failed') {
          refs.statusText.textContent = 'Audio dropped';
          refs.resumeBtn.hidden = false;
        }

        const showMic = view.canUseMic || view.mutedByHost;
        refs.micBtn.hidden = !showMic;
        refs.micBtn.disabled = view.mutedByHost;
        const micIsMutedVisual = view.muted || view.mutedByHost;
        if (refs.lastMicIconMuted !== micIsMutedVisual) {
          refs.lastMicIconMuted = micIsMutedVisual;
          refs.micIconSlot.replaceChildren(
            createSvgIcon(refs.doc, micIsMutedVisual ? ICONS.micOff : ICONS.mic, 16),
          );
        }
        refs.micLabel.textContent = view.mutedByHost
          ? 'Host muted'
          : view.muted
            ? 'Muted'
            : 'Mic on';
        refs.micBtn.setAttribute(
          'aria-label',
          view.mutedByHost
            ? 'Muted by host'
            : view.muted
              ? 'Muted. Unmute mic'
              : 'Mic on. Mute mic',
        );
        refs.micBtn.title = view.mutedByHost
          ? 'Muted by the host'
          : view.muted
            ? 'Unmute mic'
            : 'Mute mic';
        refs.micBtn.setAttribute('aria-pressed', String(!micIsMutedVisual));
        refs.micBtn.classList.toggle('is-primary', view.canUseMic && !view.muted);
        refs.micBtn.classList.remove('is-danger');

        refs.handBtn.hidden = !view.canRaiseHand;
        refs.handLabel.textContent = view.handRaised ? 'Lower hand' : 'Raise hand';
        refs.handBtn.setAttribute('aria-pressed', String(view.handRaised));
        refs.handBtn.classList.toggle('is-primary', view.handRaised);

        if (refs.lastDeafenIconState !== view.deafened) {
          refs.lastDeafenIconState = view.deafened;
          refs.deafenBtn.replaceChildren(
            createSvgIcon(refs.doc, view.deafened ? ICONS.volumeOff : ICONS.headphones, 17),
          );
        }
        refs.deafenBtn.setAttribute('aria-pressed', String(view.deafened));
        refs.deafenBtn.setAttribute(
          'aria-label',
          view.deafened ? 'Unmute room audio' : 'Mute room audio',
        );
        refs.deafenBtn.title = view.deafened ? 'Unmute room audio' : 'Mute room audio';
        refs.deafenBtn.classList.toggle('is-primary', view.deafened);
        refs.deafenBtn.classList.remove('is-danger');

        refs.setHostMode(view.isHost);
        const hostEndMode = view.isHost;
        if (refs.lastExitHostState !== hostEndMode) {
          refs.lastExitHostState = hostEndMode;
          refs.exitIconSlot.replaceChildren(
            createSvgIcon(refs.doc, hostEndMode ? ICONS.power : ICONS.logout, 16),
          );
        }
        refs.exitLabel.textContent = hostEndMode ? 'End room' : 'Leave';
        refs.exitBtn.setAttribute('aria-label', hostEndMode ? 'End room' : 'Leave room');
        refs.exitBtn.classList.toggle('is-danger-outline', hostEndMode);
        refs.exitBtn.classList.remove('is-danger');
      },
      { injector: this.injector },
    );
    this.stopSyncEffect = () => ref.destroy();
  }

  private syncThemeTokens(pipWin: Window, hostWin: Window, isDark: boolean): void {
    const hostRoot = hostWin.document.documentElement;
    const pipRoot = pipWin.document.documentElement;
    const computed = hostWin.getComputedStyle(hostRoot);
    pipRoot.style.colorScheme = isDark ? 'dark' : 'light';
    const fontFamily = hostWin.getComputedStyle(hostWin.document.body).fontFamily;
    pipRoot.style.setProperty('--pip-font-family', fontFamily);

    for (const token of MATERIAL_THEME_TOKENS) {
      const value = computed.getPropertyValue(token).trim();
      if (value) pipRoot.style.setProperty(token, value);
    }
  }
}
