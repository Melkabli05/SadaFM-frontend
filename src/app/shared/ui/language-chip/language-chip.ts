import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { languageFlagFor, languageNameFor } from '../../../core/utils/language-codes';

export type LanguageChipTone = 'spoken' | 'learning' | 'neutral';
export type LanguageChipVariant = 'capsule' | 'inline';

/**
 * The one shared language label for SadaFM (DESIGN.md §7.8).
 *
 * Minimal API: `code` or `label`, plus `tone` and `variant`.
 * Pass `code` (e.g. "ar", "pt-BR") and the name is resolved through
 * `languageNameFor()`; pass `label` instead when the caller already has
 * display text (a localized name, or a joined summary such as
 * "Spanish, French") — `label` wins when both are set. With neither,
 * nothing renders: a missing language is never fabricated.
 *
 * `variant="capsule"` (default) is the content-sized spoken-container
 * capsule from the user-list row; `variant="inline"` is the compact
 * inline label for narrow rows and metadata lines, inheriting the
 * surrounding font size. `tone` picks the container pair: spoken
 * (primary), learning (tertiary) or neutral (surface).
 *
 * `showFlag` prepends the flag emoji from `languageFlagFor()` as
 * decoration (`aria-hidden`); the name always carries the meaning.
 *
 * Long labels truncate with a `title`; direction is isolated with
 * `dir="auto"` and logical properties, so RTL labels sit correctly in
 * LTR rows and vice versa. Consumers that need display typography can
 * override `--language-chip-font-size`, `--language-chip-line-height`,
 * `--language-chip-font-weight`, `--language-chip-padding`,
 * `--language-chip-max-inline-size` and (inline neutral)
 * `--language-chip-color` on
 * the host. The chip is never interactive; label the surrounding
 * control when it sits inside one.
 */
@Component({
  selector: 'app-language-chip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './language-chip.html',
  styleUrl: './language-chip.scss',
})
export class LanguageChip {
  /** Language code, e.g. "ar" or "pt-BR". Resolved via `languageNameFor()`. */
  readonly code = input<string | null | undefined>(null);
  /** Explicit display text; takes precedence over `code`. */
  readonly label = input<string | null | undefined>(null);
  readonly tone = input<LanguageChipTone>('spoken');
  readonly variant = input<LanguageChipVariant>('capsule');
  /** Decorative flag emoji before the name; requires `code`. */
  readonly showFlag = input(false);

  readonly resolvedLabel = computed<string | null>(() => {
    const explicit = this.label()?.trim();
    if (explicit) return explicit;
    const code = this.code()?.trim();
    // languageNameFor() falls back to "English" for a missing code, so
    // only call it with a real code; unknown codes pass through as-is.
    return code ? languageNameFor(code) : null;
  });

  readonly flag = computed<string | null>(() => {
    const code = this.code()?.trim();
    return this.showFlag() && code ? languageFlagFor(code) : null;
  });

  /** Base subtag for the `lang` attribute, e.g. "pt" for "pt-BR". */
  readonly lang = computed<string | null>(() => {
    const base = this.code()?.trim().split('-')[0]?.toLowerCase();
    return base || null;
  });
}
