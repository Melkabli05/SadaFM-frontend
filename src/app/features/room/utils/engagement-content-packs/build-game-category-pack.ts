import type {
  EngagementSuggestion,
  EngagementSuggestionMode,
} from '../../models/engagement-suggestion.model';
import {
  ENGAGEMENT_CATEGORY_BY_ID,
  type EngagementCategoryDefinition,
  type EngagementLocale,
} from './category-definitions';
import { localizedTemplates } from './localized-templates';
import { ITEMS_PER_GAME_CATEGORY, type GameCategoryContentPack } from './types';

export function buildGameCategoryPack(
  categoryId: EngagementCategoryDefinition['id'],
  mode: EngagementSuggestionMode,
): GameCategoryContentPack {
  const category = ENGAGEMENT_CATEGORY_BY_ID.get(categoryId);
  if (!category) throw new Error(`Unknown engagement category: ${categoryId}`);

  return {
    categoryId,
    mode,
    suggestionsFor: (locale: EngagementLocale) =>
      Array.from({ length: ITEMS_PER_GAME_CATEGORY }, (_, index) =>
        buildSuggestion(category, mode, locale, index),
      ),
  };
}

function buildSuggestion(
  category: EngagementCategoryDefinition,
  mode: EngagementSuggestionMode,
  locale: EngagementLocale,
  index: number,
): EngagementSuggestion {
  const templates = localizedTemplates(locale);
  const term = category.words[locale][index]!;
  const example = category.examples[locale][index % category.examples[locale].length]!;
  const id = `${locale}-${category.id}-${mode.toLowerCase()}-${index + 1}`;
  const text = formatTemplate(
    mode === 'HOT_SEAT'
      ? templates.hotSeat[index]!
      : mode === 'FINISH_SENTENCE'
        ? templates.story[index]!
        : mode === 'QUIZ_ROUND'
          ? templates.quiz[index]!
          : mode === 'TWO_TRUTHS'
            ? templates.truthTitle
            : mode === 'WORD_CHALLENGE'
              ? wordClue(locale, category.topic[locale], term, index)
              : `${category.topic[locale]} · ${term}`,
    category.topic[locale],
    term,
    example,
  );
  const base: EngagementSuggestion = {
    id,
    mode,
    text,
    categoryId: category.id,
    categoryLabel: category.label[locale],
  };

  if (mode === 'QUIZ_ROUND') {
    const answerIndex = index % 4;
    const distractors = Array.from(
      { length: 3 },
      (_, offset) =>
        templates.quizDistractors[(index * 3 + offset) % templates.quizDistractors.length]!,
    );
    const options = distractors;
    options.splice(answerIndex, 0, templates.quizResponses[index]!);
    return { ...base, options, answerIndex };
  }

  if (mode === 'WORD_CHALLENGE') {
    return { ...base, answerText: term };
  }

  if (mode === 'TWO_TRUTHS') {
    const oddIndex = (index % 3) as 0 | 1 | 2;
    const statements = templates.truthStatements[index]!.map((statement) =>
      formatTemplate(statement, category.topic[locale], term, example),
    ) as unknown as readonly [string, string, string];
    return {
      ...base,
      statements,
      oddIndex,
      oddExplanation: templates.oddExplanation,
    };
  }

  return base;
}

