import type { QuizPackLanguageCode } from '../quiz-packs/quiz-pack.model';

/**
 * Icebreaker prompts that help a player write their OWN Two Truths lines,
 * instead of only picking a ready-made set. `prompt` is the idea shown on
 * the chip; `starter` is a fill-in-the-blank line dropped into the first
 * empty statement field so the player only has to finish it (truthfully
 * twice, and once as the lie).
 */
export interface TwoTruthsIcebreaker {
  readonly id: string;
  readonly prompt: string;
  readonly starter: string;
}

const EN: readonly TwoTruthsIcebreaker[] = [
  {
    id: 'tt-ice-food',
    prompt: 'A food you could eat every day',
    starter: 'I could eat ___ every day and never get bored.',
  },
  {
    id: 'tt-ice-skill',
    prompt: 'A skill nobody expects from you',
    starter: 'I can ___ surprisingly well.',
  },
  {
    id: 'tt-ice-trip',
    prompt: 'A place you have actually been',
    starter: 'I once traveled to ___ and stayed for ___.',
  },
  {
    id: 'tt-ice-childhood',
    prompt: 'Something from your childhood',
    starter: 'When I was a child, I used to ___.',
  },
  { id: 'tt-ice-fear', prompt: 'A small fear', starter: 'I am a little afraid of ___.' },
  { id: 'tt-ice-meeting', prompt: 'Someone you have met', starter: 'I once met ___ in person.' },
  {
    id: 'tt-ice-habit',
    prompt: 'A habit that is very “you”',
    starter: 'Every morning, the first thing I do is ___.',
  },
  {
    id: 'tt-ice-language',
    prompt: 'A language moment',
    starter: 'I can say “hello” in ___ languages.',
  },
  {
    id: 'tt-ice-job',
    prompt: 'A job or task you have done',
    starter: 'I once worked as a ___ for ___.',
  },
  {
    id: 'tt-ice-luck',
    prompt: 'A lucky moment',
    starter: 'I once found ___ by pure luck.',
  },
  { id: 'tt-ice-pet', prompt: 'An animal in your life', starter: 'I once had a ___ called ___.' },
  {
    id: 'tt-ice-never',
    prompt: 'Something you have never done',
    starter: 'I have never ___ in my life.',
  },
];

const FR: readonly TwoTruthsIcebreaker[] = [
  {
    id: 'tt-ice-food',
    prompt: 'Un plat que tu pourrais manger tous les jours',
    starter: 'Je pourrais manger ___ tous les jours sans m’en lasser.',
  },
  {
    id: 'tt-ice-skill',
    prompt: 'Un talent que les gens ne devinent pas chez toi',
    starter: 'Je sais ___ étonnamment bien.',
  },
  {
    id: 'tt-ice-trip',
    prompt: 'Un lieu que tu as vraiment visité',
    starter: 'Ma visite de ___ a duré ___.',
  },
  {
    id: 'tt-ice-childhood',
    prompt: 'Un souvenir d’enfance',
    starter: 'Quand j’étais enfant, je faisais souvent ___.',
  },
  { id: 'tt-ice-fear', prompt: 'Une petite peur', starter: 'J’ai un peu peur de ___.' },
  {
    id: 'tt-ice-meeting',
    prompt: 'Une personne que tu as rencontrée',
    starter: 'J’ai déjà rencontré ___ en personne.',
  },
  {
    id: 'tt-ice-habit',
    prompt: 'Une habitude très « toi »',
    starter: 'Chaque matin, la première chose que je fais, c’est ___.',
  },
  {
    id: 'tt-ice-language',
    prompt: 'Un moment lié aux langues',
    starter: 'Je sais dire « bonjour » en ___ langues.',
  },
  {
    id: 'tt-ice-job',
    prompt: 'Un travail que tu as fait',
    starter: 'J’ai déjà travaillé comme ___ pendant ___.',
  },
  {
    id: 'tt-ice-luck',
    prompt: 'Un moment de chance',
    starter: 'J’ai déjà trouvé ___ par pur hasard.',
  },
  {
    id: 'tt-ice-pet',
    prompt: 'Un animal dans ta vie',
    starter: 'Mon ___ s’appelait ___.',
  },
  {
    id: 'tt-ice-never',
    prompt: 'Quelque chose que tu n’as jamais fait',
    starter: 'Je n’ai jamais ___ de ma vie.',
  },
];

const AR: readonly TwoTruthsIcebreaker[] = [
  {
    id: 'tt-ice-food',
    prompt: 'طعام يمكنك أكله كل يوم',
    starter: 'يمكنني أن آكل ___ كل يوم دون أن أملّ.',
  },
  { id: 'tt-ice-skill', prompt: 'مهارة لا يتوقعها أحد منك', starter: 'أجيد ___ بشكل يفاجئ الناس.' },
  { id: 'tt-ice-trip', prompt: 'مكان زرته فعلًا', starter: 'سافرت مرة إلى ___ وبقيت هناك ___.' },
  { id: 'tt-ice-childhood', prompt: 'شيء من طفولتك', starter: 'عندما كنت طفلًا، كنت ___ دائمًا.' },
  { id: 'tt-ice-fear', prompt: 'خوف صغير', starter: 'أخاف قليلًا من ___.' },
  { id: 'tt-ice-meeting', prompt: 'شخص قابلته', starter: 'قابلت مرة ___ وجهًا لوجه.' },
  { id: 'tt-ice-habit', prompt: 'عادة تميّزك عن غيرك', starter: 'كل صباح، أول شيء أفعله هو ___.' },
  {
    id: 'tt-ice-language',
    prompt: 'لحظة مع اللغات',
    starter: 'أعرف كيف أقول «مرحبًا» بـ___ لغات.',
  },
  { id: 'tt-ice-job', prompt: 'عمل قمت به', starter: 'عملت مرة كـ___ لمدة ___.' },
  { id: 'tt-ice-luck', prompt: 'لحظة حظ', starter: 'وجدت مرة ___ بالصدفة تمامًا.' },
  { id: 'tt-ice-pet', prompt: 'حيوان في حياتك', starter: 'كان عندي ___ اسمه ___.' },
  { id: 'tt-ice-never', prompt: 'شيء لم تفعله أبدًا', starter: 'لم ___ أبدًا في حياتي.' },
];

export const TWO_TRUTHS_ICEBREAKERS: Readonly<
  Record<QuizPackLanguageCode, readonly TwoTruthsIcebreaker[]>
> = { en: EN, fr: FR, ar: AR };

export function twoTruthsIcebreakersForLanguage(
  languageCode: QuizPackLanguageCode,
): readonly TwoTruthsIcebreaker[] {
  return TWO_TRUTHS_ICEBREAKERS[languageCode] ?? EN;
}
