import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { computeCorrectionDiff } from '../../../../shared/utils/correction-diff';
import type { DmReplyPreview } from '../../../dm/models/dm.models';

@Component({
  selector: 'app-chat-correction',
  imports: [MatIconModule, NgTemplateOutlet],
  templateUrl: './chat-correction.html',
  styleUrl: './chat-correction.scss',
})
export class ChatCorrection {
  readonly reply = input<DmReplyPreview | null>(null);
  readonly original = input<string | null>(null);
  readonly corrected = input.required<string>();
  readonly jump = output<string>();

  protected readonly diff = computed(() => {
    const quote = this.reply();
    if (quote?.deleted) return null;
    const snippet = quote?.kind === 'TEXT' ? quote.snippet : null;
    // The backend truncates a preview to 157 characters plus an ellipsis.
    // Never present the clipped tail as a genuine edit.
    const completeSnippet = snippet && snippet.length < 160 ? snippet : null;
    const original = this.original() ?? completeSnippet;
    if (!original) return null;
    const corrected = this.corrected();
    return computeCorrectionDiff(
      original,
      corrected,
      /\s/u.test(original + corrected) ? 'word' : 'grapheme',
    );
  });
}
