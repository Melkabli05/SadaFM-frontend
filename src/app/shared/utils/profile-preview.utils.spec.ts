import type { UserProfileResponse } from '../../core/auth/auth.models';
import { profileLanguageExchange, profilePreviewLanguages } from './profile-preview.utils';

const profile = (overrides: Partial<UserProfileResponse> = {}): UserProfileResponse => ({
  id: 'person-1',
  username: 'language_partner',
  displayName: 'Language Partner',
  createdAt: '2024-01-01T00:00:00Z',
  nativeLanguage: 'ar',
  nativeLanguages: ['ar'],
  learningLanguages: [],
  ...overrides,
});

describe('profile preview language helpers', () => {
  it('projects both backend language-match directions and candidate proficiency', () => {
    expect(
      profileLanguageExchange(
        profile({
          nativeLanguages: ['en', 'fr'],
          learningLanguages: [
            { languageCode: 'ar', proficiencyLevel: 'BEGINNER' },
            { languageCode: 'es', proficiencyLevel: 'INTERMEDIATE' },
          ],
          matchExplanation: {
            score: 55,
            reasons: [
              { code: 'NATIVE_TARGET_MATCH', values: ['en', 'fr'] },
              { code: 'TARGET_NATIVE_MATCH', values: ['ar'] },
              { code: 'SIMILAR_LEVEL', values: [] },
            ],
          },
        }),
      ),
    ).toEqual({
      theyCanHelpWith: [
        { code: 'en', name: 'English', descriptor: 'Native speaker' },
        { code: 'fr', name: 'French', descriptor: 'Native speaker' },
      ],
      youCanHelpWith: [{ code: 'ar', name: 'Arabic', descriptor: 'Beginner' }],
      similarLevels: true,
      score: 55,
    });
  });

  it('keeps a one-way language match one-way', () => {
    const result = profileLanguageExchange(
      profile({
        nativeLanguage: 'en',
        nativeLanguages: ['en'],
        matchExplanation: {
          score: 20,
          reasons: [{ code: 'NATIVE_TARGET_MATCH', values: ['en'] }],
        },
      }),
    );

    expect(result.theyCanHelpWith).toEqual([
      { code: 'en', name: 'English', descriptor: 'Native speaker' },
    ]);
    expect(result.youCanHelpWith).toEqual([]);
  });

  it('deduplicates spoken and learning languages and preserves language role labels', () => {
    expect(
      profilePreviewLanguages(
        profile({
          nativeLanguages: ['ar', 'en'],
          learningLanguages: [
            { languageCode: 'en', proficiencyLevel: 'ADVANCED' },
            { languageCode: 'fr', proficiencyLevel: 'INTERMEDIATE' },
          ],
        }),
      ),
    ).toEqual([
      { code: 'ar', name: 'Arabic', descriptor: 'Native', kind: 'native' },
      { code: 'en', name: 'English', descriptor: 'Native', kind: 'native' },
      { code: 'fr', name: 'French', descriptor: 'Intermediate', kind: 'learning' },
    ]);
  });

  it('returns no invented match when compatibility data is missing', () => {
    expect(profileLanguageExchange(profile())).toEqual({
      theyCanHelpWith: [],
      youCanHelpWith: [],
      similarLevels: false,
      score: null,
    });
  });
});
