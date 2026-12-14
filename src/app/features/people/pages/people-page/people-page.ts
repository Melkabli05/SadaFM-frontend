import { DOCUMENT, isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  inject,
  PLATFORM_ID,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { CountBadge } from '../../../../shared/ui/count-badge/count-badge';
import { EmptyState } from '../../../../shared/ui/empty-state/empty-state';
import { SearchField } from '../../../../shared/ui/search-field/search-field';
import { PageHeader } from '../../../../shared/ui/page-header/page-header';
import { SectionHeader } from '../../../../shared/ui/section-header/section-header';
import {
  FilterChipRow,
  type FilterChipOption,
} from '../../../../shared/ui/filter-chip-row/filter-chip-row';
import { SegmentedControl, type SegmentedOption } from '../../../../shared/ui/segmented-control/segmented-control';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
import { PeopleFacade } from '../../store/people.facade';
import { MatchInfoDialog } from '../../ui/match-info-dialog/match-info-dialog';
import { PersonRow } from '../../ui/person-row/person-row';

@Component({
  selector: 'app-people-page',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    MatButtonModule,
    SegmentedControl,
    FilterChipRow,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    PersonRow,
    EmptyState,
    SearchField,
    PageHeader,
    SectionHeader,
    CountBadge,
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
  readonly peopleSections: readonly SegmentedOption[] = [
    { value: 'for-you', label: 'For you' },
    { value: 'explore', label: 'Explore' },
    { value: 'connections', label: 'Connections' },
  ];
  readonly quickLanguageFilterOptions = computed<readonly FilterChipOption[]>(() => [
    { value: '', label: 'All' },
    ...this.facade
      .quickSpokenLanguageOptions()
      .map((language) => ({ value: language.code, label: language.label })),
  ]);
  private readonly dialog = inject(MatDialog);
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

  openMatchInfo(): void {
    this.dialog.open<MatchInfoDialog, string>(MatchInfoDialog, {
      data: this.matchInfo,
      width: '420px',
      maxWidth: 'calc(100vw - 32px)',
      ariaLabelledBy: 'matchInfoTitle',
    });
  }

  selectQuickLanguage(value: string): void {
    this.facade.setSpokenLanguageFilter(value || null);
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
