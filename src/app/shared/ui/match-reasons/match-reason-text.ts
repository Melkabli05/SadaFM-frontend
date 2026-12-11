import type { MatchExplanation, MatchReason } from '../../../core/auth/auth.models';
import { languageNameFor } from '../../../core/utils/language-codes';
import {
  interestLabel,
  objectiveLabel,
} from '../../../features/profile/constants/profile-details.constants';

function joinList(values: readonly string[]): string {
  if (values.length <= 1) return values[0] ?? '';
  return `${values.slice(0, -1).join(', ')} and ${values[values.length - 1]}`;
}

/** One plain sentence per reason code; the backend sends codes and values, never prose. */
export function matchReasonText(reason: MatchReason): string {
  switch (reason.code) {
    case 'NATIVE_TARGET_MATCH':
      return `Speaks ${joinList(reason.values.map((code) => languageNameFor(code)))}, which you are learning`;
    case 'TARGET_NATIVE_MATCH':
      return `Learning ${joinList(reason.values.map((code) => languageNameFor(code)))}, which you speak`;
    case 'SIMILAR_LEVEL':
      return 'You are at a similar level in each other\u2019s languages';
    case 'SHARED_INTERESTS':
      return `You both like ${joinList(reason.values.map(interestLabel).map((label) => label.toLowerCase()))}`;
    case 'SHARED_OBJECTIVES':
      return `Learning for the same reason: ${joinList(reason.values.map(objectiveLabel).map((label) => label.toLowerCase()))}`;
    case 'AVAILABILITY_OVERLAP': {
      const hours = Number(reason.values[0] ?? '0');
      return `Usually free at the same time, about ${hours} hour${hours === 1 ? '' : 's'} a week`;
    }
  }
}

export function matchReasonTexts(
  explanation: MatchExplanation | null | undefined,
  limit?: number,
): readonly string[] {
  if (!explanation) return [];
  const texts = explanation.reasons.map(matchReasonText);
  return limit === undefined ? texts : texts.slice(0, limit);
}
