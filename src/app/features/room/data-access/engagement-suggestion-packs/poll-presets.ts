import type { SmartPollPreset } from '../../models/room-engagement-suggestions.model';

export function getPollPresets(lang: string): readonly SmartPollPreset[] {
  const langPoll: SmartPollPreset = lang
    ? {
        label: `${lang} pace`,
        question: `How fast should we speak ${lang} right now?`,
        optionA: 'Natural & fast',
        optionB: 'Slow & clear',
      }
    : {
        label: 'Speaking vibe',
        question: 'Which vibe should we lean into?',
        optionA: 'Casual everyday talk',
        optionB: 'Clear & steady',
      };

  const pollPresets: readonly SmartPollPreset[] = [
    langPoll,
    {
      label: 'Feedback timing',
      question: 'When someone helps with phrasing, how do you prefer it?',
      optionA: 'Right in chat',
      optionB: 'Wait till I finish',
    },
    {
      label: 'Subtitles',
      question: lang ? `Watching a movie in ${lang}:` : 'Watching shows in your target language:',
      optionA: 'Target subtitles on',
      optionB: 'No subtitles',
    },
    {
      label: 'Next round',
      question: 'What should we do next?',
      optionA: 'Quick stories',
      optionB: 'Natural phrases',
    },
  ];

  return pollPresets;
}
