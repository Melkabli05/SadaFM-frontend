import { NgClass, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenu, MatMenuModule } from '@angular/material/menu';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule, type TooltipPosition } from '@angular/material/tooltip';
import { RouterLink, type Params } from '@angular/router';

export type AppButtonVariant = 'primary' | 'tonal' | 'outlined' | 'text' | 'destructive';
export type AppButtonSize = 'compact' | 'regular';
export type AppButtonType = 'button' | 'submit';
export type AppButtonPopup = 'false' | 'true' | 'menu' | 'listbox' | 'tree' | 'grid' | 'dialog';
export type AppButtonIconPosition = 'start' | 'end';
export type AppButtonLinkTarget = '_self' | '_blank' | '_parent' | '_top';

type MatButtonAppearance = 'filled' | 'tonal' | 'outlined' | 'text';

/**
 * The one shared action button for SadaFM.
 *
 * Variants map onto the one app palette (tokens in app-button.scss,
 * mirrored for raw matButton anchors in _material-overrides.scss):
 * `primary` is filled primary/on-primary for the main CTA, `tonal` is
 * primary-container/on-primary-container for secondary actions,
 * `destructive` is filled in the error tokens, `outlined` is a quiet
 * surface with no outline, `text` is primary. All pill-shaped.
 * `lowEmphasis` drops a tonal button to the neutral surface treatment
 * (the old `.btn-neutral-tonal` / compact Following look) without
 * inventing another variant.
 *
 * `loading` and `busy` are the same state under both names the codebase
 * uses: the button disables, announces `aria-busy`, and swaps its icon
 * for a spinner while the projected label stays, so consumers keep
 * control of busy copy ("Saving…", "Joining…").
 *
 * Compact is the 36px row height from DESIGN.md section 7.8 and drops
 * its icon on very narrow rows, as the row actions did; regular keeps
 * the 48px touch target. The label is projected; `icon` is a Material
 * icon name rendered before it (or after it with `iconPosition="end"`).
 *
 * Supports native buttons and semantic anchor navigation (`href` or `routerLink`),
 * including icon-only actions with an accessible label. Menu triggers, chips
 * and selection toggles remain on their own Material primitives.
 * `buttonId`, `buttonClass` and `ariaPressed` exist so
 * composed actions (FollowButton) and existing ids/classes/specs keep
 * landing on the native button element.
 */
@Component({
  selector: 'app-button',
  imports: [NgClass, NgTemplateOutlet, MatButtonModule, MatIconModule, MatProgressSpinnerModule, MatMenuModule, MatTooltipModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.is-compact]': "size() === 'compact'",
    '[class.is-regular]': "size() === 'regular'",
    '[class.is-full-width]': 'fullWidth()',
    '[class.is-icon-only]': 'iconOnly()',
  },
  templateUrl: './app-button.html',
  styleUrl: './app-button.scss',
})
export class AppButton {
  readonly variant = input<AppButtonVariant>('primary');
  readonly size = input<AppButtonSize>('regular');
  readonly type = input<AppButtonType>('button');
  readonly href = input<string | null>(null);
  readonly routerLink = input<string | unknown[] | null>(null);
  readonly queryParams = input<Params | null>(null);
  readonly navigationInfo = input<unknown>(undefined);
  readonly target = input<AppButtonLinkTarget>('_self');
  readonly rel = input<string | null>(null);
  readonly iconOnly = input(false);
  /** Requests initial keyboard focus when the action is rendered in an overlay. */
  readonly focusInitial = input(false);
  readonly menu = input<MatMenu | null>(null);
  readonly tooltip = input<string | null>(null);
  readonly tooltipDisabled = input(false);
  readonly tooltipPosition = input<TooltipPosition>('below');
  /** Material icon name; omit for a label-only button. */
  readonly icon = input<string | null>(null);
  readonly iconPosition = input<AppButtonIconPosition>('start');
  readonly loading = input(false);
  /** Alias of `loading` for call sites that call the state busy. */
  readonly busy = input(false);
  readonly disabled = input(false);
  /** Neutral surface treatment for tonal buttons. */
  readonly lowEmphasis = input(false);
  readonly fullWidth = input(false);
  readonly ariaLabel = input<string | null>(null);
  readonly ariaHasPopup = input<AppButtonPopup | null>(null);
  readonly ariaPressed = input<boolean | null>(null);
  readonly buttonId = input<string | null>(null);
  /** Extra class(es) for the native button, e.g. legacy global hooks. */
  readonly buttonClass = input<string | null>(null);

  readonly clicked = output<MouseEvent>();

  readonly isLink = computed(() => this.href() !== null || this.routerLink() !== null);
  readonly isBusy = computed(() => this.loading() || this.busy());

  onLinkClick(event: MouseEvent): void {
    if (this.isDisabled()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    this.clicked.emit(event);
  }
  readonly isDisabled = computed(() => this.disabled() || this.isBusy());

  readonly appearance = computed<MatButtonAppearance>(() => {
    switch (this.variant()) {
      case 'tonal':
        return 'tonal';
      case 'outlined':
        return 'outlined';
      case 'text':
        return 'text';
      default:
        return 'filled';
    }
  });
}
