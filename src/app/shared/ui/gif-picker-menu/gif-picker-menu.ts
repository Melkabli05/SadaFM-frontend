import { NgTemplateOutlet } from '@angular/common';
import { Dialog, DialogModule, type DialogRef } from '@angular/cdk/dialog';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Overlay, type GlobalPositionStrategy } from '@angular/cdk/overlay';
import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  TemplateRef,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatIconModule } from '@angular/material/icon';
import type { GifItem } from '../../models/gif.model';
import { SearchField } from '../search-field/search-field';

@Component({
  selector: 'app-gif-picker-menu',
  imports: [
    NgTemplateOutlet,
    DialogModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    SearchField,
  ],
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
      max-block-size: min(30rem, 85dvh);
      min-block-size: 0;
      box-sizing: border-box;
      overflow: hidden;
      padding: var(--sp-m);
      border-radius: var(--r-xl, 24px);
      border: 1px solid var(--mat-sys-outline-variant);
      background: var(--mat-sys-surface-container-low);
      color: var(--mat-sys-on-surface);
    }

    .gif-picker.is-sheet {
      inline-size: min(100dvw, 36rem);
      max-block-size: min(34rem, calc(var(--gif-viewport-height, 100dvh) - var(--sp-m)));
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

    .gif-controls {
      display: grid;
      gap: var(--sp-xs);
      flex-shrink: 0;
    }

    .gif-search-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) var(--touch-min);
      align-items: center;
      gap: var(--sp-xs);
    }

    .gif-shortcuts {
      display: flex;
      flex-wrap: wrap;
      gap: var(--sp-xs);
    }

    .gif-shortcuts button {
      min-block-size: var(--touch-min);
      padding-inline: var(--sp-s);
      background: var(--mat-sys-surface-container);
      color: var(--mat-sys-on-surface);
    }

    .gif-shortcuts button[aria-pressed='true'] {
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
    }

    .gif-results {
      overflow-y: auto;
      min-block-size: 0;
      overscroll-behavior: contain;
    }

    .gif-results h2 {
      margin: var(--sp-xs) var(--sp-xs) var(--sp-xxs);
      font: var(--mat-sys-label-large);
      color: var(--mat-sys-on-surface-variant);
    }

    .gif-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--sp-s);
      padding: var(--sp-xs);
    }

    .gif-grid.gif-recents {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }

    .gif-recents .gif-tile {
      min-block-size: var(--touch-min);
      aspect-ratio: 1;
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
      object-fit: contain;
      display: block;
    }
    .gif-tile span {
      padding: var(--sp-xs);
      font: var(--mat-sys-body-small);
      overflow: hidden;
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 3;
    }
    .gif-tile:active {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: -2px;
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
      (click)="open($event)"
    >
      GIF
    </button>

    <ng-template #panel>
      <section class="gif-picker" [class.is-sheet]="isSheet()">
        <header class="gif-controls">
          <div class="gif-search-row">
            <app-search-field
              class="search-field--tonal"
              appearance="fill"
              placeholder="Search GIFs"
              ariaLabel="Search GIFs"
              [value]="query()"
              (valueChange)="onQueryChange($event)"
            />
            <button matIconButton type="button" aria-label="Close GIF picker" (click)="close()">
              <mat-icon aria-hidden="true">close</mat-icon>
            </button>
          </div>
          <div class="gif-shortcuts" role="group" aria-label="Quick searches">
            @for (shortcut of shortcuts; track shortcut) {
              @let active = query().trim().toLowerCase() === shortcut.toLowerCase();
              <button
                matButton="text"
                type="button"
                [attr.aria-pressed]="active"
                (click)="onQueryChange(active ? '' : shortcut)"
              >
                {{ shortcut }}
              </button>
            }
          </div>
        </header>
        <div class="gif-results" #resultList>
          @if (recent().length && !query().trim()) {
            <h2>Recently sent</h2>
            <div class="gif-grid gif-recents">
              @for (item of recent(); track item.id) {
                <ng-container
                  [ngTemplateOutlet]="tile"
                  [ngTemplateOutletContext]="{ $implicit: item }"
                />
              }
            </div>
          }
          @if (
            !query().trim() && (loading() || error() || visibleResults().length || !recent().length)
          ) {
            <h2>Trending</h2>
          }
          @if (loading()) {
            <p class="gif-status" role="status">Loading GIFs…</p>
          } @else if (error()) {
            <div class="gif-status">
              <p role="status">Couldn't load GIFs.</p>
              <button type="button" matButton="outlined" (click)="queryChange.emit(query())">
                Try again
              </button>
            </div>
          } @else if (visibleResults().length === 0) {
            @if (!recent().length || query().trim()) {
              <p class="gif-status" role="status">No GIFs found. Try another search.</p>
            }
          } @else {
            <div class="gif-grid">
              @for (item of visibleResults(); track item.id) {
                <ng-container
                  [ngTemplateOutlet]="tile"
                  [ngTemplateOutletContext]="{ $implicit: item }"
                />
              }
            </div>
          }
        </div>
        <ng-template #tile let-item>
          <button
            type="button"
            class="gif-tile"
            [attr.aria-label]="item.title || 'GIF'"
            (click)="onSelect(item)"
          >
            @if (item.stillUrl && !failedPosters().has(item.stillUrl)) {
              <img
                [src]="item.stillUrl"
                alt=""
                loading="lazy"
                decoding="async"
                referrerpolicy="no-referrer"
                (error)="onPosterError(item.stillUrl)"
              />
            } @else {
              <span dir="auto">{{ item.title || 'GIF' }}</span>
            }
          </button>
        </ng-template>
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
  private readonly resultList = viewChild<ElementRef<HTMLElement>>('resultList');
  protected readonly shortcuts = ['Laugh', 'Thanks', 'Excited'] as const;
  readonly recent = input<readonly GifItem[]>([]);
  protected readonly visibleResults = computed(() => {
    if (this.query().trim() || !this.recent().length) return this.results();
    const recentIds = new Set(this.recent().map((item) => item.id));
    return this.results().filter((item) => !recentIds.has(item.id));
  });
  protected readonly failedPosters = signal<ReadonlySet<string>>(new Set());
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

  open(event?: MouseEvent): void {
    if (this.ref) return;
    const isSheet = this.breakpoints.isMatched('(max-width: 47.99rem)');
    this.isSheet.set(isSheet);
    const position = this.overlay.position();
    const mobilePosition = isSheet ? position.global().centerHorizontally().bottom() : null;
    const positionStrategy = mobilePosition
      ? mobilePosition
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
      autoFocus: 'dialog',
      backdropClass: isSheet ? 'cdk-overlay-dark-backdrop' : 'cdk-overlay-transparent-backdrop',
      maxWidth: '100dvw',
      positionStrategy,
      restoreFocus: event?.detail ? false : trigger,
    });
    this.failedPosters.set(new Set());
    this.isOpen.set(true);
    const stopWatching = mobilePosition ? this.followKeyboard(mobilePosition, trigger) : null;
    this.ref.closed.subscribe(() => {
      stopWatching?.();
      this.ref = undefined;
      this.isOpen.set(false);
    });
    this.onQueryChange('');
  }

  close(): void {
    this.ref?.close();
  }

  private followKeyboard(
    position: GlobalPositionStrategy,
    trigger: HTMLElement,
  ): (() => void) | null {
    const win = trigger.ownerDocument.defaultView;
    const viewport = win?.visualViewport;
    if (!win || !viewport || !this.ref) return null;
    const ref = this.ref;
    const update = () => {
      ref.overlayRef.overlayElement.style.setProperty(
        '--gif-viewport-height',
        `${viewport.height}px`,
      );
      position.bottom(`${Math.max(0, win.innerHeight - viewport.height - viewport.offsetTop)}px`);
      ref.overlayRef.updatePosition();
    };
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    update();
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }

  protected onPosterError(url: string): void {
    this.failedPosters.update((previous) => new Set([...previous, url]));
  }

  onQueryChange(value: string): void {
    this.query.set(value);
    this.resultList()?.nativeElement.scrollTo?.({ top: 0 });
    this.queryChange.emit(value);
  }

  onSelect(item: GifItem): void {
    this.close();
    this.selectGif.emit(item);
  }
}
