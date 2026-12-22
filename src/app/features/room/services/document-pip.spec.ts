import { DOCUMENT } from '@angular/common';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import {
  DocumentPipService,
  type MiniPlayerActions,
  type MiniPlayerViewState,
} from './document-pip';

function createFakePipWindow() {
  const pipDoc = document.implementation.createHTMLDocument('PiP');
  const listeners = new Map<string, Set<EventListener>>();
  const fakeWin = {
    document: pipDoc,
    closed: false,
    focus: vi.fn(),
    close: vi.fn(() => {
      fakeWin.closed = true;
    }),
    addEventListener: vi.fn((type: string, cb: EventListener) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(cb);
    }),
    dispatch: (type: string) => {
      for (const cb of listeners.get(type) ?? []) {
        cb(new Event(type));
      }
    },
  };
  return fakeWin;
}

function makeState(overrides: Partial<MiniPlayerViewState> = {}): MiniPlayerViewState {
  return {
    roomTitle: 'English practice',
    language: 'English',
    participantCount: 6,
    speakers: [
      {
        id: 'u1',
        name: 'Jilali',
        initial: 'J',
        avatarUrl: 'https://cdn.example.com/j.png',
        chipClass: 'avatar-chip-green',
        role: 'host',
        muted: false,
        speaking: true,
      },
      {
        id: 'u2',
        name: 'Maya',
        initial: 'M',
        avatarUrl: null,
        chipClass: 'avatar-chip-blue',
        role: 'speaker',
        muted: true,
        speaking: false,
      },
    ],
    activeSpeakers: ['Jilali'],
    isHost: true,
    canModerate: true,
    handCount: 2,
    latestMessage: { id: 'm1', author: 'Maya', text: 'Great topic!' },
    canUseMic: true,
    muted: false,
    mutedByHost: false,
    canRaiseHand: false,
    handRaised: false,
    deafened: false,
    audioSessionState: { status: 'live' },
    isDark: false,
    ...overrides,
  };
}

