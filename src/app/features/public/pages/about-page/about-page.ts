import { Component, computed, inject } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { ThemeService } from '../../../../core/services/theme';
import { AppButton } from '../../../../shared/ui/app-button/app-button';

@Component({
  selector: 'app-about-page',
  imports: [
    RouterLink,
    RouterLinkActive,
    AppButton,
    MatCardModule,
    MatDividerModule,
    MatIconModule,
  ],
  templateUrl: './about-page.html',
  styleUrl: './about-page.scss',
})
export class AboutPage {
  readonly theme = inject(ThemeService);

  readonly themeToggleLabel = computed(() =>
    this.theme.isDark() ? 'Switch to light mode' : 'Switch to dark mode',
  );
}
