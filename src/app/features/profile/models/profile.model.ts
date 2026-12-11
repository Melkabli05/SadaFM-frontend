import type {
  LanguageType,
  ProficiencyLevel,
  ProfileSaveInput,
} from '../../../core/auth/auth.models';

export type ProfileConnectionList = 'followers' | 'following' | 'blocks';

export interface ProfileEditSaveEvent {
  readonly input: ProfileSaveInput;
  readonly avatarBlob: Blob | null;
}

export interface ProfileLanguageEditorData {
  readonly mode: 'add' | 'edit';
  readonly existingCodes: readonly string[];
  readonly primaryNativeCode: string;
  readonly initialCode?: string;
  readonly initialRole?: LanguageType;
  readonly initialLevel?: ProficiencyLevel;
  readonly allowNativeRole?: boolean;
}

export interface ProfileLanguageEditorResult {
  readonly code: string;
  readonly role: LanguageType;
  readonly level: ProficiencyLevel | null;
}

export interface ProfileServerFieldErrors {
  readonly username?: string | null;
  readonly displayName?: string | null;
  readonly bio?: string | null;
  readonly countryCode?: string | null;
  readonly avatar?: string | null;
  readonly languages?: string | null;
}

export type ProfileSectionId = 'identity' | 'languages' | 'location' | 'about' | 'details';

export interface ProfileLanguageDraft {
  readonly code: string;
  readonly role: LanguageType;
  readonly isPrimaryNative: boolean;
  readonly level: ProficiencyLevel | null;
}

