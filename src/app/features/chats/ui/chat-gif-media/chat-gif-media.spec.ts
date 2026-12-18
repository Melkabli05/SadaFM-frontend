import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, vi } from 'vitest';
import { ChatGifPlayback } from '../../data-access/chat-gif-playback';
import type { ChatGif } from './chat-gif-media';
import { ChatGifMedia } from './chat-gif-media';

const poster = 'https://static.klipy.com/gifs/preview.jpg';
const animation = 'https://static.klipy.com/gifs/main.gif';
const sample: ChatGif = {
  providerId: 'gif-example',
  url: animation,
  width: 256,
  height: 128,
  previewUrl: poster,
  previewWidth: 96,
  previewHeight: 72,
  altText: 'A cat waves',
};

describe('ChatGifMedia', () => {
  function setup() {
    TestBed.configureTestingModule({
      imports: [ChatGifMedia],
      providers: [provideZonelessChangeDetection(), ChatGifPlayback],
    });
  }

  function render(gif: ChatGif = sample, autoplay = false) {
    const fixture = TestBed.createComponent(ChatGifMedia);
    const host: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('autoplay', autoplay);
    const setGif = (item: ChatGif) => {
      fixture.componentRef.setInput('gif', item);
      fixture.detectChanges();
    };
    setGif(gif);
    return {
      host,
      setGif,
      image: () => host.querySelector('img'),
      button: () => host.querySelector('button'),
      click: () => {
        host.querySelector('button')?.click();
        fixture.detectChanges();
      },
      check: () => fixture.detectChanges(),
      frame: () => host.querySelector<HTMLElement>('.gif-frame'),
      destroy: () => fixture.destroy(),
    };
  }

  beforeEach(setup);
  afterEach(() => vi.unstubAllGlobals());

  function motionPreference(reduced = false) {
    const query = Object.assign(new EventTarget(), { matches: reduced });
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => query),
    );
    return (matches: boolean) => {
      query.matches = matches;
      query.dispatchEvent(new Event('change'));
    };
  }

  it('autoplays sent GIFs without stills, keeps lazy loading, and lets each one pause', () => {
    motionPreference();
    const firstGif = { providerId: 'legacy', url: animation };
    const first = render(firstGif, true);
    const secondUrl = 'https://static.klipy.com/gifs/second.gif';
    const second = render({ ...sample, url: secondUrl }, true);
    expect(first.image()?.src).toBe(animation);
    expect(first.image()?.getAttribute('loading')).toBe('lazy');
    expect(second.image()?.src).toBe(secondUrl);
    expect(first.button()?.getAttribute('aria-label')).toBe('Pause GIF');

    first.click();
    first.setGif({ ...firstGif });
    expect(first.image()).toBeNull();
    expect(first.button()?.getAttribute('aria-label')).toBe('Play GIF');
    expect(second.image()?.src).toBe(secondUrl);
    first.click();
    expect(first.image()?.src).toBe(animation);
  });

  it('uses intrinsic dimensions for a sent GIF without metadata and retains the shape on pause', () => {
    motionPreference();
    const gif = { providerId: 'legacy', url: animation };
    const view = render(gif, true);
    const image = view.image()!;
    Object.defineProperties(image, {
      naturalWidth: { value: 320 },
      naturalHeight: { value: 180 },
    });
    image.dispatchEvent(new Event('load'));
    view.check();
    expect(view.frame()?.style.getPropertyValue('--gif-ratio')).toBe(String(320 / 180));
    view.click();
    expect(view.frame()?.style.getPropertyValue('--gif-ratio')).toBe(String(320 / 180));
    view.setGif({ ...gif, url: 'https://static.klipy.com/other.gif' });
    expect(view.frame()?.style.getPropertyValue('--gif-ratio')).toBe('');
  });

  it('honors live reduced-motion changes and still allows deliberate playback', () => {
    const setMotion = motionPreference(true);
    const view = render(sample, true);
    expect(view.image()?.src).toBe(poster);
    setMotion(false);
    view.check();
    expect(view.image()?.src).toBe(animation);
    setMotion(true);
    view.check();
    expect(view.image()?.src).toBe(poster);
    view.click();
    expect(view.image()?.src).toBe(animation);
  });

  it('does not retry a failed autoplay on message updates', () => {
    motionPreference();
    const view = render(sample, true);
    view.image()?.dispatchEvent(new Event('error'));
    view.setGif({ ...sample, altText: 'Updated description' });
    expect(view.image()?.src).toBe(poster);
    expect(view.button()?.getAttribute('aria-label')).toBe('Retry GIF: Updated description');
    view.click();
    expect(view.image()?.src).toBe(animation);
  });

  it('only loads the static exact-size preview before Play and stops playback when paused', () => {
    const view = render();
    expect(view.image()?.src).toBe(poster);
    expect(view.image()?.getAttribute('width')).toBe('96');
    expect(view.image()?.getAttribute('height')).toBe('72');
    // Provider dimensions shape the frame but must never clamp its display width.
    expect(view.frame()?.style.getPropertyValue('--gif-width')).toBe('');
    expect(view.frame()?.style.getPropertyValue('--gif-ratio')).toBe('2');
    expect(view.image()?.alt).toBe('A cat waves');
    expect(view.host.innerHTML).not.toContain(animation);
    expect(view.button()?.getAttribute('aria-label')).toContain('Play GIF');
    const control = view.button();
    control?.focus();
    view.click();
    expect(view.button()).toBe(control);
    expect(view.image()?.src).toBe(animation);
    expect(view.image()?.getAttribute('width')).toBe('256');
    expect(view.image()?.getAttribute('height')).toBe('128');
    expect(view.frame()?.style.getPropertyValue('--gif-ratio')).toBe('2');
    expect(view.button()?.getAttribute('aria-label')).toContain('Pause GIF');
    expect(view.host.querySelector('.playback-glyph.is-playing')).not.toBeNull();
    view.click();
    expect(view.image()?.src).toBe(poster);
    expect(view.host.querySelector('.playback-glyph.is-playing')).toBeNull();
    expect(view.host.innerHTML).not.toContain(animation);
  });

  it('shows selectable descriptive text when there is no static rendition', () => {
    const view = render({ ...sample, previewUrl: animation });
    expect(view.image()).toBeNull();
    expect(view.host.querySelector('.placeholder')?.textContent?.trim()).toBe('A cat waves');
    expect(view.host.innerHTML).not.toContain(animation);
    view.click();
    expect(view.image()?.src).toBe(animation);
    view.click();
    expect(view.image()).toBeNull();
  });

  it('does not use thumbnail geometry for a different still', () => {
    const still = 'https://static.klipy.com/gifs/still.png';
    const view = render({ ...sample, stillUrl: still });
    expect(view.image()?.src).toBe(still);
    expect(view.image()?.hasAttribute('width')).toBe(false);
    expect(view.image()?.hasAttribute('height')).toBe(false);
  });

  it('rejects untrusted media and does not play invalid URLs', () => {
    const view = render({
      ...sample,
      url: 'https://static.klipy.com.attacker.test/main.gif',
      previewUrl: 'https://user@static.klipy.com/preview.jpg',
      stillUrl: 'https://untrusted.test/still.png',
    });
    expect(view.image()).toBeNull();
    expect(view.button()).toBeNull();
    expect(view.host.textContent).toContain('A cat waves');
  });

  it('reverts to the poster on error, preserves the retry button and resets for new content', () => {
    const view = render();
    view.click();
    view.image()?.dispatchEvent(new Event('error'));
    view.check();
    expect(view.image()?.src).toBe(poster);
    expect(view.host.querySelector('[role="status"]')?.textContent).toContain("Couldn't load GIF");
    expect(view.button()?.getAttribute('aria-label')).toBe('Retry GIF: A cat waves');
    view.click();
    expect(view.image()?.src).toBe(animation);
    view.setGif({ ...sample, url: 'https://static.klipy.com/gifs/other.gif' });
    expect(view.image()?.src).toBe(poster);
    expect(view.button()?.getAttribute('aria-label')).toContain('Play GIF');
  });

  it('stops the other playback automatically and only tracks visibility while playing', () => {
    const observed = vi.fn();
    const disconnect = vi.fn();
    const callbacks: IntersectionObserverCallback[] = [];
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: IntersectionObserverCallback) {
          callbacks.push(callback);
        }
        observe = observed;
        disconnect = disconnect;
      },
    );

    const first = render();
    const second = render({ ...sample, url: 'https://static.klipy.com/gifs/second.gif' });
    expect(observed).not.toHaveBeenCalled();
    first.click();
    expect(observed).toHaveBeenCalledTimes(1);
    expect(first.image()?.src).toBe(animation);
    second.click();
    first.check();
    expect(first.image()?.src).toBe(poster);
    expect(first.button()?.getAttribute('aria-label')).toBe('Play GIF: A cat waves');
    expect(observed).toHaveBeenCalledTimes(2);
    expect(disconnect).toHaveBeenCalledTimes(1);

    callbacks[1]?.(
      [{ isIntersecting: false } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );
    second.check();
    expect(second.image()?.src).toBe(poster);
    expect(disconnect).toHaveBeenCalledTimes(2);
    expect(second.button()?.getAttribute('aria-label')).toBe('Play GIF: A cat waves');
    second.click();
    expect(observed).toHaveBeenCalledTimes(3);
    second.destroy();
    expect(disconnect).toHaveBeenCalledTimes(3);
  });

  it('only consumes the pointer click from an already-recognized hold', () => {
    const view = render();
    const button = view.button()!;
    const hold = () => view.frame()?.dispatchEvent(new CustomEvent('chat-gif-hold', { detail: 8 }));
    const pointerClick = () => {
      button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      view.check();
    };

    hold();
    pointerClick();
    expect(view.image()?.src).toBe(poster);
    pointerClick();
    expect(view.image()?.src).toBe(animation);
    view.click();
    expect(view.image()?.src).toBe(poster);

    hold();
    view.click(); // Keyboard activation dispatches a detail-0 click.
    expect(view.image()?.src).toBe(animation);
    button.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    pointerClick();
    expect(view.image()?.src).toBe(poster);
  });
});
