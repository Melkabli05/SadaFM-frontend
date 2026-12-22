import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ChatVoiceDock } from './chat-voice-dock';

function mount() {
  const fixture = TestBed.createComponent(ChatVoiceDock);
  fixture.componentRef.setInput('conversationId', 'chat-1');
  fixture.componentRef.setInput('state', 'requesting');
  fixture.componentRef.setInput('loadRecording', vi.fn());
  return fixture;
}

describe('ChatVoiceDock', () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
  });

  afterEach(() => vi.restoreAllMocks());

  it('uses real waveform samples and keeps Stop and Send in the same control', () => {
    const fixture = mount();
    const stop = vi.fn();
    const send = vi.fn();
    fixture.componentInstance.stopRecording.subscribe(stop);
    fixture.componentInstance.send.subscribe(send);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const primary = host.querySelector<HTMLButtonElement>('.primary')!;
    expect(host.textContent).toContain('Waiting for microphone…');
    expect(primary.getAttribute('aria-disabled')).toBe('true');
    primary.click();
    expect(stop).not.toHaveBeenCalled();

    fixture.componentRef.setInput('state', 'recording');
    fixture.componentRef.setInput('elapsedMs', 6700);
    fixture.componentRef.setInput('peaks', [12, 51, 32]);
    fixture.detectChanges();
    expect(primary.getAttribute('aria-label')).toBe('Stop recording');
    expect(host.querySelector('time')?.textContent).toContain('0:06');
    expect(
      [...host.querySelectorAll<HTMLElement>('.wave span')].map((bar) =>
        bar.style.getPropertyValue('--capture-level'),
      ),
    ).toEqual(['12%', '51%', '32%']);
    primary.click();
    expect(stop).toHaveBeenCalledOnce();

    fixture.componentRef.setInput('state', 'stopping');
    fixture.detectChanges();
    expect(primary.getAttribute('aria-busy')).toBe('true');

    fixture.componentRef.setInput('state', 'idle');
    fixture.componentRef.setInput('draft', {
      blob: new Blob(['voice'], { type: 'audio/webm' }),
      durationMs: 6700,
      waveform: [12, 51, 32],
      contentType: 'audio/webm',
    });
    fixture.detectChanges();
    expect(host.querySelector('.primary')).toBe(primary);
    expect(primary.getAttribute('aria-label')).toBe('Send voice note');
    expect(host.querySelector('app-voice-player')).toBeTruthy();
    primary.click();
    expect(send).toHaveBeenCalledOnce();

    fixture.componentRef.setInput('uploading', true);
    fixture.detectChanges();
    expect(primary.getAttribute('aria-label')).toBe('Sending voice note');
    primary.click();
    expect(send).toHaveBeenCalledOnce();
    fixture.destroy();
  });
});
