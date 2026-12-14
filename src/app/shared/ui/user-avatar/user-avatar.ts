import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  resource,
  signal,
} from "@angular/core";
import { avatarChipClassFor } from "../../utils/avatar-chip.utils";

export type UserAvatarSize = "xs" | "sm" | "md" | "lg" | "xl" | "2xl" | "3xl";

const SIZE_PX: Record<UserAvatarSize, number> = {
  xs: 24,
  sm: 32,
  md: 40,
  lg: 48,
  xl: 64,
  "2xl": 96,
  "3xl": 120,
};

/** First letter/number grapheme of a word, Unicode- and Arabic-safe. */
function firstLetter(word: string): string {
  const segmenter =
    typeof Intl !== "undefined" && "Segmenter" in Intl
      ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
      : null;
  const graphemes = segmenter
    ? Array.from(segmenter.segment(word), (part) => part.segment)
    : Array.from(word);
  return graphemes.find((grapheme) => /[\p{L}\p{N}]/u.test(grapheme)) ?? "";
}

/**
 * The one shared user avatar for SadaFM.
 *
 * Minimal API: `src`, `name`, `size`, `alt`. Renders the photo when
 * available (error falls back, and a new `src` retries). With a stable
 * seed, DiceBear generates the fallback locally; initials stay available
 * while it loads, when no seed is supplied, and if generation fails.
 *
 * Sizes: xs 24, sm 32, md 40, lg 48, xl 64, 2xl 96, 3xl 120 (px).
 * Omit `size` when the consumer styles the host itself (existing
 * surfaces such as the 44px user-list row keep their exact size).
 *
 * Composition: indicators (live dot, mic, type badge, crown) stay
 * outside the avatar — siblings positioned by the consumer's shell,
 * or projected with the `avatarBadge` attribute. The avatar itself
 * is never interactive; label the surrounding control.
 *
 * Decorative by default (`alt=""`); pass `alt` only when the photo
 * itself carries meaning not present in adjacent text.
 */
@Component({
  selector: "app-user-avatar",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: "user-avatar",
    "[class]": "sizeClass()",
  },
  templateUrl: "./user-avatar.html",
  styleUrl: "./user-avatar.scss",
})
export class UserAvatar {
  /** Photo URL. */
  readonly src = input<string | null | undefined>(null);
  /** @deprecated Use `src`. Kept for existing consumers. */
  readonly avatarUrl = input<string | null | undefined>(null);
  /** Display name used to derive fallback initials. */
  readonly name = input("");
  readonly size = input<UserAvatarSize | null>(null);
  readonly alt = input("");
  /** Explicit fallback text; takes precedence over name-derived initials. */
  readonly fallbackText = input("");
  /** 1 = first initial only, 2 = first + second word initials (profile). */
  readonly initialCount = input<1 | 2>(1);
  /** Explicit avatar-chip-* class; takes precedence over seed. */
  readonly chipClass = input("");
  /** Stable id used for the generated fallback and chip colour. */
  readonly seed = input("");
  readonly loading = input<"eager" | "lazy">("eager");

  private readonly failedPhotoUrl = signal<string | null>(null);
  private readonly failedGeneratedUrl = signal<string | null>(null);
  private readonly canGenerate = signal(false);

  private readonly visiblePhotoUrl = computed(() => {
    const url = this.src() ?? this.avatarUrl();
    return url && this.failedPhotoUrl() !== url ? url : null;
  });

  private readonly generatedAvatar = resource({
    params: () =>
      this.canGenerate() && !this.visiblePhotoUrl()
        ? this.seed().trim() || undefined
        : undefined,
    loader: async ({ params: seed }) => {
      const { createLoreleiAvatar } = await import("./lorelei-avatar");
      return createLoreleiAvatar(seed);
    },
  });

  readonly visibleAvatarUrl = computed(() => {
    const photo = this.visiblePhotoUrl();
    if (photo) return photo;
    const generated = this.generatedAvatar.hasValue()
      ? this.generatedAvatar.value()
      : null;
    return generated && this.failedGeneratedUrl() !== generated
      ? generated
      : null;
  });

  readonly sizeClass = computed(() =>
    this.size() ? `avatar-size-${this.size()}` : "",
  );
  readonly sizePx = computed(() =>
    this.size() ? SIZE_PX[this.size() as UserAvatarSize] : null,
  );

  readonly resolvedFallback = computed(() => {
    const explicit = this.fallbackText().trim();
    if (explicit) return explicit;
    return this.name()
      .trim()
      .split(/\s+/)
      .map(firstLetter)
      .filter(Boolean)
      .slice(0, this.initialCount())
      .join("")
      .toUpperCase();
  });

  readonly resolvedChipClass = computed(() => {
    if (this.chipClass()) return this.chipClass();
    return this.seed() ? avatarChipClassFor(this.seed()) : "";
  });

  constructor() {
    // Use the same initial fallback during SSR and hydration, and leave the
    // generated-image chunk out of the path for avatars with a usable photo.
    afterNextRender(() => this.canGenerate.set(true));
  }

  onImageError(url: string): void {
    if (url === this.visiblePhotoUrl()) {
      this.failedPhotoUrl.set(url);
    } else if (url === this.visibleAvatarUrl()) {
      this.failedGeneratedUrl.set(url);
    }
  }
}
