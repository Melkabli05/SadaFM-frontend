import { Component, type ElementRef, input, output, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule, MatMenuTrigger } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import type { GifItem } from '../../models/voice-room.model';

@Component({
  selector: 'app-gif-picker-menu',
  imports: [MatButtonModule, MatIconModule, MatMenuModule, MatTooltipModule],
  styles: `
    :host {
      display: contents;
    }

    .gif-trigger-btn {
      color: var(--mat-sys-on-surface-variant);
      flex-shrink: 0;
    }

    .gif-picker {
      width: 280px;
      padding: 8px 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .gif-search-input {
      width: 100%;
      box-sizing: border-box;
      padding: 7px 10px;
      border-radius: 10px;
      border: 1px solid var(--mat-sys-outline-variant);
      background: var(--mat-sys-surface-container-low);
      color: var(--mat-sys-on-surface);
      font-size: max(1rem, 16px);
      outline: none;
    }

    .gif-search-input:focus-visible {
      border-color: var(--mat-sys-primary);
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 1px;
    }

    .gif-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 6px;
      padding: 2px;
      max-height: 240px;
      overflow-y: auto;
    }

    .gif-tile {
      border: none;
      padding: 0;
      border-radius: 8px;
      overflow: hidden;
      cursor: pointer;
      background: var(--mat-sys-surface-container);
      height: 92px;
    }

    .gif-tile img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .gif-tile:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
    }

    .gif-status {
      margin: 12px 0;
      text-align: center;
      font-size: 0.82rem;
      color: var(--mat-sys-on-surface-variant);
    }

    .gif-attribution {
      margin: 2px 0 0;
      text-align: end;
      font-size: 0.7rem;
      color: var(--mat-sys-on-surface-variant);
    }

    @media (max-width: 47.99rem) {
      .gif-picker {
        width: auto;
      }

      .gif-grid {
        grid-template-columns: repeat(3, 1fr);
        max-height: min(48dvh, 360px);
      }
    }
  `,
  template: `
    <button
      #gifMenuTrigger="matMenuTrigger"
      matIconButton
      type="button"
      class="gif-trigger-btn"
      aria-label="Send a GIF"
      matTooltip="Send GIF"
      [matMenuTriggerFor]="gifPickerMenu"
      (menuOpened)="onOpen()"
    >
      <mat-icon>gif_box</mat-icon>
    </button>

    <mat-menu #gifPickerMenu="matMenu" class="SadaFM-gif-menu" yPosition="above">
      <div
        class="gif-picker"
        tabindex="-1"
        (click)="$event.stopPropagation()"
        (keydown)="onKeydown($event)"
      >
        <input
          #gifSearchInput
          type="search"
          class="gif-search-input"
          [value]="query()"
          (input)="onQueryInput($event)"
          placeholder="Search KLIPY"
          aria-label="Search KLIPY"
          autocomplete="off"
        />
        @if (loading()) {
          <p class="gif-status">Loading GIFs…</p>
        } @else if (error() && results().length === 0) {
          <p class="gif-status">Couldn't load GIFs.</p>
        } @else if (results().length === 0) {
          <p class="gif-status">No GIFs found.</p>
        } @else {
          <div class="gif-grid">
            @for (item of results(); track item.id) {
              <button
                type="button"
                class="gif-tile"
                [attr.aria-label]="item.title || 'GIF'"
                (click)="onSelect(item)"
              >
                <img
                  [src]="item.previewUrl"
                  [alt]="item.title || 'GIF'"
                  loading="lazy"
                  referrerpolicy="no-referrer"
                />
              </button>
            }
          </div>
        }
        <p class="gif-attribution">Powered by KLIPY</p>
      </div>
    </mat-menu>
  `,
})
export class GifPickerMenu {
  private readonly trigger = viewChild<MatMenuTrigger>('gifMenuTrigger');
  private readonly searchInputRef = viewChild<ElementRef<HTMLInputElement>>('gifSearchInput');

  readonly results = input<readonly GifItem[]>([]);
  readonly loading = input(false);
  readonly error = input(false);

  readonly queryChange = output<string>();
  readonly selectGif = output<GifItem>();

  readonly query = signal('');

  onOpen(): void {
    if (this.results().length === 0 && this.query().length === 0) {
      this.queryChange.emit('');
    }
    this.searchInputRef()?.nativeElement.focus();
  }

  onQueryInput(event: Event): void {
    const value = event.target instanceof HTMLInputElement ? event.target.value : '';
    this.query.set(value);
    this.queryChange.emit(value);
  }

  onSelect(item: GifItem): void {
    this.selectGif.emit(item);
    this.trigger()?.closeMenu();
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.trigger()?.closeMenu();
      return;
    }
    event.stopPropagation();
  }
}
