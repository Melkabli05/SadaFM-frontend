import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { languageNameFor } from '../../../core/utils/language-codes';
import { LanguageChip, type LanguageChipVariant } from '../language-chip/language-chip';

export type LanguageSummaryCodes = string | readonly string[] | null | undefined;

function normalizeCodes(codes: LanguageSummaryCodes): readonly string[] {
  const list = typeof codes === 'string' ? [codes] : (codes ?? []);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of list) {
    const code = raw?.trim();
    if (!code) continue;
    const key = code.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(code);
  }
  return result;
}

function joinNames(codes: readonly string[]): string | null {
  if (!codes.length) return null;
  return codes.map((code) => languageNameFor(code)).join(', ');
}

/**
 * Compact language-exchange summary: Speaks X ⇄ Learning Y.
 *
 * Minimal API: `speaks` and `learning` language code(s) — a single
 * code or a list, joined into one chip per side ("Spanish, French").
 * Names resolve through `languageNameFor()`; `speaksLabel` /
 * `learningLabel` override the joined names when the caller already
 * has localized display text. `variant` is passed to both chips
 * (`capsule` by default, `inline` for metadata lines), and
 * `extraCount` appends a muted "+N" for languages not shown.
 *
 * One side alone renders just that chip; no codes and no labels
 * renders nothing — a missing language is never fabricated. The role
 * words ("Speaks", "Learning") are visually hidden and the ⇄ glyph is
 * decorative, so assistive tech reads "Speaks Arabic learning
 * English" while sighted users see the compact pair. Chips truncate
 * with a title and isolate direction, so mixed RTL/LTR pairs lay out
 * with logical properties in either page direction.
 */
@Component({
  selector: 'app-language-summary',
  imports: [LanguageChip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './language-summary.html',
  styleUrl: './language-summary.scss',
})
export class LanguageSummary {
  /** Spoken/native language code(s), e.g. "ar" or ["ar", "fr"]. */
  readonly speaks = input<LanguageSummaryCodes>(null);
  /** Learning language code(s), e.g. "en" or ["en", "es"]. */
  readonly learning = input<LanguageSummaryCodes>(null);
  /** Explicit speaks text; takes precedence over the joined names. */
  readonly speaksLabel = input<string | null | undefined>(null);
  /** Explicit learning text; takes precedence over the joined names. */
  readonly learningLabel = input<string | null | undefined>(null);
  readonly variant = input<LanguageChipVariant>('capsule');
  /** Languages beyond the ones shown, rendered as "+N". */
  readonly extraCount = input(0);

  private readonly speaksCodes = computed(() => normalizeCodes(this.speaks()));
  private readonly learningCodes = computed(() => normalizeCodes(this.learning()));

  readonly speaksText = computed(() => this.speaksLabel()?.trim() || joinNames(this.speaksCodes()));
  readonly learningText = computed(
    () => this.learningLabel()?.trim() || joinNames(this.learningCodes()),
  );

  /** Single-code sides keep their `lang`; joined labels do not claim one. */
  readonly speaksCode = computed(() =>
    this.speaksCodes().length === 1 ? (this.speaksCodes()[0] ?? null) : null,
  );
  readonly learningCode = computed(() =>
    this.learningCodes().length === 1 ? (this.learningCodes()[0] ?? null) : null,
  );

  readonly hasAny = computed(() => !!(this.speaksText() || this.learningText()));
  readonly hasPair = computed(() => !!(this.speaksText() && this.learningText()));
}
