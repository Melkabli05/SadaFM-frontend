import type { UserProfileResponse } from '../../core/auth/auth.models';
import { languageNameFor } from '../../core/utils/language-codes';

export interface ProfilePreviewLanguage {
  readonly name: string;
  readonly descriptor: string;
  readonly kind: 'native' | 'learning';
}

export function profilePreviewLanguages(profile: UserProfileResponse): ProfilePreviewLanguage[] {
  const nativeCodes = [profile.nativeLanguage, ...profile.nativeLanguages];
  const seenLanguages = new Set<string>();
  const languages: ProfilePreviewLanguage[] = nativeCodes
    .filter((code) => {
      const key = code.trim().toLowerCase();
      if (!key || seenLanguages.has(key)) return false;
      seenLanguages.add(key);
      return true;
    })
    .map((code) => ({
      name: languageNameFor(code),
      descriptor: 'Native',
      kind: 'native',
    }));

  for (const entry of profile.learningLanguages) {
    const key = entry.languageCode.trim().toLowerCase();
    if (!key || seenLanguages.has(key)) continue;
    seenLanguages.add(key);
    const level = entry.proficiencyLevel
      ? `${entry.proficiencyLevel.charAt(0)}${entry.proficiencyLevel.slice(1).toLowerCase()}`
      : '';
    languages.push({
      name: languageNameFor(entry.languageCode),
      descriptor: level ? `Learning · ${level}` : 'Learning',
      kind: 'learning',
    });
  }
  return languages;
}

export function relationshipLabel(following: boolean, followsMe: boolean): string {
  if (following && followsMe) return 'You follow each other';
  if (followsMe) return 'Follows you';
  if (following) return 'You follow them';
  return '';
}
