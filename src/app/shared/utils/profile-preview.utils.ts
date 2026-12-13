import type {
  MatchReason,
  MatchReasonCode,
  UserProfileResponse,
} from '../../core/auth/auth.models';
import { languageNameFor } from '../../core/utils/language-codes';

export interface ProfilePreviewLanguage {
  readonly code: string;
  readonly name: string;
  readonly descriptor: string;
  readonly kind: 'native' | 'learning';
}

export interface ProfileExchangeLanguage {
  readonly code: string;
  readonly name: string;
  readonly descriptor: string;
}

export interface ProfileLanguageExchange {
  readonly theyCanHelpWith: readonly ProfileExchangeLanguage[];
  readonly youCanHelpWith: readonly ProfileExchangeLanguage[];
  readonly similarLevels: boolean;
  readonly score: number | null;
}

function normalizedCode(code: string): string {
  return code.trim().toLowerCase();
}

function matchReasons(profile: UserProfileResponse): readonly MatchReason[] {
  const reasons = profile.matchExplanation?.reasons;
  return Array.isArray(reasons) ? reasons : [];
}

function reasonValues(profile: UserProfileResponse, code: MatchReasonCode): readonly string[] {
  return matchReasons(profile).find((reason) => reason.code === code)?.values ?? [];
}

export function profilePreviewLanguages(profile: UserProfileResponse): ProfilePreviewLanguage[] {
  const nativeCodes = [profile.nativeLanguage, ...profile.nativeLanguages];
  const seenLanguages = new Set<string>();
  const languages: ProfilePreviewLanguage[] = nativeCodes
    .filter((code) => {
      const key = normalizedCode(code);
      if (!key || seenLanguages.has(key)) return false;
      seenLanguages.add(key);
      return true;
    })
    .map((code) => ({
      code,
      name: languageNameFor(code),
      descriptor: 'Native',
      kind: 'native',
    }));

  for (const entry of profile.learningLanguages) {
    const key = normalizedCode(entry.languageCode);
    if (!key || seenLanguages.has(key)) continue;
    seenLanguages.add(key);
    const level = entry.proficiencyLevel
      ? `${entry.proficiencyLevel.charAt(0)}${entry.proficiencyLevel.slice(1).toLowerCase()}`
      : '';
    languages.push({
      code: entry.languageCode,
      name: languageNameFor(entry.languageCode),
      descriptor: level || 'Learning',
      kind: 'learning',
    });
  }
  return languages;
}

export function profileLanguageExchange(profile: UserProfileResponse): ProfileLanguageExchange {
  const nativeCodes = new Set(
    [profile.nativeLanguage, ...profile.nativeLanguages]
      .map(normalizedCode)
      .filter((code) => code.length > 0),
  );
  const learningLanguages = new Map(
    profile.learningLanguages.map((entry) => [normalizedCode(entry.languageCode), entry]),
  );
  const unique = (values: readonly string[]) => [...new Set(values.map(normalizedCode))];
  const theyCanHelpWith = unique(reasonValues(profile, 'NATIVE_TARGET_MATCH'))
    .filter((code) => nativeCodes.has(code))
    .map((code) => ({ code, name: languageNameFor(code), descriptor: 'Native speaker' }));
  const youCanHelpWith = unique(reasonValues(profile, 'TARGET_NATIVE_MATCH'))
    .filter((code) => learningLanguages.has(code))
    .map((code) => {
      const level = learningLanguages.get(code)?.proficiencyLevel;
      const descriptor = level ? `${level.charAt(0)}${level.slice(1).toLowerCase()}` : 'Learning';
      return { code, name: languageNameFor(code), descriptor };
    });
  const score = profile.matchExplanation?.score;

  return {
    theyCanHelpWith,
    youCanHelpWith,
    similarLevels: matchReasons(profile).some((reason) => reason.code === 'SIMILAR_LEVEL'),
    score: typeof score === 'number' && Number.isFinite(score) ? score : null,
  };
}

export function relationshipLabel(following: boolean, followsMe: boolean): string {
  if (following && followsMe) return 'You follow each other';
  if (followsMe) return 'Follows you';
  if (following) return 'You follow them';
  return '';
}
