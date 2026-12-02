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
import type { AudioSessionState } from '../models/livekit.model';

export interface MiniPlayerViewState {
  readonly roomTitle: string;
  readonly language: string;
  readonly activeSpeakers: readonly string[];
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
  readonly onToggleMute: () => void;
  readonly onToggleHand: () => void;
  readonly onToggleDeafened: () => void;
  readonly onResumeAudio: () => void;
  readonly onLeaveRoom: () => void;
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

  async open(
    state: Signal<MiniPlayerViewState>,
    actions: MiniPlayerActions,
  ): Promise<boolean> {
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
        width: 340,
        height: 240,
      });
      this.pipWindow = pipWin;
      this.isOpenState.set(true);

      const refs = this.buildMiniPlayerDom(pipWin, hostWin, actions);
      this.bindSyncEffect(pipWin, state, refs);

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
    this.stopSyncEffect?.();
    this.stopSyncEffect = null;
    this.pipWindow = null;
    this.isOpenState.set(false);
  }

  private buildMiniPlayerDom(
    pipWin: Window,
    hostWin: Window,
    actions: MiniPlayerActions,
  ) {
    const doc = pipWin.document;
    doc.title = 'SadaFM Mini Controls';

    const style = doc.createElement('style');
    style.textContent = `
      :root {
        color-scheme: light dark;
        --pip-bg: #f8f7f4;
        --pip-surface: #ffffff;
        --pip-border: rgba(25, 28, 30, 0.14);
        --pip-text: #191c1e;
        --pip-muted: #5c6166;
        --pip-primary: #0b57d0;
        --pip-on-primary: #ffffff;
        --pip-active: #c2e7ff;
        --pip-on-active: #001d35;
        --pip-danger: #ffdad6;
        --pip-on-danger: #410002;
        --pip-live: #146c2e;
        --pip-warn: #f9dedc;
        --pip-on-warn: #410e0b;
      }
      body.pip-dark {
        --pip-bg: #131314;
        --pip-surface: #1e1f20;
        --pip-border: rgba(227, 227, 227, 0.16);
        --pip-text: #e3e3e3;
        --pip-muted: #9aa0a6;
        --pip-primary: #a8c7fa;
        --pip-on-primary: #062e6f;
        --pip-active: #004a77;
        --pip-on-active: #c2e7ff;
        --pip-danger: #93000a;
        --pip-on-danger: #ffdad6;
        --pip-live: #6dd58c;
        --pip-warn: #601410;
        --pip-on-warn: #f9dedc;
      }
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        height: 100%;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: var(--pip-bg);
        color: var(--pip-text);
      }
      .pip-shell {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        height: 100%;
        padding: 12px;
        gap: 10px;
      }
      .pip-card {
        background: var(--pip-surface);
        border: 1px solid var(--pip-border);
        border-radius: 14px;
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .pip-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .pip-live {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 11px;
        font-weight: 600;
        color: var(--pip-live);
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }
      .pip-dot {
        width: 7px;
        height: 7px;
        border-radius: 999px;
        background: currentColor;
      }
      .pip-focus-btn {
        border: 1px solid var(--pip-border);
        background: transparent;
        color: var(--pip-muted);
        border-radius: 999px;
        padding: 4px 10px;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
      }
      .pip-title {
        margin: 0;
        font-size: 15px;
        font-weight: 600;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .pip-sub {
        margin: 0;
        font-size: 12px;
        color: var(--pip-muted);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .pip-status {
        display: none;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 6px 10px;
        border-radius: 10px;
        background: var(--pip-warn);
        color: var(--pip-on-warn);
        font-size: 12px;
        font-weight: 500;
      }
      .pip-status.is-visible { display: flex; }
      .pip-status-btn {
        border: 0;
        border-radius: 999px;
        padding: 4px 10px;
        font-size: 11px;
        font-weight: 600;
        background: var(--pip-surface);
        color: var(--pip-text);
        cursor: pointer;
      }
      .pip-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .pip-btn {
        flex: 1 1 auto;
        min-height: 40px;
        padding: 0 12px;
        border-radius: 999px;
        border: 1px solid var(--pip-border);
        background: var(--pip-surface);
        color: var(--pip-text);
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
      }
      .pip-btn.is-primary {
        background: var(--pip-active);
        color: var(--pip-on-active);
        border-color: transparent;
      }
      .pip-btn.is-danger {
        background: var(--pip-danger);
        color: var(--pip-on-danger);
        border-color: transparent;
      }
      .pip-btn[hidden] { display: none; }
      .pip-btn:disabled { opacity: 0.55; cursor: not-allowed; }
    `;
    doc.head.append(style);

    const shell = doc.createElement('div');
    shell.className = 'pip-shell';

    const card = doc.createElement('div');
    card.className = 'pip-card';

    const head = doc.createElement('div');
    head.className = 'pip-head';
    const live = doc.createElement('span');
    live.className = 'pip-live';
    const dot = doc.createElement('span');
    dot.className = 'pip-dot';
    const langText = doc.createElement('span');
    live.append(dot, langText);

    const focusBtn = doc.createElement('button');
    focusBtn.type = 'button';
    focusBtn.className = 'pip-focus-btn';
    focusBtn.textContent = 'Open room';
    focusBtn.addEventListener('click', () => hostWin.focus());
    head.append(live, focusBtn);

    const title = doc.createElement('h1');
    title.className = 'pip-title';

    const speakerLine = doc.createElement('p');
    speakerLine.className = 'pip-sub';

    const statusBar = doc.createElement('div');
    statusBar.className = 'pip-status';
    const statusText = doc.createElement('span');
    const resumeBtn = doc.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.className = 'pip-status-btn';
    resumeBtn.textContent = 'Resume';
    resumeBtn.addEventListener('click', () => actions.onResumeAudio());
    statusBar.append(statusText, resumeBtn);

    card.append(head, title, speakerLine, statusBar);

    const actionRow = doc.createElement('div');
    actionRow.className = 'pip-actions';

    const micBtn = doc.createElement('button');
    micBtn.type = 'button';
    micBtn.className = 'pip-btn';
    micBtn.addEventListener('click', () => actions.onToggleMute());

    const handBtn = doc.createElement('button');
    handBtn.type = 'button';
    handBtn.className = 'pip-btn';
    handBtn.addEventListener('click', () => actions.onToggleHand());

    const deafenBtn = doc.createElement('button');
    deafenBtn.type = 'button';
    deafenBtn.className = 'pip-btn';
    deafenBtn.addEventListener('click', () => actions.onToggleDeafened());

    const leaveBtn = doc.createElement('button');
    leaveBtn.type = 'button';
    leaveBtn.className = 'pip-btn is-danger';
    leaveBtn.textContent = 'Leave';
    leaveBtn.addEventListener('click', () => actions.onLeaveRoom());

    actionRow.append(micBtn, handBtn, deafenBtn, leaveBtn);
    shell.append(card, actionRow);
    doc.body.replaceChildren(shell);

    return {
      doc,
      langText,
      title,
      speakerLine,
      statusBar,
      statusText,
      resumeBtn,
      micBtn,
      handBtn,
      deafenBtn,
    };
  }

  private bindSyncEffect(
    pipWin: Window,
    state: Signal<MiniPlayerViewState>,
    refs: ReturnType<DocumentPipService['buildMiniPlayerDom']>,
  ): void {
    this.stopSyncEffect?.();
    const ref = effect(
      () => {
        if (pipWin.closed) return;
        const view = state();
        refs.doc.body.classList.toggle('pip-dark', view.isDark);
        refs.langText.textContent = `Live · ${view.language}`;
        refs.title.textContent = view.roomTitle;
        refs.speakerLine.textContent =
          view.activeSpeakers.length > 0
            ? `Speaking: ${view.activeSpeakers.join(', ')}`
            : 'Listening in room';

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

        refs.micBtn.hidden = !view.canUseMic && !view.mutedByHost;
        refs.micBtn.disabled = view.mutedByHost;
        refs.micBtn.textContent = view.mutedByHost
          ? 'Host muted'
          : view.muted
            ? 'Unmute'
            : 'Mic on';
        refs.micBtn.classList.toggle('is-primary', view.canUseMic && !view.muted);
        refs.micBtn.classList.toggle('is-danger', view.canUseMic && view.muted);

        refs.handBtn.hidden = !view.canRaiseHand;
        refs.handBtn.textContent = view.handRaised ? 'Lower hand' : 'Raise hand';
        refs.handBtn.classList.toggle('is-primary', view.handRaised);

        refs.deafenBtn.textContent = view.deafened ? 'Unmute room' : 'Mute room';
        refs.deafenBtn.classList.toggle('is-danger', view.deafened);
      },
      { injector: this.injector },
    );
    this.stopSyncEffect = () => ref.destroy();
  }
}
