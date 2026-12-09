import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

@Component({
  selector: 'app-user-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'user-avatar',
  },
  templateUrl: './user-avatar.html',
})
export class UserAvatar {
  readonly avatarUrl = input<string | null | undefined>(null);
  readonly fallbackText = input('');

  private readonly failedUrl = signal<string | null>(null);
  readonly visibleAvatarUrl = computed(() => {
    const url = this.avatarUrl();
    return url && this.failedUrl() !== url ? url : null;
  });

  onImageError(url: string): void {
    this.failedUrl.set(url);
  }
}