function wordClue(locale: EngagementLocale, topic: string, answer: string, index: number): string {
  const firstLetter = Array.from(answer.replace(/\s+/g, ''))[0] ?? '';
  const letterCount = Array.from(answer.replace(/\s+/g, '')).length;
  const clueFrames: Readonly<Record<EngagementLocale, readonly string[]>> = {
    en: [
      'Quick clue: think of a {topic} word that starts with “{letter}” and has {count} letters.',
      'No definition yet—just this: a {topic} word, {count} letters, starting with “{letter}”.',
      'What word comes to mind? It belongs to {topic}, starts with “{letter}”, and has {count} letters.',
      'Your turn to guess: {topic}, first letter “{letter}”, {count} letters in total.',
      'Let’s see who gets it first: a {topic} word beginning with “{letter}”, {count} letters long.',
      'Say the first {topic} word you can think of that starts with “{letter}”. It has {count} letters.',
      'One small hint for the room: {topic}, “{letter}” at the start, {count} letters.',
      'Can you name a {topic} word with {count} letters? Its first one is “{letter}”.',
      'Think of something you might say about {topic}: it starts with “{letter}” and has {count} letters.',
      'A quick round for everyone: guess the {topic} word, starting “{letter}”, {count} letters.',
      'What fits this clue? A {topic} word with {count} letters, beginning with “{letter}”.',
      'No overthinking: name a {topic} word that starts with “{letter}”. Count {count} letters.',
      'Give the room a guess: it’s about {topic}, begins with “{letter}”, and has {count} letters.',
      'Here’s your letter clue: {topic}, starts with “{letter}”, {count} letters. What is it?',
      'Pass the guess around: a {topic} word, {count} letters, first letter “{letter}”.',
      'Try to beat the room: what {topic} word starts with “{letter}” and has {count} letters?',
      'A word you might use around {topic}: “{letter}” comes first, and there are {count} letters.',
      'Let’s make it a group guess: {topic}, starts with “{letter}”, {count} letters long.',
      'Last clue: a {topic} word beginning with “{letter}”. It has {count} letters—what’s your guess?',
    ],
    fr: [
      'Petit indice : trouve un mot lié à {topic}, qui commence par « {letter} » et compte {count} lettres.',
      'Pas de définition cette fois : un mot de {topic}, {count} lettres, avec « {letter} » au début.',
      'Quel mot te vient ? Il parle de {topic}, commence par « {letter} » et compte {count} lettres.',
      'À toi de deviner : {topic}, première lettre « {letter} », {count} lettres au total.',
      'Qui le trouvera en premier ? Un mot de {topic}, {count} lettres, qui commence par « {letter} ».',
      'Donne le premier mot de {topic} qui te vient en « {letter} ». Il compte {count} lettres.',
      'Un petit indice pour tout le monde : {topic}, « {letter} » au début, {count} lettres.',
      'Tu trouves un mot de {topic} en {count} lettres ? Sa première est « {letter} ».',
      'Pense à un mot qu’on utiliserait en parlant de {topic} : « {letter} » au début, {count} lettres.',
      'Petit tour rapide : devine le mot de {topic}, qui commence par « {letter} » et compte {count} lettres.',
      'Quel mot correspond ? Un mot de {topic}, {count} lettres, première lettre « {letter} ».',
      'Pas besoin de trop réfléchir : un mot de {topic} en « {letter} », avec {count} lettres.',
      'Propose un mot au groupe : il parle de {topic}, commence par « {letter} » et compte {count} lettres.',
      'Voici la lettre indice : {topic}, « {letter} » au début, {count} lettres. Tu as une idée ?',
      'Faites tourner les idées : un mot de {topic}, {count} lettres, qui commence par « {letter} ».',
      'Essaie de trouver avant les autres : quel mot de {topic} commence par « {letter} » et compte {count} lettres ?',
      'Un mot qu’on peut employer en parlant de {topic} : « {letter} » d’abord, puis {count} lettres.',
      'On cherche tous ensemble : {topic}, commence par « {letter} », {count} lettres.',
      'Dernier indice : un mot de {topic} en « {letter} ». Il compte {count} lettres. Tu proposes quoi ?',
    ],
    ar: [
      'تلميح سريع: فكر في كلمة عن {topic} تبدأ بحرف «{letter}» وتتكون من {count} أحرف.',
      'لا يوجد تعريف هذه المرة: كلمة عن {topic}، من {count} أحرف، وأولها «{letter}».',
      'ما أول كلمة تخطر ببالك؟ تتعلق بـ {topic}، وتبدأ بـ «{letter}»، وعدد حروفها {count}.',
      'دورك في التخمين: {topic}، أول حرف «{letter}»، والكلمة من {count} أحرف.',
      'من سيعرفها أولًا؟ كلمة عن {topic} تبدأ بـ «{letter}» وتتكون من {count} أحرف.',
      'قل أول كلمة عن {topic} تخطر ببالك وتبدأ بـ «{letter}». فيها {count} أحرف.',
      'تلميح صغير للجميع: {topic}، أولها «{letter}»، وعدد حروفها {count}.',
      'هل تعرف كلمة عن {topic} من {count} أحرف؟ أول حرف فيها «{letter}».',
      'فكر في كلمة قد تستخدمها عند الحديث عن {topic}: تبدأ بـ «{letter}» وتتكون من {count} أحرف.',
      'جولة سريعة للجميع: خمنوا كلمة عن {topic} تبدأ بـ «{letter}» وفيها {count} أحرف.',
      'أي كلمة تناسب هذا التلميح؟ كلمة عن {topic} من {count} أحرف، وأولها «{letter}».',
      'لا تفكر كثيرًا: قل كلمة عن {topic} تبدأ بـ «{letter}» وعدد حروفها {count}.',
      'اقترح كلمة على المجموعة: تتعلق بـ {topic}، وتبدأ بـ «{letter}»، وفيها {count} أحرف.',
      'إليك الحرف الأول: {topic}، «{letter}» في البداية، والكلمة من {count} أحرف. ما هي؟',
      'تبادلوا التخمينات: كلمة عن {topic}، تبدأ بـ «{letter}» وتتكون من {count} أحرف.',
      'حاول أن تعرفها قبل الآخرين: ما كلمة {topic} التي تبدأ بـ «{letter}» ولها {count} أحرف؟',
      'كلمة يمكن أن تستخدمها في حديث عن {topic}: تبدأ بـ «{letter}» وعدد حروفها {count}.',
      'خمنوها معًا: {topic}، تبدأ بـ «{letter}»، وتتكون من {count} أحرف.',
      'آخر تلميح: كلمة عن {topic} تبدأ بـ «{letter}». فيها {count} أحرف. ما تخمينك؟',
    ],
  };
  const frame = clueFrames[locale][index % clueFrames[locale].length]!;
  return frame
    .replace('{topic}', topic)
    .replace('{letter}', firstLetter)
    .replace('{count}', String(letterCount));
}

function formatTemplate(template: string, topic: string, word: string, example: string): string {
  return template
    .replaceAll('{topic}', topic)
    .replaceAll('{word}', word)
    .replaceAll('{example}', example);
}
