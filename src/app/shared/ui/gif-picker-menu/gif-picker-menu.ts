import { Component, input, output, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule, MatMenuTrigger } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import type { GifItem } from '../../models/voice-room.model';
import { SearchField } from '../search-field/search-field';

@Component({
  selector: 'app-gif-picker-menu',
  imports: [MatButtonModule, MatMenuModule, MatTooltipModule, SearchField],
  styles: `
    :host {
      display: contents;
    }

    .gif-trigger-btn {
      flex-shrink: 0;
      min-inline-size: var(--touch-min);
      min-block-size: var(--touch-min);
      padding-inline: var(--sp-s);
      color: var(--mat-sys-on-surface-variant);
      font-size: 0.75rem;
    }

    .gif-trigger-btn[aria-expanded='true'] {
      background: var(--mat-sys-secondary-container);
      color: var(--mat-sys-on-secondary-container);
    }

    .gif-picker {
      width: 280px;
      padding: 8px 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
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


    .gif-status {
      margin: 12px 0;
      text-align: center;
      font-size: 0.82rem;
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
      matButton="text"
      type="button"
      class="gif-trigger-btn"
      aria-label="Send a GIF"
      matTooltip="Send GIF"
      [matMenuTriggerFor]="gifPickerMenu"
      (menuOpened)="onOpen()"
    >
      GIF
    </button>

    <mat-menu #gifPickerMenu="matMenu" class="SadaFM-gif-menu" yPosition="above">
      <div
        class="gif-picker"
        tabindex="-1"
        (click)="$event.stopPropagation()"
        (keydown)="onKeydown($event)"
      >
        <app-search-field
          #gifSearchField
          placeholder="Search GIFs"
          ariaLabel="Search GIFs"
          [value]="query()"
          (valueChange)="onQueryChange($event)"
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
      </div>
    </mat-menu>
  `,
})
export class GifPickerMenu {
  private readonly trigger = viewChild<MatMenuTrigger>('gifMenuTrigger');
  private readonly searchFieldRef = viewChild<SearchField>('gifSearchField');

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
    this.searchFieldRef()?.focus();
  }

  onQueryChange(value: string): void {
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
