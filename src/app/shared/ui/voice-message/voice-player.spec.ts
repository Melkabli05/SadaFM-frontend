import { OverlayContainer } from '@angular/cdk/overlay';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { VoicePlayer } from './voice-player';

describe('VoicePlayer', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [VoicePlayer],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  });

  afterEach(() => vi.restoreAllMocks());

  function create() {
    const fixture = TestBed.createComponent(VoicePlayer);
    fixture.componentRef.setInput('src', '/synthetic-voice.ogg');
    fixture.componentRef.setInput('durationMs', 18_000);
    fixture.componentRef.setInput('waveform', [0.2, 0.8, 0.4, 0.6]);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      host,
      audio: host.querySelector('audio')!,
      play: host.querySelector<HTMLButtonElement>('.play')!,
      rate: host.querySelector<HTMLButtonElement>('.rate')!,
      seek: host.querySelector<HTMLInputElement>('input[type=range]')!,
    };
  }

  it('shows total time idle and elapsed time during playback, with a named native seek control', () => {
    const { fixture, host, audio, play, seek } = create();
    expect(host.querySelector('.time')?.textContent?.trim()).toContain('0:18');
    expect(play.getAttribute('aria-label')).toBe('Play voice message, 18 seconds');
    expect(seek.disabled).toBe(true);
    expect(host.querySelectorAll('.wave span')).toHaveLength(4);

    vi.spyOn(audio, 'duration', 'get').mockReturnValue(18);
    vi.spyOn(audio, 'paused', 'get').mockReturnValue(false);
    audio.currentTime = 6;
    audio.dispatchEvent(new Event('loadedmetadata'));
    audio.dispatchEvent(new Event('playing'));
    fixture.detectChanges();

    expect(host.querySelector('.time')?.textContent?.trim()).toContain('0:06');
    expect(play.classList.contains('playing')).toBe(true);
    expect(play.getAttribute('aria-label')).toBe('Pause voice message');
    expect(seek.getAttribute('aria-label')).toBe('Voice message position');
    expect(seek.getAttribute('aria-valuetext')).toBe('6 seconds of 18 seconds');
    expect(play.getAttribute('aria-description')).toBe('6 seconds of 18 seconds');
    expect(seek.disabled).toBe(false);

    seek.value = '10';
    seek.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(audio.currentTime).toBe(10);
    expect(seek.getAttribute('aria-valuetext')).toBe('10 seconds of 18 seconds');
  });

  it('offers every speed directly and marks the chosen setting without reloading audio', () => {
    const { fixture, host, audio, rate } = create();
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    rate.click();
    fixture.detectChanges();
    const options = [...overlay.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]')];
    expect(options.map((option) => option.getAttribute('aria-label'))).toEqual([
      '0.75 times',
      '1 times',
      '1.5 times',
      '2 times',
    ]);
    expect(options.map((option) => option.getAttribute('aria-checked'))).toEqual([
      'false',
      'true',
      'false',
      'false',
    ]);
    options[3]?.click();
    fixture.detectChanges();
    expect(audio.playbackRate).toBe(2);
    expect(rate.getAttribute('aria-label')).toBe('Playback speed, 2 times');
    expect(host.querySelector('audio')).toBe(audio);
  });

  it('holds focus during loading and re-fetches a failed authenticated source on retry', async () => {
    const { fixture, host, audio, play } = create();
    const loadSource = vi
      .fn()
      .mockRejectedValueOnce(new Error('Demo retrieval failure'))
      .mockResolvedValueOnce('blob:authenticated-demo');
    const playAudio = vi.spyOn(audio, 'play').mockResolvedValue();
    fixture.componentRef.setInput('src', null);
    fixture.componentRef.setInput('loadSource', loadSource);
    fixture.detectChanges();
    play.focus();
    play.click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(play);
    expect(play.getAttribute('aria-disabled')).toBe('true');
    expect(play.getAttribute('aria-label')).toBe('Loading voice message');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(play.getAttribute('aria-label')).toBe('Retry voice message');
    expect(host.querySelector('[role=status]')?.textContent?.trim()).toBe('Couldn’t play audio');

    play.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(loadSource).toHaveBeenCalledTimes(2);
    expect(playAudio).toHaveBeenCalledOnce();
    expect(audio.getAttribute('src')).toBe('blob:authenticated-demo');
  });

  it('pauses the first message when a separate shared player starts', () => {
    const first = create();
    const second = create();
    vi.spyOn(first.audio, 'paused', 'get').mockReturnValue(false);
    vi.spyOn(second.audio, 'paused', 'get').mockReturnValue(false);
    const pauseFirst = vi.spyOn(first.audio, 'pause');
    pauseFirst.mockClear();
    first.audio.dispatchEvent(new Event('playing'));
    second.audio.dispatchEvent(new Event('playing'));
    expect(pauseFirst).toHaveBeenCalledOnce();
  });
});
