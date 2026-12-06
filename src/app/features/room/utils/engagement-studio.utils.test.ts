import assert from 'node:assert/strict';
import test from 'node:test';
import { CAPITAL_CITIES_PACK } from '../data-access/quiz-packs/geography/capital-cities';
import type { PrebuiltQuizPack } from '../data-access/quiz-packs/quiz-pack.model';
import {
  buildQuizPackPreview,
  buildStudioActivitySummary,
  formatEstimatedPlayTime,
} from './engagement-studio.utils';

const SAMPLE_AR_PACK: PrebuiltQuizPack = {
  id: 'capitals-ar',
  seriesId: 'capital-cities',
  languageCode: 'ar',
  title: 'عواصم العالم',
  description: 'تحدي العواصم السريع',
  icon: 'public',
  categoryId: 'geography',
  categoryLabel: 'سفر وثقافة',
  items: [
    {
      id: 'capitals-ar-1',
      prompt: 'ما عاصمة المغرب؟',
      options: ['الرباط', 'الدار البيضاء', 'فاس', 'مراكش'],
      answerIndex: 0,
      flagAssetId: 'ma',
    },
    {
      id: 'capitals-ar-2',
      prompt: 'ما عاصمة اليابان؟',
      options: ['أوساكا', 'طوكيو', 'كيوتو', 'سابورو'],
      answerIndex: 1,
    },
    {
      id: 'capitals-ar-3',
      prompt: 'ما عاصمة مصر؟',
      options: ['الإسكندرية', 'القاهرة', 'أسوان', 'الأقصر'],
      answerIndex: 1,
    },
    {
      id: 'capitals-ar-4',
      prompt: 'ما عاصمة فرنسا؟',
      options: ['ليون', 'مرسيليا', 'باريس', 'نيس'],
      answerIndex: 2,
    },
  ],
};

test('formatEstimatedPlayTime computes rounded minutes including reveal buffer', () => {
  assert.equal(formatEstimatedPlayTime(5, 30), '~3 min');
  assert.equal(formatEstimatedPlayTime(1, 15), '~1 min');
  assert.equal(formatEstimatedPlayTime(10, 45), '~9 min');
});

test('buildQuizPackPreview surfaces question count, sample prompts, direction, and flag indicator', () => {
  assert.equal(buildQuizPackPreview(null, 5), null);

  const preview = buildQuizPackPreview(SAMPLE_AR_PACK, 5, 30);
  assert.ok(preview);
  assert.equal(preview.packId, 'capitals-ar');
  assert.equal(preview.direction, 'rtl');
  assert.equal(preview.languageLabel, 'العربية');
  assert.equal(preview.selectedQuestionCount, 4);
  assert.equal(preview.totalPackQuestions, 4);
  assert.equal(preview.hasFlags, true);
  assert.equal(preview.samples.length, 3);
  assert.equal(preview.samples[0]?.prompt, 'ما عاصمة المغرب؟');
  assert.equal(preview.samples[0]?.dir, 'rtl');
  assert.equal(preview.samples[0]?.flagAssetId, 'ma');
});

test('buildStudioActivitySummary summarizes sensible defaults and automation rules', () => {
  const packPreview = buildQuizPackPreview(SAMPLE_AR_PACK, 3, 30);
  const quizSummary = buildStudioActivitySummary({
    mode: 'QUIZ_ROUND',
    tab: 'warmup',
    quizSource: 'packs',
    quizCustomMode: false,
    quizChainCount: 3,
    quizDurationSeconds: 30,
    packPreview,
    activeQuizSuggestion: null,
    customQuizQuestion: '',
    wordCustomMode: false,
    wordChainCount: 1,
    wordDurationSeconds: 30,
    selectedWordSuggestion: null,
    customWordClue: '',
    hotSeatPrompt: '',
    hotSeatMinutes: 2,
    storyStem: '',
    truthStatementsCount: 3,
    pollQuestion: '',
    microMicEnabled: false,
  });

  assert.equal(quizSummary.headline, 'عواصم العالم');
  assert.match(quizSummary.defaultsLine, /3 of 4 questions/);
  assert.match(quizSummary.defaultsLine, /30s each/);
  assert.equal(quizSummary.previewDir, 'rtl');

  const hotSeatSummary = buildStudioActivitySummary({
    mode: 'HOT_SEAT',
    tab: 'warmup',
    quizSource: 'packs',
    quizCustomMode: false,
    quizChainCount: 5,
    quizDurationSeconds: 30,
    packPreview: null,
    activeQuizSuggestion: null,
    customQuizQuestion: '',
    wordCustomMode: false,
    wordChainCount: 1,
    wordDurationSeconds: 30,
    selectedWordSuggestion: null,
    customWordClue: '',
    hotSeatPrompt: 'Share a story from your hometown',
    hotSeatMinutes: 2,
    storyStem: '',
    truthStatementsCount: 3,
    pollQuestion: '',
    microMicEnabled: false,
  });
  assert.equal(hotSeatSummary.headline, 'Hot seat spotlight');
  assert.match(hotSeatSummary.defaultsLine, /2 min per turn/);
  assert.equal(hotSeatSummary.previewPrompt, 'Share a story from your hometown');
});

test('all prebuilt quiz packs include balanced easy/medium/hard items and preview supports difficulty filtering', () => {
  const firstPack = CAPITAL_CITIES_PACK;
  assert.ok(firstPack);

  const previewAll = buildQuizPackPreview(firstPack, 5, 30, 3, 'all');
  assert.ok(previewAll);
  assert.equal(previewAll.totalPackQuestions, 100);
  assert.equal(previewAll.difficultyCounts.easy, 34);
  assert.equal(previewAll.difficultyCounts.medium, 33);
  assert.equal(previewAll.difficultyCounts.hard, 33);

  const previewHard = buildQuizPackPreview(firstPack, 5, 30, 3, 'hard');
  assert.ok(previewHard);
  assert.equal(previewHard.difficultyFilter, 'hard');
  assert.equal(previewHard.filteredQuestionCount, 33);
  assert.equal(previewHard.selectedQuestionCount, 5);
  assert.ok(previewHard.samples.every((sample) => sample.difficulty === 'hard'));

  const hardSummary = buildStudioActivitySummary({
    mode: 'QUIZ_ROUND',
    tab: 'warmup',
    quizSource: 'packs',
    quizCustomMode: false,
    quizChainCount: 5,
    quizDurationSeconds: 30,
    packPreview: previewHard,
    activeQuizSuggestion: null,
    customQuizQuestion: '',
    wordCustomMode: false,
    wordChainCount: 1,
    wordDurationSeconds: 30,
    selectedWordSuggestion: null,
    customWordClue: '',
    hotSeatPrompt: '',
    hotSeatMinutes: 2,
    storyStem: '',
    truthStatementsCount: 3,
    pollQuestion: '',
    microMicEnabled: false,
  });
  assert.match(hardSummary.defaultsLine, /5 of 33 hard questions/);
});
