import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WordNotebookStorage } from './word-notebook-storage';

describe('WordNotebookStorage', () => {
  const userId = 'notebook-storage-test-user';
  const key = `sadafm:word_notebook:v1:${encodeURIComponent(userId)}`;

  beforeEach(() => {
    localStorage.removeItem(key);
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
  });

  afterEach(() => {
    localStorage.removeItem(key);
  });

  it('updates a saved phrase and keeps its source and saved date', () => {
    const storage = TestBed.inject(WordNotebookStorage);
    const saved = storage.save(userId, 'Eventually', 'After some time', 'Word Clue');
    expect(saved).toHaveLength(1);
    const original = saved![0]!;

    const updated = storage.update(userId, original.id, 'At last', 'After a long time', 'A story');

    expect(updated?.[0]).toEqual({
      ...original,
      word: 'At last',
      clue: 'After a long time',
      personalNote: 'A story',
    });
  });

  it('stores correction context and explanation as private notebook content', () => {
    const storage = TestBed.inject(WordNotebookStorage);
    const saved = storage.save(
      userId,
      'I go home',
      'I goes home',
      'Language correction',
      'Use the base verb after I.',
      'en',
    );

    expect(saved?.[0]).toMatchObject({
      word: 'I go home',
      clue: 'I goes home',
      categoryLabel: 'Language correction',
      personalNote: 'Use the base verb after I.',
      languageCode: 'en',
    });
  });

  it('rejects blank and duplicate edits without changing stored entries', () => {
    const storage = TestBed.inject(WordNotebookStorage);
    const saved = storage.save(userId, 'Eventually', 'After some time');
    storage.save(userId, 'To break the ice', 'Help people feel comfortable');
    const original = saved![0]!;

    expect(storage.update(userId, original.id, '   ', 'After a while', '')).toBeNull();
    expect(storage.update(userId, original.id, 'TO BREAK THE ICE', 'Duplicate', '')).toBeNull();
    expect(storage.read(userId)).toEqual([
      expect.objectContaining({ word: 'To break the ice' }),
      { ...original },
    ]);
  });
});
