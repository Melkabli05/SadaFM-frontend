import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ChatVoiceNote } from './chat-voice-note';

function mount(loadRecording = vi.fn()) {
  TestBed.configureTestingModule({ imports: [ChatVoiceNote] });
  const fixture = TestBed.createComponent(ChatVoiceNote);
  fixture.componentRef.setInput('loadRecording', loadRecording);
  fixture.componentRef.setInput('conversationId', 'chat-1');
  fixture.componentRef.setInput('durationMs', 1500);
  return fixture;
}

describe('ChatVoiceNote', () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the shared player and revokes its optimistic recording URL on destroy', async () => {
    const loadRecording = vi.fn();
    const fixture = mount(loadRecording);
    const recording = new Blob(['voice'], { type: 'audio/webm' });
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:chat-test');
    const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    try {
      fixture.componentRef.setInput('recording', recording);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-voice-player')).not.toBeNull();
      expect(await fixture.componentInstance.loadSource()).toBe('blob:chat-test');
      expect(loadRecording).not.toHaveBeenCalled();
      expect(createUrl).toHaveBeenCalledExactlyOnceWith(recording);
      fixture.destroy();
      expect(revokeUrl).toHaveBeenCalledExactlyOnceWith('blob:chat-test');
    } finally {
      createUrl.mockRestore();
      revokeUrl.mockRestore();
    }
  });

  it('requests remote audio only when loaded and cancels that request when destroyed', async () => {
    const loadRecording = vi.fn(
      (_conversationId: string, _messageId: string, signal: AbortSignal) =>
        new Promise<Blob>((_, reject) =>
          signal.addEventListener('abort', () => reject(signal.reason), { once: true }),
        ),
    );
    const fixture = mount(loadRecording);
    fixture.componentRef.setInput('messageId', 'message-1');
    fixture.detectChanges();
    expect(loadRecording).not.toHaveBeenCalled();
    const error = expect(fixture.componentInstance.loadSource()).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(loadRecording).toHaveBeenCalledExactlyOnceWith(
      'chat-1',
      'message-1',
      expect.any(AbortSignal),
    );
    fixture.destroy();
    await error;
  });
});
