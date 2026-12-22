import { DOCUMENT } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { ThemeService } from '../../../../core/services/theme';
import { AppButton } from '../../../../shared/ui/app-button/app-button';

export interface PrivacyTocSection {
  readonly id: string;
  readonly num: string;
  readonly label: string;
}

@Component({
  selector: 'app-privacy-page',
  imports: [
    RouterLink,
    RouterLinkActive,
    AppButton,
    MatCardModule,
    MatDividerModule,
    MatIconModule,
  ],
  templateUrl: './privacy-page.html',
  styleUrl: './privacy-page.scss',
})
export class PrivacyPage {
  private readonly document = inject(DOCUMENT);
  readonly theme = inject(ThemeService);

  readonly sections: readonly PrivacyTocSection[] = [
    { id: 'safeHeading', num: '01', label: 'Safe & private' },
    { id: 'collectHeading', num: '02', label: 'What we collect' },
    { id: 'useHeading', num: '03', label: 'How we use it' },
    { id: 'keepHeading', num: '04', label: 'Retention' },
    { id: 'rightsHeading', num: '05', label: 'Your rights' },
    { id: 'safetyHeading', num: '06', label: 'Account safety' },
    { id: 'youngHeading', num: '07', label: 'Younger users' },
    { id: 'updatesHeading', num: '08', label: 'Policy updates' },
  ];

  readonly themeToggleLabel = computed(() =>
    this.theme.isDark() ? 'Switch to light mode' : 'Switch to dark mode',
  );

  scrollToSection(id: string, event: Event): void {
    event.preventDefault();
    const target = this.document.getElementById(id);
    if (!target) return;
    const reduced =
      this.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;
    target.scrollIntoView({ behavior: reduced ? 'instant' : 'smooth', block: 'start' });
    if (target instanceof HTMLElement) {
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }
  }
}
