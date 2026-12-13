import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { AudioRecoveryBanner } from './audio-recovery-banner';

describe('AudioRecoveryBanner', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AudioRecoveryBanner],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('shows blocked autoplay prompt and emits resumeAudio on single tap', () => {
    const fixture = TestBed.createComponent(AudioRecoveryBanner);
    fixture.componentRef.setInput('inRoom', true);
    fixture.componentRef.setInput('audioState', {
      status: 'blocked',
      reason: 'autoplay',
    });
    const resumeSpy = vi.fn();
    fixture.componentInstance.resumeAudio.subscribe(resumeSpy);
    fixture.detectChanges();

    const banner: HTMLElement | null =
      fixture.nativeElement.querySelector('.audio-recovery-banner');
    expect(banner?.textContent).toContain('Tap Resume audio');
    const cta: HTMLButtonElement | null = fixture.nativeElement.querySelector(
      '.audio-recovery-cta button',
    );
    cta?.click();
    expect(resumeSpy).toHaveBeenCalledTimes(1);
  });

  it('shows reconnecting progress when showReconnecting is true, hides it when false, and shows failed state with Reconnect', () => {
    const fixture = TestBed.createComponent(AudioRecoveryBanner);
    fixture.componentRef.setInput('inRoom', true);
    fixture.componentRef.setInput('audioState', {
      status: 'reconnecting',
      attempt: 2,
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Reconnecting (2/4)');
    expect(fixture.nativeElement.querySelector('.audio-recovery-cta')).toBeNull();

    fixture.componentRef.setInput('showReconnecting', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.audio-recovery-banner')).toBeNull();

    fixture.componentRef.setInput('audioState', {
      status: 'failed',
      message: 'Connection lost.',
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.audio-recovery-cta')?.textContent).toContain(
      'Reconnect',
    );
  });

  it('renders nothing when not in room', () => {
    const fixture = TestBed.createComponent(AudioRecoveryBanner);
    fixture.componentRef.setInput('inRoom', false);
    fixture.componentRef.setInput('audioState', {
      status: 'failed',
      message: 'Connection lost.',
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.audio-recovery-banner')).toBeNull();
  });
});
