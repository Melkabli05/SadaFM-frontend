import { BreakpointObserver } from '@angular/cdk/layout';
import { DOCUMENT, isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  inject,
  PLATFORM_ID,
  Injector,
  effect,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { ChatsAvailability } from '../../../../core/services/chats-availability';
import { FilterTrigger } from '../../../../shared/ui/filter-trigger/filter-trigger';
import { EmptyState } from '../../../../shared/ui/empty-state/empty-state';
import { SearchField } from '../../../../shared/ui/search-field/search-field';
import { PageHeader } from '../../../../shared/ui/page-header/page-header';
import {
  FilterChipRow,
  type FilterChipOption,
} from '../../../../shared/ui/filter-chip-row/filter-chip-row';
import {
  SegmentedControl,
  type SegmentedOption,
} from '../../../../shared/ui/segmented-control/segmented-control';
import { LoadingIndicator } from '../../../../shared/ui/loading-indicator/loading-indicator';
import { PeopleFacade } from '../../store/people.facade';
import { type PeopleView } from '../../store/people.store';
import {
  PeopleLanguageFilters,
  type PeopleLanguageFiltersData,
  type PeopleLanguageFiltersValue,
} from '../../ui/people-language-filters/people-language-filters';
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
    PersonRow,
    EmptyState,
    SearchField,
    PageHeader,
    FilterTrigger,
    LoadingIndicator,
  ],
  templateUrl: './people-page.html',
  styleUrl: './people-page.scss',
})
export class PeoplePage {
  readonly facade = inject(PeopleFacade);
  readonly chats = inject(ChatsAvailability);
  readonly matchInfo =
    "Match fit uses the language and profile details available for both people. It doesn't measure anyone's language ability.";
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
  readonly showQuickLanguageFilters = computed(
    () =>
      this.facade.view() === 'for-you' &&
      !this.facade.hasQuery() &&
      this.facade.quickSpokenLanguageOptions().length > 0,
  );
  readonly showAppliedSpokenFilter = computed(() => {
    const code = this.facade.spokenLanguageFilter();
    return (
      !!code &&
      !this.facade.hasQuery() &&
      (!this.showQuickLanguageFilters() ||
        !this.facade.quickSpokenLanguageOptions().some((option) => option.code === code))
    );
  });
  private readonly dialog = inject(MatDialog);
  private readonly bottomSheet = inject(MatBottomSheet);
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly injector = inject(Injector);
  private readonly filterTrigger = viewChild(FilterTrigger);
  private readonly restorePending = signal(true);
  private previousView = this.facade.view();
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly platformId = inject(PLATFORM_ID);

  constructor() {
    if (!isPlatformBrowser(this.platformId)) return;

    effect(() => {
      const view = this.facade.view();
      if (this.previousView !== view) {
        untracked(() => this.rememberScroll(this.previousView));
        this.previousView = view;
        this.restorePending.set(true);
      }
      if (!this.restorePending() || this.facade.loading()) return;
      afterNextRender(
        () => {
          if (this.destroyRef.destroyed || this.facade.view() !== view || !this.restorePending()) {
            return;
          }
          this.restorePending.set(false);
          const position = this.facade.takeScrollPosition(view);
          if (!position && !this.mainScroller()) return;
          if (position?.target !== 'viewport' && this.mainScroller()) {
            this.mainScroller()?.scrollTo({ top: position?.top ?? 0 });
          } else {
            this.document.defaultView?.scrollTo(0, position?.top ?? 0);
          }
        },
        { injector: this.injector },
      );
    });
    this.destroyRef.onDestroy(() => this.rememberScroll(this.facade.view()));
  }

  private rememberScroll(view: PeopleView): void {
    const scroller = this.mainScroller();
    const overflow = scroller && this.document.defaultView?.getComputedStyle(scroller).overflowY;
    if (scroller && (overflow === 'auto' || overflow === 'scroll')) {
      this.facade.rememberScrollPosition({ target: 'main', top: scroller.scrollTop }, view);
      return;
    }
    this.facade.rememberScrollPosition(
      { target: 'viewport', top: this.document.defaultView?.scrollY ?? 0 },
      view,
    );
  }

  searchPeople(query: string): void {
    this.facade.setQuery(query);
  }

  openFilters(): void {
    const data: PeopleLanguageFiltersData = {
      value: {
        spoken: this.facade.spokenLanguageFilter(),
        learning: this.facade.learningLanguageFilter(),
      },
      spokenOptions: this.filterOptions(
        this.facade.spokenLanguageOptions(),
        this.facade.spokenLanguageFilter(),
        this.facade.spokenLanguageFilterLabel(),
      ),
      learningOptions: this.filterOptions(
        this.facade.learningLanguageOptions(),
        this.facade.learningLanguageFilter(),
        this.facade.learningLanguageFilterLabel(),
      ),
    };
    const mobile = this.breakpoints.isMatched('(max-width: 47.99rem)');
    const result = mobile
      ? this.bottomSheet
          .open<PeopleLanguageFilters, PeopleLanguageFiltersData, PeopleLanguageFiltersValue>(
            PeopleLanguageFilters,
            {
              data,
              ariaLabel: 'Filters',
              autoFocus: 'dialog',
              panelClass: 'sada-people-filters-sheet',
            },
          )
          .afterDismissed()
      : this.dialog
          .open<PeopleLanguageFilters, PeopleLanguageFiltersData, PeopleLanguageFiltersValue>(
            PeopleLanguageFilters,
            {
              data,
              ariaLabelledBy: 'peopleFiltersTitle',
              autoFocus: 'dialog',
              width: '440px',
              maxWidth: 'calc(100vw - 32px)',
            },
          )
          .afterClosed();
    result.subscribe((value) => {
      if (value && !this.destroyRef.destroyed && !this.facade.hasQuery()) {
        this.facade.setLanguageFilters(value.spoken, value.learning);
      }
    });
  }

  removeFilter(role: keyof PeopleLanguageFiltersValue): void {
    if (role === 'spoken') this.facade.setSpokenLanguageFilter(null);
    else this.facade.setLearningLanguageFilter(null);
    afterNextRender(() => this.filterTrigger()?.focus(), { injector: this.injector });
  }

  private filterOptions(
    options: readonly { code: string; label: string }[],
    current: string | null,
    label: string,
  ) {
    return current && !options.some(({ code }) => code === current)
      ? [...options, { code: current, label }]
      : options;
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
