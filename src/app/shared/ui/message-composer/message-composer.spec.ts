import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import type { GifItem } from '../../models/voice-room.model';
import { MessageComposer } from './message-composer';

describe('MessageComposer', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MessageComposer],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('keeps the lower tool row for a wrapped room draft until the draft clears', () => {
    let resize: (() => void) | undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    }));
    try {
      const fixture = TestBed.createComponent(MessageComposer);
      fixture.componentRef.setInput('appearance', 'tonal');
      fixture.componentRef.setInput('docked', true);
      fixture.componentInstance.value.set('A sample draft');
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const form = root.querySelector('form')!;
      const textarea = form.querySelector('textarea')!;
      textarea.style.lineHeight = '22px';
      textarea.style.paddingBlock = '12px';
      let scrollHeight = 48;
      Object.defineProperty(textarea, 'scrollHeight', { get: () => scrollHeight });
      textarea.focus();
      expect(resize).toBeDefined();

      resize?.();
      fixture.detectChanges();
      expect(form.classList.contains('has-dock-tools-below')).toBe(false);
      scrollHeight = 68;
      resize?.();
      fixture.detectChanges();
      expect(form.classList.contains('has-dock-tools-below')).toBe(true);
      expect(document.activeElement).toBe(textarea);

      scrollHeight = 48;
      resize?.();
      fixture.detectChanges();
      expect(form.classList.contains('has-dock-tools-below')).toBe(true);

      fixture.componentInstance.value.set('');
      fixture.detectChanges();
      expect(form.classList.contains('has-dock-tools-below')).toBe(false);
      expect(form.querySelector('textarea')).toBe(textarea);
      expect(document.activeElement).toBe(textarea);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('emits sanitized submitMessage on Enter and preserves newline on Shift+Enter', () => {
    const fixture = TestBed.createComponent(MessageComposer);
    const submitSpy = vi.fn();
    fixture.componentInstance.submitMessage.subscribe(submitSpy);
    fixture.componentRef.setInput('inputId', 'dmInput');
    fixture.detectChanges();

    const textarea = fixture.nativeElement.querySelector('#dmInput') as HTMLTextAreaElement;
    fixture.componentInstance.value.set('  Hello friend!  ');
    fixture.detectChanges();

    textarea.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, cancelable: true }),
    );
    expect(submitSpy).not.toHaveBeenCalled();

    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    expect(submitSpy).toHaveBeenCalledWith('Hello friend!');
  });

  it('sends exactly once on a primary-button click, without a native form submit', () => {
    const fixture = TestBed.createComponent(MessageComposer);
    const submit = vi.fn();
    fixture.componentInstance.submitMessage.subscribe(submit);
    fixture.componentInstance.value.set('  Hello from the send button  ');
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('.send-btn') as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    button.click();
    expect(submit).toHaveBeenCalledExactlyOnceWith('Hello from the send button');

    fixture.componentRef.setInput('submitDisabled', true);
    fixture.detectChanges();
    button.click();
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('keeps Return available for multiline writing on touch layouts and supports a keyboard shortcut', () => {
    const fixture = TestBed.createComponent(MessageComposer);
    const submit = vi.fn();
    fixture.componentInstance.submitMessage.subscribe(submit);
    fixture.componentRef.setInput('enterToSend', false);
    fixture.componentInstance.value.set('Hello');
    fixture.detectChanges();
    const textarea = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
    expect(textarea.getAttribute('enterkeyhint')).toBe('enter');
    const newline = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    textarea.dispatchEvent(newline);
    expect(newline.defaultPrevented).toBe(false);
    expect(submit).not.toHaveBeenCalled();
    textarea.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, cancelable: true }),
    );
    expect(submit).toHaveBeenCalledExactlyOnceWith('Hello');
    const repeat = new KeyboardEvent('keydown', {
      key: 'Enter',
      ctrlKey: true,
      repeat: true,
      cancelable: true,
    });
    textarea.dispatchEvent(repeat);
    expect(repeat.defaultPrevented).toBe(true);
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('keeps an active text field focused during a primary pointer action', () => {
    const fixture = TestBed.createComponent(MessageComposer);
    fixture.componentInstance.value.set('Hello');
    fixture.detectChanges();
    const textarea = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
    const pointer = {
      isPrimary: true,
      button: 0,
      preventDefault: vi.fn(),
    } as unknown as PointerEvent;
    textarea.focus();
    fixture.componentInstance.keepTextFocus(pointer);
    expect(pointer.preventDefault).toHaveBeenCalledOnce();
    textarea.blur();
    fixture.componentInstance.keepTextFocus(pointer);
    expect(pointer.preventDefault).toHaveBeenCalledOnce();
  });

  it('does not send Enter during IME composition', () => {
    const fixture = TestBed.createComponent(MessageComposer);
    const submit = vi.fn();
    fixture.componentInstance.submitMessage.subscribe(submit);
    fixture.componentInstance.value.set('こんにちは');
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true }));
    const safariCompositionEnter = new KeyboardEvent('keydown', { key: 'Enter' });
    Object.defineProperty(safariCompositionEnter, 'keyCode', { value: 229 });
    input.dispatchEvent(safariCompositionEnter);
    expect(submit).not.toHaveBeenCalled();

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    expect(submit).toHaveBeenCalledExactlyOnceWith('こんにちは');
  });

  it('only mounts the recorder after an explicit mic click and hides it when voice is unavailable', async () => {
    const original = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
    const request = vi.fn(() => new Promise<MediaStream>(() => undefined));
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: request },
    });
    vi.stubGlobal(
      'MediaRecorder',
      class {
        static isTypeSupported(): boolean {
          return true;
        }
      },
    );
    try {
      const fixture = TestBed.createComponent(MessageComposer);
      fixture.componentRef.setInput('voiceEnabled', true);
      fixture.componentRef.setInput('appearance', 'tonal');
      fixture.detectChanges();
      const primary = () => fixture.nativeElement.querySelector('.send-btn') as HTMLButtonElement;
      expect(request).not.toHaveBeenCalled();
      const anchoredPrimary = primary();
      expect(anchoredPrimary.ariaLabel).toBe('Record voice note');
      expect(anchoredPrimary.classList.contains('is-record')).toBe(true);

      fixture.componentInstance.value.set('Hi');
      fixture.detectChanges();
      expect(primary()).toBe(anchoredPrimary);
      expect(primary().ariaLabel).toBe('Send message');
      expect(primary().classList.contains('is-record')).toBe(false);
      fixture.componentInstance.value.set('');
      fixture.componentRef.setInput('voiceEnabled', false);
      fixture.detectChanges();
      expect(primary().disabled).toBe(true);
      expect(request).not.toHaveBeenCalled();

      fixture.componentRef.setInput('voiceEnabled', true);
      fixture.detectChanges();
      primary().click();
      fixture.detectChanges();
      expect(
        fixture.nativeElement.querySelector('app-voice-recorder.composer-voice--tonal'),
      ).not.toBeNull();
      expect(request).toHaveBeenCalledTimes(1);
      fixture.destroy();
    } finally {
      if (original) Object.defineProperty(navigator, 'mediaDevices', original);
      else Reflect.deleteProperty(navigator, 'mediaDevices');
      vi.unstubAllGlobals();
    }
  });

  it('keeps quick-send as the default and optionally previews a GIF without replacing text', () => {
    const fixture = TestBed.createComponent(MessageComposer);
    const composer = fixture.componentInstance;
    const sends = vi.fn();
    const item: GifItem = {
      id: 'wave',
      title: 'Wave',
      previewUrl: 'https://static.klipy.com/wave.gif',
      stillUrl: 'https://static.klipy.com/wave.jpg',
      url: 'https://static.klipy.com/wave.gif',
    };
    fixture.componentRef.setInput('gifEnabled', true);
    composer.gifSelect.subscribe(sends);
    composer.value.set('Unsent words');
    fixture.detectChanges();
    composer.selectGif(item);
    expect(sends).toHaveBeenCalledOnce();
    fixture.componentRef.setInput('gifSelection', 'preview');
    fixture.detectChanges();
    composer.selectGif(item);
    fixture.detectChanges();
    expect(sends).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.textContent).toContain('GIF ready to send');
    expect(fixture.nativeElement.querySelectorAll('.send-btn')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('textarea')).toBeNull();
    fixture.nativeElement.querySelector('[aria-label="Send GIF"]').click();
    expect(sends).toHaveBeenCalledTimes(2);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('GIF ready to send');
    composer.clearSelectedGif();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('textarea')?.value).toBe('Unsent words');
  });

  it('accepts a restored GIF draft and emits explicit preview changes', () => {
    const fixture = TestBed.createComponent(MessageComposer);
    const composer = fixture.componentInstance;
    const changes = vi.fn();
    const gif: GifItem = {
      id: 'wave',
      title: 'Wave',
      previewUrl: 'https://static.klipy.com/wave.gif',
      url: 'https://static.klipy.com/wave.gif',
    };
    fixture.componentRef.setInput('gifEnabled', true);
    fixture.componentRef.setInput('gifSelection', 'preview');
    fixture.componentRef.setInput('selectedGif', gif);
    composer.selectedGif.subscribe(changes);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[aria-label="Send GIF"]')).not.toBeNull();
    expect(changes).not.toHaveBeenCalled();
    fixture.componentRef.setInput('gifEnabled', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[aria-label="Send GIF"]').disabled).toBe(true);
    fixture.nativeElement.querySelector('[aria-label="Remove GIF"]').click();
    expect(changes).toHaveBeenCalledExactlyOnceWith(null);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('textarea')).not.toBeNull();
  });

  it('reopens a completed voice draft without requesting microphone access or clearing it on destroy', () => {
    const original = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
    const request = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: request },
    });
    try {
      const fixture = TestBed.createComponent(MessageComposer);
      const draftChange = vi.fn();
      fixture.componentInstance.voiceDraftChange.subscribe(draftChange);
      fixture.componentRef.setInput('voiceDraft', {
        recording: new Blob(['voice'], { type: 'audio/webm' }),
        durationMs: 2000,
        waveform: [0.2, 0.8],
      });
      fixture.detectChanges();
      expect(
        fixture.nativeElement.querySelector('[aria-label="Send voice message"]'),
      ).not.toBeNull();
      expect(request).not.toHaveBeenCalled();
      fixture.destroy();
      expect(draftChange).not.toHaveBeenCalled();
    } finally {
      if (original) Object.defineProperty(navigator, 'mediaDevices', original);
      else Reflect.deleteProperty(navigator, 'mediaDevices');
    }
  });

  it('announces recording and preview once and sends only on explicit confirmation', async () => {
    const original = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
    let elapsed = 0;
    const time = vi.spyOn(performance, 'now').mockImplementation(() => elapsed);
    const stopTrack = vi.fn();
    const track = { stop: stopTrack, addEventListener: vi.fn() };
    const getUserMedia = vi
      .fn()
      .mockRejectedValueOnce(new DOMException('Denied', 'NotAllowedError'))
      .mockResolvedValue({ getTracks: () => [track], getAudioTracks: () => [track] });
    class Recorder {
      static isTypeSupported = () => true;
      state = 'inactive';
      mimeType = 'audio/webm';
      ondataavailable?: (event: { data: Blob }) => void;
      onstop?: () => void;
      start() {
        this.state = 'recording';
      }
      stop() {
        this.state = 'inactive';
        this.ondataavailable?.({ data: new Blob(['voice'], { type: this.mimeType }) });
        this.onstop?.();
      }
    }
    vi.stubGlobal('MediaRecorder', Recorder);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });
    try {
      const fixture = TestBed.createComponent(MessageComposer);
      const send = vi.fn();
      fixture.componentInstance.submitVoice.subscribe(send);
      fixture.componentRef.setInput('voiceEnabled', true);
      fixture.detectChanges();

      const host: HTMLElement = fixture.nativeElement;
      const button = (label: string) =>
        host.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
      button('Record voice note').focus();
      button('Record voice note').click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(host.querySelector('.recorder > [role="status"]')?.textContent).toContain(
        'Allow microphone access',
      );
      button('Try recording again').click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(host.querySelectorAll('.recorder > [role="status"]')).toHaveLength(1);
      expect(host.querySelector('.recorder > [role="status"]')?.textContent).toContain(
        'Recording started',
      );

      elapsed = 2500;
      button('Stop recording').focus();
      button('Stop recording').click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(host.querySelector('.recorder > [role="status"]')?.textContent).toContain(
        'Recording ready to review',
      );
      expect(document.activeElement).toBe(
        host.querySelector('[aria-label="Voice message preview"]'),
      );
      expect(stopTrack).toHaveBeenCalled();
      expect(send).not.toHaveBeenCalled();

      button('Send voice message').click();
      expect(send).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ durationMs: 2500 }));
      fixture.destroy();
    } finally {
      if (original) Object.defineProperty(navigator, 'mediaDevices', original);
      else Reflect.deleteProperty(navigator, 'mediaDevices');
      vi.unstubAllGlobals();
      time.mockRestore();
    }
  });

  it('releases audio when late permission arrives after voice becomes unavailable', async () => {
    const original = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
    let ready!: (stream: MediaStream) => void;
    const request = vi.fn(
      () =>
        new Promise<MediaStream>((resolve) => {
          ready = resolve;
        }),
    );
    const stop = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: request },
    });
    vi.stubGlobal(
      'MediaRecorder',
      class {
        static isTypeSupported = () => true;
      },
    );
    try {
      const fixture = TestBed.createComponent(MessageComposer);
      fixture.componentRef.setInput('voiceEnabled', true);
      fixture.detectChanges();
      fixture.componentInstance.openVoice();
      fixture.detectChanges();
      fixture.componentRef.setInput('voiceEnabled', false);
      fixture.detectChanges();
      ready({ getTracks: () => [{ stop }] } as unknown as MediaStream);
      await Promise.resolve();
      expect(stop).toHaveBeenCalledOnce();
      expect(fixture.nativeElement.textContent).toContain('Leave the voice room');
    } finally {
      if (original) Object.defineProperty(navigator, 'mediaDevices', original);
      else Reflect.deleteProperty(navigator, 'mediaDevices');
      vi.unstubAllGlobals();
    }
  });

  it('emits emptySubmit when submitting blank or blocked image content', () => {
    const fixture = TestBed.createComponent(MessageComposer);
    const submitSpy = vi.fn();
    const emptySpy = vi.fn();
    fixture.componentInstance.submitMessage.subscribe(submitSpy);
    fixture.componentInstance.emptySubmit.subscribe(emptySpy);
    fixture.detectChanges();

    const formEl = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    fixture.componentInstance.value.set('   ');
    fixture.detectChanges();
    formEl.dispatchEvent(new Event('submit', { cancelable: true }));

    expect(submitSpy).not.toHaveBeenCalled();
    expect(emptySpy).toHaveBeenCalledTimes(1);

    fixture.componentInstance.value.set('https://example.com/photo.png');
    fixture.detectChanges();
    formEl.dispatchEvent(new Event('submit', { cancelable: true }));

    expect(submitSpy).not.toHaveBeenCalled();
    expect(emptySpy).toHaveBeenCalledTimes(2);
  });

  it('disables submission and ignores Enter while the draft is unchanged', () => {
    const fixture = TestBed.createComponent(MessageComposer);
    const submitSpy = vi.fn();
    fixture.componentInstance.submitMessage.subscribe(submitSpy);
    fixture.componentRef.setInput('submitDisabled', true);
    fixture.componentInstance.value.set('Original wording');
    fixture.detectChanges();

    const sendBtn = fixture.nativeElement.querySelector('.send-btn') as HTMLButtonElement;
    const textarea = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
    expect(sendBtn.disabled).toBe(true);

    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    expect(submitSpy).not.toHaveBeenCalled();
  });

  it('keeps the edit action name and locks context dismissal during a pending save', () => {
    const fixture = TestBed.createComponent(MessageComposer);
    const dismiss = vi.fn();
    const submit = vi.fn();
    fixture.componentInstance.contextDismiss.subscribe(dismiss);
    fixture.componentInstance.submitMessage.subscribe(submit);
    fixture.componentRef.setInput('contextTarget', 'Editing message');
    fixture.componentRef.setInput('contextDismissAriaLabel', 'Cancel edit');
    fixture.componentRef.setInput('sendAriaLabel', 'Save edit');
    fixture.componentRef.setInput('disabled', true);
    fixture.componentRef.setInput('sending', true);
    fixture.componentInstance.value.set('Edited wording');
    fixture.detectChanges();
    const textarea: HTMLTextAreaElement = fixture.nativeElement.querySelector('textarea');
    const primary: HTMLButtonElement = fixture.nativeElement.querySelector('.send-btn');
    const close: HTMLButtonElement = fixture.nativeElement.querySelector('.reply-banner-close');
    expect(textarea.readOnly).toBe(true);
    expect(primary.getAttribute('aria-label')).toBe('Save edit');
    expect(primary.getAttribute('aria-busy')).toBe('true');
    expect(primary.disabled).toBe(true);
    expect(close.disabled).toBe(true);
    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    expect(dismiss).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
    fixture.componentRef.setInput('disabled', false);
    fixture.componentRef.setInput('sending', false);
    fixture.detectChanges();
    expect(textarea.readOnly).toBe(false);
    expect(textarea.value).toBe('Edited wording');
    expect(close.disabled).toBe(false);
  });

  it('enforces readonly disabled state, maxLength validation, and character counter threshold', () => {
    const fixture = TestBed.createComponent(MessageComposer);
    fixture.componentRef.setInput('disabled', true);
    fixture.componentRef.setInput('maxLength', 50);
    fixture.componentRef.setInput('charCountThreshold', 40);
    fixture.detectChanges();

    const textarea = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
    const sendBtn = fixture.nativeElement.querySelector('.send-btn') as HTMLButtonElement;
    expect(textarea.readOnly).toBe(true);
    expect(sendBtn.disabled).toBe(true);

    fixture.componentRef.setInput('disabled', false);
    fixture.componentInstance.value.set('a'.repeat(45));
    fixture.detectChanges();

    const counter = fixture.nativeElement.querySelector('.composer-char-count') as HTMLElement;
    expect(counter.textContent).toContain('45 / 50');
    expect(counter.classList.contains('is-over')).toBe(false);
    expect(sendBtn.disabled).toBe(false);

    fixture.componentInstance.value.set('a'.repeat(55));
    fixture.detectChanges();
    expect(counter.classList.contains('is-over')).toBe(true);
    expect(sendBtn.disabled).toBe(true);
  });

  it('renders a dismissible context banner and emits contextDismiss on click or Escape', () => {
    const fixture = TestBed.createComponent(MessageComposer);
    const dismissSpy = vi.fn();
    fixture.componentInstance.contextDismiss.subscribe(dismissSpy);
    fixture.componentRef.setInput('contextLabel', 'Replying to');
    fixture.componentRef.setInput('contextTarget', 'Sofia');
    fixture.detectChanges();

    const banner = fixture.nativeElement.querySelector('.reply-banner') as HTMLElement;
    expect(banner.textContent).toContain('Replying to');
    expect(banner.textContent).toContain('Sofia');
    expect(banner.classList.contains('reply-banner--reply')).toBe(true);
    fixture.componentRef.setInput('contextIcon', 'edit');
    fixture.detectChanges();
    expect(banner.classList.contains('reply-banner--reply')).toBe(false);

    const closeBtn = banner.querySelector('.reply-banner-close') as HTMLButtonElement;
    closeBtn.click();
    expect(dismissSpy).toHaveBeenCalledTimes(1);

    const textarea = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    expect(dismissSpy).toHaveBeenCalledTimes(2);
  });

  it('emits typing/caretChange events and lets parents intercept keydown via preventDefault', () => {
    const fixture = TestBed.createComponent(MessageComposer);
    const typingSpy = vi.fn();
    const submitSpy = vi.fn();
    fixture.componentInstance.typing.subscribe(typingSpy);
    fixture.componentInstance.submitMessage.subscribe(submitSpy);
    fixture.componentInstance.inputKeydown.subscribe((ev) => {
      if (ev.key === 'Enter') ev.preventDefault();
    });
    fixture.componentRef.setInput('comboboxControlsId', 'mentionList');
    fixture.componentRef.setInput('comboboxExpanded', true);
    fixture.componentRef.setInput('comboboxActiveDescendant', 'opt-1');
    fixture.detectChanges();

    const textarea = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
    expect(textarea.getAttribute('role')).toBe('combobox');
    expect(textarea.getAttribute('aria-expanded')).toBe('true');
    expect(textarea.getAttribute('aria-haspopup')).toBe('listbox');
    expect(textarea.getAttribute('aria-controls')).toBe('mentionList');
    expect(textarea.getAttribute('aria-activedescendant')).toBe('opt-1');

    textarea.value = 'Hey @so';
    textarea.selectionStart = 7;
    textarea.selectionEnd = 7;
    textarea.dispatchEvent(new Event('input'));
    expect(typingSpy).toHaveBeenCalledWith({ value: 'Hey @so', caretIndex: 7 });

    fixture.componentInstance.value.set('Hey @so');
    fixture.detectChanges();
    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    expect(submitSpy).not.toHaveBeenCalled();
  });

  it('supports optional GIF picker search and selection', () => {
    const fixture = TestBed.createComponent(MessageComposer);
    const gif: GifItem = {
      id: 'g1',
      previewUrl: 'https://media.tenor.com/preview.gif',
      url: 'https://media.tenor.com/full.gif',
      title: 'Wave',
    };
    const searchSpy = vi.fn();
    const selectSpy = vi.fn();
    fixture.componentInstance.gifSearch.subscribe(searchSpy);
    fixture.componentInstance.gifSelect.subscribe(selectSpy);
    fixture.componentRef.setInput('gifEnabled', true);
    fixture.componentRef.setInput('gifResults', [gif]);
    fixture.detectChanges();

    const trigger = fixture.nativeElement.querySelector('.gif-trigger-btn') as HTMLButtonElement;
    expect(trigger).toBeTruthy();
    trigger.click();
    fixture.detectChanges();

    const searchInput = document.querySelector(
      '.gif-picker input[type="search"]',
    ) as HTMLInputElement;
    searchInput.value = 'wave';
    searchInput.dispatchEvent(new Event('input'));
    expect(searchSpy).toHaveBeenCalledWith('wave');

    const tile = document.querySelector('.gif-tile') as HTMLButtonElement;
    tile.click();
    expect(selectSpy).toHaveBeenCalledWith(gif);

    fixture.componentRef.setInput('gifResults', []);
    fixture.detectChanges();
    trigger.click();
    fixture.detectChanges();
    expect(document.querySelector('.gif-status')?.textContent).toContain('No GIFs found.');

    fixture.componentRef.setInput('gifError', true);
    fixture.detectChanges();
    expect(document.querySelector('.gif-status')?.textContent).toContain("Couldn't load GIFs.");
  });
});
