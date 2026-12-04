import { languageNameFor } from '../../../core/utils/language-codes';
import { localeForLanguage } from './engagement-content-packs';

export type EngagementLanguageSource = 'native' | 'speaking' | 'both';
export type EngagementTextDirection = 'ltr' | 'rtl';

export interface EngagementLanguageOption {
  readonly id: EngagementLanguageSource;
  readonly code: string;
  readonly label: string;
  readonly direction: EngagementTextDirection;
  readonly usesFallback: boolean;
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
  const locale = localeForLanguage(code);
  const languageName = languageNameFor(code);
  const contentLanguageName = languageNameFor(locale);
  const usesFallback = languageName.toLowerCase() !== contentLanguageName.toLowerCase();
  const sourceLabel = id === 'both' ? 'Native & speaking' : id === 'native' ? 'Native' : 'Speaking';

  return {
    id,
    code,
    label: `${sourceLabel} · ${languageName}${usesFallback ? ` · ${contentLanguageName} prompts` : ''}`,
    direction: locale === 'ar' ? 'rtl' : 'ltr',
    usesFallback,
  };
}

function sameLanguage(first: string, second: string): boolean {
  const normalize = (language: string) => language.split('-')[0]?.toLowerCase() ?? '';
  return normalize(first) !== '' && normalize(first) === normalize(second);
}
