import {
  inferEngagementDifficulty,
  type QuizChainItem,
} from '../../utils/engagement-categories';
import type {
  PrebuiltQuizPack,
  QuizPackDefinition,
  QuizPackFact,
  QuizPackQuestion,
} from './quiz-pack.model';

export function defineQuizPack(definition: QuizPackDefinition): PrebuiltQuizPack {
  const total = definition.questions.length;
  return {
    id: definition.id,
    seriesId: definition.seriesId,
    languageCode: definition.languageCode,
    title: definition.title,
    description: definition.description,
    icon: definition.icon,
    categoryId: definition.categoryId,
    categoryLabel: definition.categoryLabel,
    items: definition.questions.map((question, index): QuizChainItem => ({
      id: `${definition.id}-${index + 1}`,
      prompt: question.prompt,
      options: question.options,
      answerIndex: question.answerIndex,
      ...(question.explanation ? { explanation: question.explanation } : {}),
      ...(question.flagAssetId ? { flagAssetId: question.flagAssetId } : {}),
      categoryId: definition.categoryId,
      categoryLabel: definition.categoryLabel,
      difficulty: question.difficulty ?? inferEngagementDifficulty(index, total),
    })),
  };
}

export function questionsFromFacts(facts: readonly QuizPackFact[]): readonly QuizPackQuestion[] {
  const groupedAnswers = new Map<string, string[]>();
  const groupPositions = new Map<string, number>();

  for (const fact of facts) {
    const group = fact.group ?? 'default';
    const answers = groupedAnswers.get(group) ?? [];
    if (!answers.includes(fact.answer)) answers.push(fact.answer);
    groupedAnswers.set(group, answers);
  }

  return facts.map((fact, index) => {
    const group = fact.group ?? 'default';
    const groupIndex = groupPositions.get(group) ?? 0;
    groupPositions.set(group, groupIndex + 1);
    const answers = groupedAnswers.get(group) ?? [];
    const excludedDistractors = new Set(fact.distractorExclusions ?? []);
    const distractors = answers.filter(
      (answer) => answer !== fact.answer && !excludedDistractors.has(answer),
    );

    if (distractors.length < 3) {
      throw new Error(`Quiz pack fact group "${group}" needs at least four distinct answers`);
    }

    const selectedDistractors = Array.from({ length: 3 }, (_, offset) => {
      return distractors[(groupIndex * 7 + offset * 11) % distractors.length];
    }).filter(
      (answer, answerIndex, selected) => answer && selected.indexOf(answer) === answerIndex,
    );

    for (const answer of distractors) {
      if (selectedDistractors.length === 3) break;
      if (!selectedDistractors.includes(answer)) selectedDistractors.push(answer);
    }

    const answerIndex = (index * 3 + 1) % 4;
    const [firstDistractor, secondDistractor, thirdDistractor] = selectedDistractors;
    if (
      firstDistractor === undefined ||
      secondDistractor === undefined ||
      thirdDistractor === undefined
    ) {
      throw new Error(`Quiz pack fact group "${group}" needs three distinct distractors`);
    }
    const options: readonly [string, string, string, string] =
      answerIndex === 0
        ? [fact.answer, firstDistractor, secondDistractor, thirdDistractor]
        : answerIndex === 1
          ? [firstDistractor, fact.answer, secondDistractor, thirdDistractor]
          : answerIndex === 2
            ? [firstDistractor, secondDistractor, fact.answer, thirdDistractor]
            : [firstDistractor, secondDistractor, thirdDistractor, fact.answer];

    return {
      prompt: fact.prompt,
      options,
      answerIndex,
      ...(fact.explanation ? { explanation: fact.explanation } : {}),
      ...(fact.flagAssetId ? { flagAssetId: fact.flagAssetId } : {}),
      ...(fact.difficulty ? { difficulty: fact.difficulty } : {}),
    };
  });
}
