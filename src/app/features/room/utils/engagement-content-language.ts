import { languageNameFor } from '../../../core/utils/language-codes';

export type EngagementLanguageSource = 'native' | 'speaking' | 'both';
export type EngagementTextDirection = 'ltr' | 'rtl';

export interface EngagementLanguageOption {
  readonly id: EngagementLanguageSource;
  readonly code: string;
  readonly label: string;
  readonly direction: EngagementTextDirection;
}

export function engagementLanguageOptions(
  nativeLanguage: string,
  speakingLanguage: string,
): readonly EngagementLanguageOption[] {
  const nativeCode = nativeLanguage.trim();
  const speakingCode = speakingLanguage.trim();

  if (!nativeCode && !speakingCode) return [createLanguageOption('both', 'en')];
  if (!nativeCode) return [createLanguageOption('speaking', speakingCode)];
  if (!speakingCode) return [createLanguageOption('native', nativeCode)];
  if (sameLanguage(nativeCode, speakingCode)) {
    return [createLanguageOption('both', speakingCode)];
  }

  return [
    createLanguageOption('native', nativeCode),
    createLanguageOption('speaking', speakingCode),
  ];
}

function createLanguageOption(
  id: EngagementLanguageSource,
  code: string,
): EngagementLanguageOption {
  const languageCode = code.trim().toLowerCase().split('-')[0] ?? '';
  const languageName = languageNameFor(code);
  const sourceLabel = id === 'both' ? 'Native & speaking' : id === 'native' ? 'Native' : 'Speaking';

  return {
    id,
    code,
    label: `${sourceLabel} · ${languageName}`,
    direction: languageCode === 'ar' ? 'rtl' : 'ltr',
  };
}

function sameLanguage(first: string, second: string): boolean {
  const normalize = (language: string) => language.split('-')[0]?.toLowerCase() ?? '';
  return normalize(first) !== '' && normalize(first) === normalize(second);
}
