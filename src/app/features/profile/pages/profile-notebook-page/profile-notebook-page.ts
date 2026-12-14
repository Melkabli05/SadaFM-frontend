import { DOCUMENT } from '@angular/common';
import { afterNextRender, Component, computed, effect, inject, Injector, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Router, RouterLink } from '@angular/router';
import { EmptyState } from '../../../../shared/ui/empty-state/empty-state';
import { SearchField } from '../../../../shared/ui/search-field/search-field';
import { PageHeader } from '../../../../shared/ui/page-header/page-header';
import { SectionHeader } from '../../../../shared/ui/section-header/section-header';
import {
  FilterChipRow,
  type FilterChipOption,
} from '../../../../shared/ui/filter-chip-row/filter-chip-row';
import { languageNameFor } from '../../../../core/utils/language-codes';
import {
  type NotebookWord,
  WordNotebookStorage,
} from '../../../../shared/data-access/word-notebook-storage';
import { ProfileStore } from '../../store/profile.store';

@Component({
  selector: 'app-profile-notebook-page',
  imports: [
    RouterLink,
    MatButtonModule,
    FilterChipRow,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatMenuModule,
    MatProgressBarModule,
    EmptyState,
    SearchField,
    PageHeader,
    SectionHeader,
  ],
  templateUrl: './profile-notebook-page.html',
  styleUrl: './profile-notebook-page.scss',
})
export class ProfileNotebookPage {
  readonly store = inject(ProfileStore);
  private readonly router = inject(Router);
  private readonly notebook = inject(WordNotebookStorage);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  readonly entries = signal<readonly NotebookWord[]>([]);
  readonly search = signal('');
  readonly selectedCategory = signal('');
  readonly selectedLanguage = signal('');
  readonly editingId = signal<string | null>(null);
  readonly wordDraft = signal('');
  readonly clueDraft = signal('');
  readonly noteDraft = signal('');
  readonly editError = signal<string | null>(null);
  readonly statusMessage = signal('');
  readonly showReviewContext = signal(false);

  backToProfile(): void {
    void this.router.navigate(['/profile']);
  }

  readonly reviewTarget = computed(() => Math.min(3, this.entries().length));

  readonly reviewedCount = computed(() => {
    const today = localDateKey(Date.now());
    return Math.min(
      this.reviewTarget(),
      this.entries().filter((entry) => entry.reviewedAt && localDateKey(entry.reviewedAt) === today)
        .length,
    );
  });

  readonly reviewQueue = computed(() => {
    const remaining = this.reviewTarget() - this.reviewedCount();
    if (remaining <= 0) return [];
    const today = localDateKey(Date.now());
    return this.entries()
      .filter((entry) => !entry.reviewedAt || localDateKey(entry.reviewedAt) !== today)
      .sort(
        (first, second) =>
          (first.reviewedAt ?? first.savedAt) - (second.reviewedAt ?? second.savedAt),
      )
      .slice(0, remaining);
  });

  readonly activeReview = computed(() => this.reviewQueue()[0] ?? null);

  readonly reviewProgress = computed(() =>
    this.reviewTarget() > 0 ? (this.reviewedCount() / this.reviewTarget()) * 100 : 0,
  );

  readonly categories = computed(() => [
    ...new Set(
      this.entries()
        .map((entry) => entry.categoryLabel?.trim())
        .filter((category): category is string => Boolean(category)),
    ),
  ]);

  readonly languages = computed(() => {
    const options = new Map<string, string>();
    for (const entry of this.entries()) {
      const code = entry.languageCode?.trim();
      if (code && !options.has(code)) options.set(code, languageNameFor(code));
    }
    return [...options].map(([code, label]) => ({ code, label }));
  });

  readonly categoryFilterOptions = computed<readonly FilterChipOption[]>(() => [
    { value: '', label: 'All items' },
    ...this.categories().map((category) => ({ value: category, label: category })),
  ]);

