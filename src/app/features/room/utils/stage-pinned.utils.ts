import type { CorrectionDiffPart, DiscussionMessage } from '../models/live-room.model';

export interface StagePinnedPresentation {
  readonly kindLabel: 'Phrase tip' | 'Stage note';
  readonly hasCorrection: boolean;
  readonly originalText: string;
  readonly correctedText: string;
  readonly tipText: string | null;
  readonly bodyText: string;
  readonly canExpand: boolean;
  readonly ariaLabel: string;
}

const EXPAND_CHAR_THRESHOLD = 130;
const EXPAND_LINE_THRESHOLD = 3;

function joinCorrectionParts(parts: readonly CorrectionDiffPart[]): string {
  return parts
    .map((part) => part.text.trim())
    .filter((part) => part.length > 0)
    .join(' ');
}

export function buildStagePinnedPresentation(pinned: DiscussionMessage): StagePinnedPresentation {
  const author = pinned.author.trim() || 'Speaker';
  const correction = pinned.correction;
  if (correction) {
    const originalText = joinCorrectionParts(correction.originalParts);
    const correctedText = joinCorrectionParts(correction.correctedParts);
    const tipText = correction.tip?.trim() || null;
    const summary = correctedText
      ? `${originalText ? `${originalText} to ` : ''}${correctedText}`
      : pinned.text.trim();
    return {
      kindLabel: 'Phrase tip',
      hasCorrection: true,
      originalText,
      correctedText,
      tipText,
      bodyText: pinned.text.trim(),
      canExpand: false,
      ariaLabel: `Pinned phrase tip from ${author}: ${summary}`,
    };
  }

  const bodyText = pinned.text.trim();
  const lineCount = bodyText ? bodyText.split(/\r?\n/).length : 0;
  return {
    kindLabel: 'Stage note',
    hasCorrection: false,
    originalText: '',
    correctedText: '',
    tipText: null,
    bodyText,
    canExpand: bodyText.length > EXPAND_CHAR_THRESHOLD || lineCount >= EXPAND_LINE_THRESHOLD,
    ariaLabel: `Pinned stage note from ${author}: ${bodyText}`,
  };
}
