import { Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { ThemeService } from '../../core/services/theme';
import { AppButton } from '../../shared/ui/app-button/app-button';

@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink, AppButton],
  template: `
    <div class="home-shell">
      <a class="home-skip-link" href="#main-content">Skip to main content</a>
      <header class="home-header">
        <a class="home-brand" routerLink="/" aria-label="SadaFM home">
          <img
            class="brand-mark"
            [src]="theme.isDark() ? 'brand/SadaFM-mark-dark.svg' : 'brand/SadaFM-mark.svg'"
            alt=""
            width="24"
            height="20"
            aria-hidden="true"
          />
          <span class="home-brand-name"><span class="brand-sada">Sada</span><span class="brand-fm">FM</span></span>
        </a>

        <div class="home-header-actions">
          <app-button
            variant="text"
            type="button"
            buttonClass="home-theme-btn"
            [iconOnly]="true"
            [ariaLabel]="themeToggleLabel()"
            [ariaPressed]="theme.isDark()"
            [icon]="theme.isDark() ? 'light_mode' : 'dark_mode'"
            [tooltip]="themeToggleLabel()"
            (clicked)="theme.toggle()"
          />
        </div>
      </header>

      <main id="main-content" class="home-main">
        <section class="home-hero" aria-labelledby="notFoundHeading">
          <h1 id="notFoundHeading" class="home-headline">
            <span class="home-title-light">Page</span>{{ ' '
            }}<span class="home-title-heavy">not found.</span>
          </h1>

          <p class="home-lead">
            This link doesn't work or the page moved.
          </p>

          <div class="home-actions">
            <app-button
              variant="primary"
              [routerLink]="'/'"
              buttonClass="btn-lg-pill home-primary-btn"
              icon="arrow_back"
            >
              Go home
            </app-button>
          </div>
        </section>
      </main>

      <footer class="home-footer">
        <div class="home-footer-inner">
          <div class="home-footer-left">
            <span class="home-footer-note">SadaFM · Voice rooms for language practice</span>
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
