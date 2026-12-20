import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import type { RecordedVoiceNote } from '../../../dm/models/dm.models';
import { voiceTime } from '../../../../shared/ui/voice-message/voice-player';
import { ChatVoiceNote } from '../chat-voice-note/chat-voice-note';

@Component({
  selector: 'app-chat-voice-dock',
  imports: [ChatVoiceNote, MatButtonModule, MatIconModule],
  templateUrl: './chat-voice-dock.html',
  styleUrl: './chat-voice-dock.scss',
})
export class ChatVoiceDock {
  readonly conversationId = input.required<string>();
  readonly state = input.required<'idle' | 'requesting' | 'recording' | 'stopping'>();
  readonly elapsedMs = input(0);
  readonly peaks = input<readonly number[]>([]);
  readonly draft = input<RecordedVoiceNote | null>(null);
  readonly uploading = input(false);
  readonly loadRecording =
    input.required<
      (conversationId: string, messageId: string, signal: AbortSignal) => Promise<Blob>
    >();
  readonly cancelRecording = output<void>();
  readonly discard = output<void>();
  readonly stopRecording = output<void>();
  readonly send = output<void>();

  protected readonly timer = computed(() => voiceTime(this.elapsedMs() / 1000));
  protected readonly waveform = computed(
    () => this.draft()?.waveform.map((peak) => peak / 100) ?? [],
  );
  protected readonly bars = computed(() => this.peaks().slice(-24));
  protected readonly primaryDisabled = computed(() =>
    this.draft() ? this.uploading() : this.state() !== 'recording',
  );
  protected readonly primaryLabel = computed(() =>
    this.draft()
      ? this.uploading()
        ? 'Sending voice note'
        : 'Send voice note'
      : this.state() === 'stopping'
        ? 'Preparing voice preview'
        : 'Stop recording',
  );

  protected activatePrimary(): void {
    if (this.primaryDisabled()) return;
    if (this.draft()) this.send.emit();
    else this.stopRecording.emit();
  }

  protected activateSecondary(): void {
    if (this.uploading()) return;
    if (this.draft()) this.discard.emit();
    else this.cancelRecording.emit();
  }
}
