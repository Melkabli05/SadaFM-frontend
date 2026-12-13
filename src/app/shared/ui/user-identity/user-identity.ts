import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { UserAvatar, type UserAvatarSize } from '../user-avatar/user-avatar';

export type UserIdentityLayout = 'row' | 'compact' | 'stacked';

/**
 * The one shared user identity for SadaFM: avatar + display name +
 * optional @handle, with a projected meta slot.
 *
 * Minimal API: `name`, `handle`, `avatarSrc`, `avatarSize`, `layout`.
 * `avatarFallbackText`, `avatarChipClass`, `avatarSeed` and
 * `avatarLoading` pass through to `app-user-avatar` for surfaces that
 * already carry that data.
 *
 * Layouts:
 * - `row` (default): avatar beside a name / handle-or-meta column.
 * - `compact`: avatar beside name, handle and meta on one line
 *   (comments, mention options).
 * - `stacked`: avatar above a centred name (audience tiles).
 *
 * Projected content:
 * - `[identityMeta]`: extra meta after the handle — on the second
 *   line in `row`/`stacked`, inline in `compact` (role labels,
 *   "Profile", language, …). Include your own separator.
 * - `[identityAvatarBadge]`: indicator over the avatar corner
 *   (presence dot, hand-raised badge, …), positioned by the consumer
 *   against the avatar shell.
 *
 * The identity itself is never interactive; consumers wrap it in
 * their own link or button and label that control. The avatar is
 * decorative (`aria-hidden`) because the name sits next to it.
 * Names render in a `bdi` with `dir="auto"` and handles in a `bdi`
 * with `dir="ltr"`, both truncating with a `title`.
 *
 * Sizing and type follow the shared row conventions (40px avatar,
 * 16px name, 13px meta in `row`). Surfaces with an exact bespoke
 * size either pass `avatarSize` or set the `--user-identity-*`
 * custom properties on the host (`-avatar-size`, `-avatar-font-size`,
 * `-avatar-shell-padding`, `-avatar-background`, `-avatar-color`,
 * `-avatar-opacity`, `-avatar-font-weight`, `-gap`, `-copy-gap`,
 * `-copy-display`, `-name-size`, `-name-weight`, `-name-line-height`,
 * `-name-color`, `-name-decoration`, `-meta-size`, `-meta-color`)
 * instead of restyling internals.
 */
@Component({
  selector: 'app-user-identity',
  imports: [UserAvatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'user-identity',
    '[class]': 'hostClass()',
  },
  templateUrl: './user-identity.html',
  styleUrl: './user-identity.scss',
})
export class UserIdentity {
  /** Display name; also derives the avatar fallback initial. */
  readonly name = input('');
  /** Username, with or without the leading `@`. */
  readonly handle = input<string | null | undefined>(null);
  /** Avatar photo URL. */
  readonly avatarSrc = input<string | null | undefined>(null);
  /** Avatar size token; omit to size via `--user-identity-avatar-size`. */
  readonly avatarSize = input<UserAvatarSize | null>(null);
  readonly layout = input<UserIdentityLayout>('row');
  /** Explicit avatar fallback text; takes precedence over the name initial. */
  readonly avatarFallbackText = input('');
  /** Explicit avatar-chip-* class for the avatar face. */
  readonly avatarChipClass = input('');
  /** Stable id used to pick a deterministic avatar chip colour. */
  readonly avatarSeed = input('');
  readonly avatarLoading = input<'eager' | 'lazy'>('eager');

  readonly handleText = computed(() => {
    const handle = this.handle()?.trim().replace(/^@+/, '');
    return handle ? handle : null;
  });

  readonly hostClass = computed(
    () => `layout-${this.layout()}${this.avatarSize() ? ' has-avatar-size' : ''}`,
  );
}
