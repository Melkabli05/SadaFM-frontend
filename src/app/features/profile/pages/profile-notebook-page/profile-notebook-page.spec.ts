import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { WordNotebookStorage } from '../../../../shared/data-access/word-notebook-storage';
import { ProfileStore } from '../../store/profile.store';
import { ProfileNotebookPage } from './profile-notebook-page';

describe('ProfileNotebookPage', () => {
  const userId = 'notebook-page-test-user';
  const key = `sadafm:word_notebook:v1:${encodeURIComponent(userId)}`;

  beforeEach(async () => {
    localStorage.removeItem(key);
    await TestBed.configureTestingModule({
      imports: [ProfileNotebookPage],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: ProfileStore, useValue: { me: signal({ id: userId }) } },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.removeItem(key);
  });

  it('searches and filters the locally saved phrases', async () => {
    const storage = TestBed.inject(WordNotebookStorage);
    storage.save(userId, 'Eventually', 'After some time', 'Word Clue');
    storage.save(userId, 'To break the ice', 'Make people comfortable', 'Room chat');
    const fixture = TestBed.createComponent(ProfileNotebookPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('2 saved');
    const search = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    search.value = 'ice';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    const list = fixture.nativeElement.querySelector('.notebook-list') as HTMLElement;
    expect(list.querySelectorAll('.notebook-list-item')).toHaveLength(1);
    expect(list.textContent).toContain('To break the ice');
    expect(list.textContent).not.toContain('Eventually');
  });

  it('filters saved items by their known language', async () => {
    const storage = TestBed.inject(WordNotebookStorage);
    storage.save(userId, 'Bonjour', 'Hello', 'Room chat', undefined, 'fr');
    storage.save(userId, 'مرحبا', 'Hello', 'Room chat', undefined, 'ar');
    const fixture = TestBed.createComponent(ProfileNotebookPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('French');
    expect(fixture.nativeElement.textContent).toContain('Arabic');
    fixture.componentInstance.selectedLanguage.set('fr');
    fixture.detectChanges();
    const list = fixture.nativeElement.querySelector('.notebook-list') as HTMLElement;
    expect(list.querySelectorAll('.notebook-list-item')).toHaveLength(1);
    expect(list.textContent).toContain('Bonjour');
    expect(list.textContent).not.toContain('مرحبا');
  });

  it('edits saved content and removes an item without a confirmation step', async () => {
    const storage = TestBed.inject(WordNotebookStorage);
    const saved = storage.save(userId, 'Eventually', 'After some time', 'Word Clue');
    storage.markReviewed(userId, saved![0]!.id);
    const fixture = TestBed.createComponent(ProfileNotebookPage);
    fixture.detectChanges();
    await fixture.whenStable();

    fixture.componentInstance.beginEdit(saved![0]!);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement?.id).toBe('notebook-word-' + saved![0]!.id);
    fixture.componentInstance.cancelEdit();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement?.id).toBe('notebook-actions-' + saved![0]!.id);
    fixture.componentInstance.beginEdit(saved![0]!);
    fixture.detectChanges();
    const note = fixture.nativeElement.querySelector(
      'textarea[id^="notebook-note-"]',
    ) as HTMLTextAreaElement | null;
    expect(note).not.toBeNull();
    note!.value = 'Remember this for the next story.';
    note!.dispatchEvent(new Event('input', { bubbles: true }));
    const context = fixture.nativeElement.querySelector(
      'textarea[id^="notebook-context-"]',
    ) as HTMLTextAreaElement;
    context.value = 'After a long time';
    context.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    const editor = fixture.nativeElement.querySelector('.notebook-editor') as HTMLFormElement;
    editor.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement?.id).toBe('notebook-actions-' + saved![0]!.id);
    expect(storage.read(userId)[0]).toMatchObject({
      clue: 'After a long time',
      personalNote: 'Remember this for the next story.',
    });
    expect(storage.read(userId)[0]?.reviewedAt).toBeUndefined();

    fixture.componentInstance.remove(storage.read(userId)[0]!);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement?.id).toBe('notebookTitle');
    expect(storage.read(userId)).toEqual([]);
    const emptyState = fixture.nativeElement.querySelector('app-empty-state') as HTMLElement;
    expect(emptyState.textContent).toContain('Nothing saved yet');
    expect(emptyState.querySelector('a')?.getAttribute('href')).toBe('/rooms');
    expect(fixture.nativeElement.querySelector('.notebook-count')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain("Syncs when you're online.");
  });

  it('reviews saved context and keeps the daily review progress after rendering again', async () => {
    const storage = TestBed.inject(WordNotebookStorage);
    storage.save(userId, 'Eventually', 'After some time', 'Word Clue');
    storage.save(userId, 'To break the ice', 'Help people feel comfortable', 'Word Clue');
    const fixture = TestBed.createComponent(ProfileNotebookPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('0 of 2 reviewed');
    const reviewId = fixture.componentInstance.activeReview()!.id;
    const reviewWord = fixture.componentInstance.activeReview()!.word;
    const reviewContext = fixture.componentInstance.activeReview()!.clue;
    expect(fixture.nativeElement.querySelector('.notebook-review-prompt')?.textContent).toContain(
      reviewWord,
    );
    const reveal = fixture.nativeElement.querySelector(
      '.notebook-review-prompt button',
    ) as HTMLButtonElement;
    reveal.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(reviewContext);

    const markReviewed = fixture.nativeElement.querySelector(
      '.notebook-review-prompt button',
    ) as HTMLButtonElement;
    markReviewed.click();
    fixture.detectChanges();
    expect(storage.read(userId).find((entry) => entry.id === reviewId)?.reviewedAt).toEqual(
      expect.any(Number),
    );
    expect(fixture.nativeElement.textContent).toContain('1 of 2 reviewed');
    const nextReviewWord = fixture.componentInstance.activeReview()!.word;
    expect(nextReviewWord).not.toBe(reviewWord);

    fixture.destroy();
    const reopened = TestBed.createComponent(ProfileNotebookPage);
    reopened.detectChanges();
    await reopened.whenStable();
    reopened.detectChanges();
    expect(reopened.nativeElement.textContent).toContain('1 of 2 reviewed');
    expect(reopened.componentInstance.activeReview()?.word).toBe(nextReviewWord);
  });
});
