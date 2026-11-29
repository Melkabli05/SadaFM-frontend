import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { ThemeService } from '../../core/services/theme';

@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink, MatButtonModule, MatIconModule],
  template: `
    <div class="home-shell">
      <header class="home-header">
        <a class="home-brand" routerLink="/" aria-label="Jtalk home">
          <img
            class="brand-mark"
            [src]="theme.isDark() ? 'brand/jtalk-mark-dark.svg' : 'brand/jtalk-mark.svg'"
            alt=""
            width="24"
            height="20"
            aria-hidden="true"
          />
          <span class="home-brand-name">Jtalk</span>
        </a>

        <div class="home-header-actions">
          <button
            matIconButton
            type="button"
            class="home-theme-btn"
            [attr.aria-label]="themeToggleLabel()"
            [attr.aria-pressed]="theme.isDark()"
            (click)="theme.toggle()"
          >
            <mat-icon aria-hidden="true">{{
              theme.isDark() ? 'light_mode' : 'dark_mode'
            }}</mat-icon>
          </button>
        </div>
      </header>

      <main id="main-content" class="home-main">
        <section class="home-hero" aria-labelledby="notFoundHeading">
          <p class="home-status">
            <span>404</span>
            <span class="home-dot" aria-hidden="true">·</span>
            <span class="home-status-count">Page not found</span>
          </p>

          <h1 id="notFoundHeading" class="home-headline">
            <span class="home-title-light">We couldn't find</span>{{ ' '
            }}<span class="home-title-heavy">that page.</span>
          </h1>

          <p class="home-lead">
            The link may be mistyped or the page no longer exists on Jtalk.
          </p>

          <div class="home-actions">
            <a matButton="tonal" routerLink="/" class="btn-lg-pill home-primary-btn">
              <mat-icon aria-hidden="true">arrow_back</mat-icon>
              <span>Back to Jtalk home</span>
            </a>
          </div>
        </section>
      </main>

      <footer class="home-footer">
        <div class="home-footer-inner">
          <div class="home-footer-left">
            <span class="home-footer-note">Jtalk · Language speaking practice rooms</span>
          </div>
        </div>
      </footer>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
  `,
})
export class NotFoundPage {
  readonly theme = inject(ThemeService);
  readonly themeToggleLabel = computed(() =>
    this.theme.isDark() ? 'Switch to light mode' : 'Switch to dark mode',
  );
}
