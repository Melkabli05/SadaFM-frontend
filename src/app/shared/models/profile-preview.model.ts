import type { SocialStatsResponse, UserProfileResponse } from '../../core/auth/auth.models';

export interface ProfilePreviewTarget {
  kind: 'host' | 'speaker' | 'listener' | 'member';
  muted?: boolean;
}

export interface HostProfileDialogData {
  target: ProfilePreviewTarget;
  profile: UserProfileResponse;
  stats: SocialStatsResponse;
  isYou: boolean;
  loadLiveAlertsMuted?: () => Promise<boolean>;
  onLiveAlertsMutedChange?: (muted: boolean) => Promise<boolean>;
  onBlock?: () => Promise<boolean>;
  onToggleFollow?: (follow: boolean) => Promise<boolean>;
}