describe('DocumentPipService', () => {
  it('renders live stage avatars, hands pill, chat peek, quick reactions, and host End room control', async () => {
    const fakePipWin = createFakePipWindow();
    const hostFocus = vi.fn();
    const requestWindow = vi.fn().mockResolvedValue(fakePipWin);

    const container = 'light-dark(#b8ecfc, #144c60)';
    const fakeDocument = {
      defaultView: {
        document,
        getComputedStyle: () => ({
          fontFamily: 'system-ui',
          getPropertyValue: (name: string) =>
            name === '--mat-sys-primary-container' ? container : '',
        }),
        focus: hostFocus,
        documentPictureInPicture: { requestWindow },
      },
    };

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        DocumentPipService,
        { provide: DOCUMENT, useValue: fakeDocument },
      ],
    });

    const service = TestBed.inject(DocumentPipService);
    expect(service.supported).toBe(true);

    const state = signal<MiniPlayerViewState>(makeState());
    const actions: MiniPlayerActions = {
      onToggleMute: vi.fn(),
      onToggleHand: vi.fn(),
      onToggleDeafened: vi.fn(),
      onSendReaction: vi.fn(),
      onResumeAudio: vi.fn(),
      onEndRoom: vi.fn(),
      onLeaveRoom: vi.fn(),
    };

    const opened = await service.open(state, actions);
    expect(opened).toBe(true);
    expect(service.isOpen()).toBe(true);
    TestBed.flushEffects();

    const doc = fakePipWin.document;
    expect(doc.documentElement.style.getPropertyValue('--mat-sys-primary-container')).toBe(
      container,
    );
    expect(doc.documentElement.style.colorScheme).toBe('light');
    expect(doc.querySelector('.pip-live')?.textContent).toContain('Live · English · 6 in room');
    expect(doc.querySelector('.pip-title')?.textContent).toBe('English practice');

    const handsPill = doc.querySelector('.pip-hands-pill') as HTMLButtonElement;
    expect(handsPill.hidden).toBe(false);
    expect(handsPill.textContent).toContain('2 hands');
    handsPill.click();
    expect(hostFocus).toHaveBeenCalledTimes(1);

    const avatars = Array.from(doc.querySelectorAll('.pip-speaker'));
    expect(avatars.length).toBe(2);
    expect(avatars[0]?.classList.contains('is-speaking')).toBe(true);
    expect(avatars[1]?.classList.contains('is-muted')).toBe(true);
    const firstImg = avatars[0]?.querySelector('img');
    expect(firstImg).toBeTruthy();

    expect(doc.querySelector('.pip-sub')?.textContent).toBe('Jilali speaking');
    expect(doc.querySelector('.pip-chat-peek')?.textContent).toBe('💬 Maya: Great topic!');

    // Toggling speaking/mute reuses existing speaker <img> without recreating it
    state.update((prev) => ({
      ...prev,
      isDark: true,
      speakers: [
        { ...prev.speakers[0]!, speaking: false, muted: true },
        { ...prev.speakers[1]!, speaking: true, muted: false },
      ],
      activeSpeakers: ['Maya'],
    }));
    TestBed.flushEffects();
    expect(doc.documentElement.style.colorScheme).toBe('dark');
    expect(doc.documentElement.style.getPropertyValue('--mat-sys-primary-container')).toBe(
      container,
    );
    expect(doc.querySelectorAll('.pip-speaker img')[0]).toBe(firstImg);

    // Speaker state is text for AT, not only title/colour; mic semantics match room.
    const speakerStates = [...doc.querySelectorAll('.pip-sr-only')].map((el) => el.textContent);
    expect(speakerStates).toContain('Maya, Speaker, speaking');
    expect(speakerStates).toContain('Jilali, Host, muted');
    const micBtn = doc.querySelector('button[aria-label="Mic on. Mute mic"]') as HTMLButtonElement;
    expect(micBtn.getAttribute('aria-pressed')).toBe('true');
    expect(doc.documentElement.lang).toBe(document.documentElement.lang || 'en');
    expect(doc.querySelector('.pip-status [role="status"]')).toBeTruthy();

    // Quick reaction tray sends reaction
    const reactBtn = doc.querySelector('button[aria-label="Send reaction"]') as HTMLButtonElement;
    expect(reactBtn.getAttribute('aria-controls')).toBe('pipReactionTray');
    // Detached test document does not track activeElement; spy on focus calls.
    const reactFocus = vi.spyOn(reactBtn, 'focus');
    const clapFocus = vi.spyOn(
      doc.querySelector('button[aria-label="Applause"]') as HTMLButtonElement,
      'focus',
    );
    reactBtn.click();
    const tray = doc.querySelector('.pip-reaction-tray') as HTMLElement;
    expect(tray.id).toBe('pipReactionTray');
    expect(tray.classList.contains('is-open')).toBe(true);
    expect(clapFocus).toHaveBeenCalled();
    doc.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(tray.classList.contains('is-open')).toBe(false);
    expect(reactBtn.getAttribute('aria-expanded')).toBe('false');
    expect(reactFocus).toHaveBeenCalledTimes(1);
    reactBtn.click();
    expect(tray.classList.contains('is-open')).toBe(true);
    const clapBtn = doc.querySelector('button[aria-label="Applause"]') as HTMLButtonElement;
    clapBtn.click();
    expect(actions.onSendReaction).toHaveBeenCalledWith('CLAP');
    expect(tray.classList.contains('is-open')).toBe(false);
    expect(reactFocus).toHaveBeenCalledTimes(2);

    // Host sees End room button directly
    const exitBtn = doc.querySelector('button[aria-label="End room"]') as HTMLButtonElement;
    expect(exitBtn.textContent).toContain('End room');
    exitBtn.click();
    expect(actions.onEndRoom).toHaveBeenCalledTimes(1);
    expect(hostFocus).toHaveBeenCalledTimes(2);

    // Non-host listener sees Leave button & overflow badge for >5 speakers
    state.update((prev) => ({
      ...prev,
      isHost: false,
      canModerate: false,
      canUseMic: false,
      canRaiseHand: true,
      speakers: Array.from({ length: 7 }, (_, i) => ({
        id: `sp-${i}`,
        name: `Speaker ${i}`,
        initial: 'S',
        avatarUrl: null,
        chipClass: 'avatar-chip-blue',
        role: 'speaker',
        muted: false,
        speaking: false,
      })),
      activeSpeakers: [],
    }));
    TestBed.flushEffects();

    const overflow = doc.querySelector('.pip-overflow') as HTMLElement;
    expect(overflow.hidden).toBe(false);
    expect(overflow.textContent).toBe('+2');
    expect((doc.querySelector('.pip-hands-pill') as HTMLElement).hidden).toBe(true);

    const leaveBtn = doc.querySelector('button[aria-label="Leave room"]') as HTMLButtonElement;
    leaveBtn.click();
    expect(actions.onLeaveRoom).toHaveBeenCalledTimes(1);

    fakePipWin.dispatch('pagehide');
    expect(service.isOpen()).toBe(false);
  });
});
