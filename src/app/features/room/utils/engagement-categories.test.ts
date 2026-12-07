import test from 'node:test';
import assert from 'node:assert/strict';
import type { EngagementSuggestion } from '../models/engagement-suggestion.model';
import {
  buildQuizChainQueue,
  classifyCategoryFromLabel,
  createQuizChainState,
  filterSuggestionsByCategoryAndQuery,
  popNextQuizFromChain,
  suggestionCacheKey,
} from './engagement-categories';
import type { SmartQuizPreset } from '../models/room-engagement-suggestions.model';

test('classifyCategoryFromLabel maps category labels consistently', () => {
  assert.equal(classifyCategoryFromLabel('Science & Nature'), 'science');
  assert.equal(classifyCategoryFromLabel('Science: Computers'), 'tech');
  assert.equal(classifyCategoryFromLabel('Entertainment: Film'), 'film_tv');
  assert.equal(classifyCategoryFromLabel('Entertainment: Music'), 'music');
  assert.equal(classifyCategoryFromLabel('Geography'), 'geography');
  assert.equal(classifyCategoryFromLabel('History'), 'history');
  assert.equal(classifyCategoryFromLabel('Everyday idiom'), 'books_language');
  assert.equal(classifyCategoryFromLabel('Unknown bucket', 'animals'), 'animals');
});

test('suggestionCacheKey distinguishes language, category, and search query', () => {
  const base = suggestionCacheKey('en', { categoryId: 'all', query: '' });
  const sci = suggestionCacheKey('en', { categoryId: 'science', query: '' });
  const searched = suggestionCacheKey('en', {
    categoryId: 'science',
    query: 'Quantum',
  });
  assert.notEqual(base, sci);
  assert.notEqual(sci, searched);
  assert.notEqual(suggestionCacheKey('en'), suggestionCacheKey('fr'));
});

test('filterSuggestionsByCategoryAndQuery filters static content by category and query', () => {
  const sample: readonly EngagementSuggestion[] = [
    {
      id: 'w1',
      mode: 'WORD_CHALLENGE',
      text: 'The Red Planet in our solar system.',
      answerText: 'Mars',
      categoryId: 'science',
      categoryLabel: 'Science & Nature',
    },
    {
      id: 'w2',
      mode: 'WORD_CHALLENGE',
      text: 'Capital city of Japan.',
      answerText: 'Tokyo',
      categoryId: 'geography',
      categoryLabel: 'Geography & Travel',
    },
  ];

  assert.equal(filterSuggestionsByCategoryAndQuery(sample, 'science', '').length, 1);
  assert.equal(filterSuggestionsByCategoryAndQuery(sample, 'all', 'tokyo')[0]?.id, 'w2');
  assert.equal(filterSuggestionsByCategoryAndQuery(sample, 'science', 'tokyo').length, 0);
});

test('buildQuizChainQueue builds unique quizzes up to requested count and advances through chain', () => {
  const staticQuizzes: readonly EngagementSuggestion[] = [1, 2, 3, 4].map((num) => ({
    id: `q-${num}`,
    mode: 'QUIZ_ROUND',
    text: `Geography question ${num}?`,
    options: ['A', 'B', 'C', 'D'],
    answerIndex: 0,
    categoryId: 'geography',
    categoryLabel: 'Geography',
  }));

  const localPresets: readonly SmartQuizPreset[] = [
    {
      id: 'local-1',
      label: 'Geography',
      question: 'Which city sits on two continents?',
      options: ['Istanbul', 'Athens', 'Madrid', 'Lisbon'],
      answerIndex: 0,
    },
    {
      id: 'local-2',
      label: 'Everyday idiom',
      question: 'What does break a leg mean?',
      options: ['Good luck', 'Run fast', 'Take a nap', 'Go home'],
      answerIndex: 0,
    },
  ];

  const queue = buildQuizChainQueue({
    categoryId: 'geography',
    query: '',
    contentSuggestions: staticQuizzes,
    localPresets,
    count: 5,
  });

  assert.equal(queue.length, 5);
  assert.equal(queue[4]?.prompt, 'Which city sits on two continents?');

  const started = createQuizChainState(queue, 'Geography & Travel');
  assert.ok(started);
  assert.equal(started.firstItem.prompt, 'Geography question 1?');
  assert.equal(started.chainState?.totalCount, 5);
  assert.equal(started.chainState?.currentIndex, 1);
  assert.equal(started.chainState?.queue.length, 4);

  let state = started.chainState;
  const step2 = popNextQuizFromChain(state);
  assert.equal(step2?.nextItem.prompt, 'Geography question 2?');
  assert.equal(step2?.nextState.currentIndex, 2);
  assert.equal(step2?.nextState.queue.length, 3);
  state = step2!.nextState;

  // Drain remaining 3 questions cleanly
  const step3 = popNextQuizFromChain(state);
  const step4 = popNextQuizFromChain(step3!.nextState);
  const step5 = popNextQuizFromChain(step4!.nextState);
  assert.equal(step5?.nextState.currentIndex, 5);
  assert.equal(step5?.nextState.queue.length, 0);
  assert.equal(popNextQuizFromChain(step5!.nextState), null);
});
