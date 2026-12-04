import type { EngagementSuggestion } from '../models/engagement-suggestion.model';
import {
  classifyCategoryFromLabel,
  getEngagementCategoryOption,
  type EngagementCategoryId,
} from '../utils/engagement-categories';

export function parseTatoebaSuggestions(response: unknown): readonly EngagementSuggestion[] {
  const rows = readArray(readRecord(response)?.['data']);
  const suggestions: EngagementSuggestion[] = [];

  for (const row of rows) {
    const sentence = readRecord(row);
    if (!sentence || sentence['is_unapproved'] === true) continue;

    const id = sentence['id'];
    const text = cleanText(sentence['text'], 140);
    const contributor = cleanText(sentence['owner'], 80);
    const license = cleanText(sentence['license'], 40);
    if (!isPositiveId(id) || !text || !contributor || license !== 'CC BY 2.0 FR') continue;

    const reference = String(id);
    const shared = {
      provider: 'TATOEBA' as const,
      reference,
      contributor,
      license,
      sourceUrl: `https://tatoeba.org/en/sentences/${reference}`,
      attribution: `Tatoeba · ${contributor} · ${license}`,
    };
    suggestions.push({
      id: `tatoeba-${reference}-hot-seat`,
      mode: 'HOT_SEAT',
      text: `Work this line into a quick story: “${text}”`.slice(0, 200),
      ...shared,
    });
    suggestions.push({
      id: `tatoeba-${reference}-story`,
      mode: 'FINISH_SENTENCE',
      text: `Pick up the scene from here: “${text}”`.slice(0, 160),
      ...shared,
    });
    if (suggestions.length >= 4) break;
  }

  return suggestions;
}

export function parseWikipediaSuggestion(
  response: unknown,
  languageCode: string,
  contextCategoryId: EngagementCategoryId = 'all',
): readonly EngagementSuggestion[] {
  const pagesRecord = readRecord(readRecord(readRecord(response)?.['query'])?.['pages']);
  if (!pagesRecord) return [];

  const pages = Object.values(pagesRecord)
    .map((entry) => readRecord(entry))
    .filter((page): page is Record<string, unknown> => page !== null)
    .sort((a, b) => {
      const idxA = typeof a['index'] === 'number' ? a['index'] : Number.MAX_SAFE_INTEGER;
      const idxB = typeof b['index'] === 'number' ? b['index'] : Number.MAX_SAFE_INTEGER;
      return idxA - idxB;
    });

  const categoryLabel =
    contextCategoryId !== 'all' ? getEngagementCategoryOption(contextCategoryId).label : undefined;
  const suggestions: EngagementSuggestion[] = [];
  const seenTitles = new Set<string>();

  for (const page of pages) {
    const title = cleanText(page['title'], 120);
    if (!title) continue;
    const normalizedTitle = title.toLowerCase();
    if (seenTitles.has(normalizedTitle)) continue;

    const extract = cleanText(page['extract'], 2_000);
    if (extract && /\bmay refer to:\s*$/i.test(extract)) continue;

    seenTitles.add(normalizedTitle);
    const slug = encodeURIComponent(title.replaceAll(' ', '_'));
    const sourceUrl = `https://${languageCode}.wikipedia.org/wiki/${slug}`;
    const shared = {
      provider: 'WIKIPEDIA' as const,
      reference: title,
      sourceUrl,
      attribution: 'Wikipedia · CC BY-SA 4.0',
      language: languageCode,
      ...(contextCategoryId !== 'all' ? { categoryId: contextCategoryId, categoryLabel } : {}),
    };

    suggestions.push({
      id: `wikipedia-${languageCode}-${slug}`,
      mode: 'HOT_SEAT',
      text: `20-second spotlight: how would you explain “${title}” to a friend?`,
      ...shared,
    });

    if (extract) {
      const clue = cleanText(extract.replace(new RegExp(escapeRegExp(title), 'ig'), '…'), 200);
      if (clue) {
        suggestions.push({
          id: `wikipedia-${languageCode}-${slug}-word`,
          mode: 'WORD_CHALLENGE',
          text: clue,
          answerText: title,
          ...shared,
        });
      }
    }

    if (seenTitles.size >= 6) break;
  }

  return suggestions;
}

export function parseTriviaSuggestions(
  response: unknown,
  requestedCategoryId: EngagementCategoryId = 'all',
): readonly EngagementSuggestion[] {
  const payload = readRecord(response);
  if (payload?.['response_code'] !== 0) return [];

  return readArray(payload['results']).flatMap((rawQuestion, index) => {
    const question = readRecord(rawQuestion);
    if (!question) return [];

    const prompt = decodeUrl3986(question['question'], 200);
    const correctAnswer = decodeUrl3986(question['correct_answer'], 160);
    const rawCategory = decodeUrl3986(question['category'], 80);
    const incorrectAnswers = readArray(question['incorrect_answers'])
      .map((answer) => decodeUrl3986(answer, 160))
      .filter((answer): answer is string => answer !== null);
    if (!prompt || !correctAnswer || incorrectAnswers.length !== 3) return [];

    const options = shuffle([correctAnswer, ...incorrectAnswers]);
    if (new Set(options).size !== options.length) return [];

    const categoryId = classifyCategoryFromLabel(rawCategory, requestedCategoryId);
    const categoryLabel =
      rawCategory ??
      (categoryId !== 'all' ? getEngagementCategoryOption(categoryId).label : undefined);

    return [
      {
        id: `open-trivia-${index}-${prompt.slice(0, 24)}`,
        mode: 'QUIZ_ROUND',
        text: prompt,
        options,
        answerIndex: options.indexOf(correctAnswer),
        provider: 'OPEN_TRIVIA_DB' as const,
        sourceUrl: 'https://opentdb.com/api_config.php',
        attribution: 'Open Trivia DB · CC BY-SA 4.0',
        ...(categoryId !== 'all' ? { categoryId } : {}),
        ...(categoryLabel ? { categoryLabel } : {}),
      },
    ];
  });
}

function decodeUrl3986(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  try {
    return cleanText(decodeURIComponent(value), maxLength);
  } catch {
    return null;
  }
}

function shuffle<T>(values: readonly T[]): T[] {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex]!, result[index]!];
  }
  return result;
}

function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
  return cleaned.length > 0 ? cleaned : null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function readRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readArray(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

function isPositiveId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}
