import type { QuizChainItem } from '../../utils/engagement-categories';
import type { QuizPackDefinition, PrebuiltQuizPack } from './quiz-pack.model';

export function defineQuizPack(definition: QuizPackDefinition): PrebuiltQuizPack {
  return {
    id: definition.id,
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
      categoryId: definition.categoryId,
      categoryLabel: definition.categoryLabel,
    })),
  };
}
