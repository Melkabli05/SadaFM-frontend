import { DOCUMENT, isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
import { afterNextRender, Component, DestroyRef, inject, PLATFORM_ID } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatChipsModule, type MatChipListboxChange } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { EmptyState } from '../../../../shared/ui/empty-state/empty-state';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
import { PeopleFacade } from '../../store/people.facade';
import { PersonRow } from '../../ui/person-row/person-row';

@Component({
  selector: 'app-people-page',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    MatButtonModule,
    MatButtonToggleModule,
    MatChipsModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatMenuModule,
    MatTooltipModule,
    PersonRow,
    EmptyState,
    SkeletonLoader,
  ],
  templateUrl: './people-page.html',
  styleUrl: './people-page.scss',
})
export class PeoplePage {
  readonly facade = inject(PeopleFacade);
  readonly matchInfo =
    "Match fit uses the language and profile details available for both people. It doesn't measure anyone's language ability.";
  readonly skeletonSlots = [0, 1, 2, 3];
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly platformId = inject(PLATFORM_ID);

  constructor() {
    if (!isPlatformBrowser(this.platformId)) return;

    afterNextRender(() => {
      const position = this.facade.takeScrollPosition();
      if (!position) return;
      if (position.target === 'main') this.mainScroller()?.scrollTo({ top: position.top });
      else this.document.defaultView?.scrollTo(0, position.top);
    });

    this.destroyRef.onDestroy(() => {
      const scroller = this.mainScroller();
      const overflow = scroller && this.document.defaultView?.getComputedStyle(scroller).overflowY;
      if (
        scroller &&
        (overflow === 'auto' || overflow === 'scroll') &&
        scroller.scrollHeight > scroller.clientHeight
      ) {
        this.facade.rememberScrollPosition({ target: 'main', top: scroller.scrollTop });
        return;
      }
      this.facade.rememberScrollPosition({
        target: 'viewport',
        top: this.document.defaultView?.scrollY ?? 0,
      });
    });
  }

  selectQuickLanguage(event: MatChipListboxChange): void {
    this.facade.setSpokenLanguageFilter(event.value || null);
  }

  selectPeopleSection(section: string): void {
    if (section === 'connections') {
      this.facade.openConnections();
    } else if (section === 'for-you' || section === 'explore') {
      this.facade.selectView(section);
    }
  }

  private mainScroller(): HTMLElement | null {
    return this.document.querySelector<HTMLElement>('.app-drawer-content');
  }
}
