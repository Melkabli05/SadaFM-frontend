import { Dialog, DialogModule, type DialogRef } from '@angular/cdk/dialog';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Overlay } from '@angular/cdk/overlay';
import {
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  TemplateRef,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { map } from 'rxjs';
import type { GifItem } from '../../models/gif.model';
import { SearchField } from '../search-field/search-field';

@Component({
  selector: 'app-gif-picker-menu',
  imports: [DialogModule, MatButtonModule, MatTooltipModule, SearchField],
  styles: `
    :host {
      display: contents;
    }

    .gif-trigger-btn {
      flex-shrink: 0;
      min-inline-size: var(--touch-min);
      min-block-size: var(--touch-min);
      padding-inline: var(--sp-s);
      color: var(--mat-sys-primary);
      font-size: 0.8125rem;
    }

    .gif-trigger-btn[aria-expanded='true'] {
      background: var(--selected-bg);
      color: var(--selected-ink);
    }

    .gif-picker {
      display: flex;
      flex-direction: column;
      gap: var(--sp-s);
      inline-size: min(348px, calc(100dvw - 24px));
      max-block-size: min(440px, 85dvh);
      overflow-y: auto;
      padding: var(--sp-m);
      border-radius: var(--r-xl, 24px);
      border: 1px solid var(--mat-sys-outline-variant);
      background: var(--mat-sys-surface-container-low);
      color: var(--mat-sys-on-surface);
    }

    .gif-picker.is-sheet {
      inline-size: min(100dvw, 36rem);
      padding-block-end: max(var(--sp-m), env(safe-area-inset-bottom));
      border-end-start-radius: 0;
      border-end-end-radius: 0;
    }

    @media (prefers-reduced-motion: no-preference) {
      .gif-picker {
        animation: gif-picker-appear var(--motion-effects) var(--motion-standard-easing);
      }

      .gif-picker.is-sheet {
        animation-name: gif-sheet-appear;
        animation-duration: var(--motion-spatial);
      }
    }

    @keyframes gif-picker-appear {
      from {
        opacity: 0;
      }
    }

    @keyframes gif-sheet-appear {
      from {
        opacity: 0;
        transform: translateY(var(--sp-m));
      }
    }

    @media (min-width: 32rem) {
      .gif-picker.is-sheet .gif-grid {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }

    .gif-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--sp-s);
    }

    h2 {
      margin: 0;
      font-size: 1rem;
    }
    .gif-heading button {
      min-block-size: var(--touch-min);
    }

    .gif-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--sp-s);
      padding: var(--sp-xs);
    }

    .gif-tile {
      border: none;
      padding: 0;
      border-radius: var(--r-m);
      overflow: hidden;
      cursor: pointer;
      background: var(--mat-sys-surface-container);
      min-block-size: 72px;
      aspect-ratio: 1.6;
      color: var(--mat-sys-on-surface-variant);
      overflow-wrap: anywhere;
      display: grid;
      place-items: center;
    }

    .gif-tile:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
    }

    .gif-tile img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .gif-status {
      margin: 12px 0;
      text-align: center;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
  template: `
    <button
      #anchor
      matButton="text"
      type="button"
      class="gif-trigger-btn"
      aria-label="Choose a GIF"
      aria-haspopup="dialog"
      [attr.aria-expanded]="isOpen()"
      matTooltip="Choose GIF"
      (click)="open()"
    >
      GIF
    </button>

    <ng-template #panel>
      <section class="gif-picker" [class.is-sheet]="isSheet()">
        <header class="gif-heading">
          <h2>GIFs</h2>
          <button type="button" matButton="text" (click)="close()">Close</button>
        </header>
        <app-search-field
          placeholder="Search GIFs"
          ariaLabel="Search GIFs"
          [value]="query()"
          (valueChange)="onQueryChange($event)"
        />
        @if (loading()) {
          <p class="gif-status" role="status">Loading GIFs…</p>
        } @else if (error()) {
          <div class="gif-status">
            <p role="status">Couldn't load GIFs.</p>
            <button type="button" matButton="outlined" (click)="queryChange.emit(query())">
              Try again
            </button>
          </div>
        } @else if (results().length === 0) {
          <p class="gif-status" role="status">No GIFs found.</p>
        } @else {
          <div class="gif-grid">
            @for (item of results(); track item.id) {
              <button
                type="button"
                class="gif-tile"
                [attr.aria-label]="item.title || 'GIF'"
                (click)="onSelect(item)"
              >
                @if (previewFor(item); as preview) {
                  <img
                    [src]="preview"
                    alt=""
                    loading="lazy"
                    decoding="async"
                    referrerpolicy="no-referrer"
                  />
                } @else {
                  <span>{{ item.title || 'GIF' }}</span>
                }
              </button>
            }
          </div>
        }
      </section>
    </ng-template>
  `,
})
export class GifPickerMenu {
  private readonly trigger = viewChild.required<unknown, ElementRef<HTMLButtonElement>>('anchor', {
    read: ElementRef,
  });
  private readonly panel = viewChild.required<TemplateRef<unknown>>('panel');
  private readonly dialog = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly reduceMotion = toSignal(
    this.breakpoints
      .observe('(prefers-reduced-motion: reduce)')
      .pipe(map((state) => state.matches)),
    { initialValue: true },
  );
  private ref?: DialogRef;

  readonly results = input<readonly GifItem[]>([]);
  readonly loading = input(false);
  readonly error = input(false);
  readonly queryChange = output<string>();
  readonly selectGif = output<GifItem>();
  readonly query = signal('');
  readonly isOpen = signal(false);
  readonly isSheet = signal(false);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.close());
  }

  focusTrigger(): void {
    this.trigger().nativeElement.focus({ preventScroll: true });
  }

  open(): void {
    if (this.ref) return;
    const isSheet = this.breakpoints.isMatched('(max-width: 47.99rem)');
    this.isSheet.set(isSheet);
    const position = this.overlay.position();
    const positionStrategy = isSheet
      ? position.global().centerHorizontally().bottom()
      : position
          .flexibleConnectedTo(this.trigger())
          .withViewportMargin(8)
          .withPush(true)
          .withPositions([
            {
              originX: 'end',
              originY: 'top',
              overlayX: 'end',
              overlayY: 'bottom',
              offsetY: -8,
            },
            {
              originX: 'end',
              originY: 'bottom',
              overlayX: 'end',
              overlayY: 'top',
              offsetY: 8,
            },
          ]);
    const trigger = this.trigger().nativeElement;
    this.ref = this.dialog.open(this.panel(), {
      ariaLabel: 'Choose a GIF',
      ariaModal: true,
      autoFocus: isSheet ? 'dialog' : 'input',
      backdropClass: isSheet ? 'cdk-overlay-dark-backdrop' : 'cdk-overlay-transparent-backdrop',
      maxWidth: '100dvw',
      positionStrategy,
      restoreFocus: trigger,
    });
    this.isOpen.set(true);
    this.ref.closed.subscribe(() => {
      this.ref = undefined;
      this.isOpen.set(false);
    });
    if (this.results().length === 0 && !this.loading()) this.queryChange.emit(this.query());
  }

  close(): void {
    this.ref?.close();
  }

  previewFor(item: GifItem): string | undefined {
    return this.reduceMotion() ? item.stillUrl : item.previewUrl;
  }

  onQueryChange(value: string): void {
    this.query.set(value);
    this.queryChange.emit(value);
  }

  onSelect(item: GifItem): void {
    this.close();
    this.selectGif.emit(item);
  }
}
