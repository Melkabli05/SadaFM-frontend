import { Component, DestroyRef, inject, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { ChatsApi } from '../data-access/chats.api';
import { VoicePlayer } from '../../../shared/ui/voice-message/voice-player';

@Component({
  selector: 'app-chat-voice-note',
  imports: [VoicePlayer],
  template: `
    <app-voice-player
      [loadSource]="loadSource"
      [durationMs]="durationMs()"
      [waveform]="waveform()"
    />
  `,
})
export class ChatVoiceNote {
  private readonly api = inject(ChatsApi);
  private readonly destroyRef = inject(DestroyRef);
  private objectUrl: string | null = null;
  readonly conversationId = input.required<string>();
  readonly messageId = input<string | null>(null);
  readonly recording = input<Blob | undefined>();
  readonly durationMs = input.required<number>();
  readonly waveform = input<readonly number[]>([]);

  constructor() {
    this.destroyRef.onDestroy(() => this.releaseUrl());
  }

  readonly loadSource = async (): Promise<string> => {
    this.releaseUrl();
    const message = this.messageId();
    const local = this.recording();
    const room = this.conversationId();
    const blob =
      local ??
      (message
        ? await firstValueFrom(
            this.api.voice(room, message).pipe(takeUntilDestroyed(this.destroyRef)),
          )
        : null);
    if (!blob || room !== this.conversationId() || (message && message !== this.messageId())) {
      throw new Error('Voice note unavailable');
    }
    if (this.destroyRef.destroyed || !blob.size || !blob.type.startsWith('audio/')) {
      throw new Error('Voice note unavailable');
    }
    this.objectUrl = URL.createObjectURL(blob);
    return this.objectUrl;
  };

  private releaseUrl(): void {
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
  }
}