  readonly languageFilterOptions = computed<readonly FilterChipOption[]>(() => [
    { value: '', label: 'All languages' },
    ...this.languages().map((language) => ({ value: language.code, label: language.label })),
  ]);

  readonly filteredEntries = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    const category = this.selectedCategory();
    const language = this.selectedLanguage();
    return this.entries().filter((entry) => {
      if (category && entry.categoryLabel !== category) return false;
      if (language && entry.languageCode !== language) return false;
      if (!query) return true;
      return `${entry.word} ${entry.clue} ${entry.personalNote ?? ''}`
        .toLocaleLowerCase()
        .includes(query);
    });
  });

  constructor() {
    effect((onCleanup) => {
      const userId = this.store.me()?.id;
      this.entries.set(userId ? this.notebook.read(userId) : []);
      if (!userId) return;
      const request = this.notebook.synchronize(userId).subscribe((entries) => {
        if (this.store.me()?.id === userId) this.entries.set(entries);
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  beginEdit(entry: NotebookWord): void {
    this.editingId.set(entry.id);
    this.wordDraft.set(entry.word);
    this.clueDraft.set(entry.clue);
    this.noteDraft.set(entry.personalNote ?? '');
    this.editError.set(null);
    this.focusAfterRender('notebook-word-' + entry.id);
  }

  cancelEdit(): void {
    const id = this.editingId();
    this.editingId.set(null);
    this.editError.set(null);
    if (id) this.focusAfterRender('notebook-actions-' + id);
  }

  canSave(entry: NotebookWord): boolean {
    return (
      Boolean(this.wordDraft().trim()) &&
      (this.wordDraft().trim() !== entry.word ||
        this.clueDraft().trim() !== entry.clue ||
        this.noteDraft().trim() !== (entry.personalNote ?? ''))
    );
  }

  saveEdit(event: SubmitEvent, entry: NotebookWord): void {
    event.preventDefault();
    const userId = this.store.me()?.id;
    if (!userId || !this.canSave(entry)) return;

    const updated = this.notebook.update(
      userId,
      entry.id,
      this.wordDraft(),
      this.clueDraft(),
      this.noteDraft(),
    );
    if (!updated) {
      this.editError.set('That phrase is already saved, or the update could not be stored.');
      return;
    }

    this.entries.set(updated);
    this.showReviewContext.set(false);
    this.cancelEdit();
    this.statusMessage.set('Notebook item updated.');
  }

  remove(entry: NotebookWord): void {
    const userId = this.store.me()?.id;
    if (!userId) return;
    const visible = this.filteredEntries();
    const index = visible.findIndex(({ id }) => id === entry.id);
    const neighbor = visible[index + 1] ?? visible[index - 1];
    this.entries.set(this.notebook.remove(userId, entry.word));
    this.showReviewContext.set(false);
    if (this.editingId() === entry.id) {
      this.editingId.set(null);
      this.editError.set(null);
    }
    this.focusAfterRender(neighbor ? 'notebook-actions-' + neighbor.id : 'notebookTitle');
    this.statusMessage.set(`${entry.word} removed from your notebook.`);
  }

  private focusAfterRender(id: string): void {
    afterNextRender(() => {
      (this.document.getElementById(id) ?? this.document.getElementById('notebookTitle'))?.focus();
    }, { injector: this.injector });
  }

  markReviewed(entry: NotebookWord): void {
    const userId = this.store.me()?.id;
    if (!userId) return;
    const updated = this.notebook.markReviewed(userId, entry.id);
    if (!updated) {
      this.statusMessage.set("Couldn't update your review progress.");
      return;
    }
    this.entries.set(updated);
    this.showReviewContext.set(false);
    this.statusMessage.set(`${entry.word} marked as reviewed.`);
  }

  clearSearch(): void {
    this.search.set('');
  }

  savedDateLabel(timestamp: number): string {
    return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(
      new Date(timestamp),
    );
  }

  languageLabel(code: string): string {
    return languageNameFor(code);
  }
}

function localDateKey(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}
