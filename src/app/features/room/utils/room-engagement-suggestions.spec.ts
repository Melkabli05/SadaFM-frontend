import type { RoomListener, RoomSpeaker } from '../models/live-room.model';
import { buildHotSeatPrompt } from './hot-seat-prompt-builder';
import {
  applyStoryTwist,
  detectRoomTheme,
  formatWordMask,
  getSmartEngagementSuggestions,
  getSmartStoryContinuations,
  hasDuplicateEntries,
  pickNextChainSpeaker,
  sortListenersForMicInvite,
} from './room-engagement-suggestions';

describe('room-engagement-suggestions', () => {
  it('builds fresh Hot Seat sparks from the room topic and recent prompts', () => {
    const context = { roomTopic: 'Street food', roomTitle: 'Casual chat' };
    const first = buildHotSeatPrompt(context, [], () => 0);
    const next = buildHotSeatPrompt(context, [first], () => 0);

    expect(first).toContain('Street food');
    expect(next).not.toBe(first);
    expect(first.length).toBeLessThanOrEqual(200);
  });

  it('uses the room title or a general scene when no pinned topic is set', () => {
    const roomTitlePrompt = buildHotSeatPrompt({ roomTitle: 'Morning espresso' }, [], () => 0);
    const generalPrompt = buildHotSeatPrompt({}, [], () => 0);
    const languagePrompt = buildHotSeatPrompt(
      { roomTitle: 'French conversation practice', practiseLang: 'French' },
      [],
      () => 0.999,
    );

    expect(roomTitlePrompt).toContain('espresso');
    expect(roomTitlePrompt).not.toContain('Morning');
    expect(generalPrompt).toContain('Pineapple on pizza');
    expect(languagePrompt).not.toContain('French conversation practice');
    expect(languagePrompt).toContain('French');
    expect(roomTitlePrompt.length).toBeLessThanOrEqual(200);
    expect(generalPrompt.length).toBeLessThanOrEqual(200);
    expect(languagePrompt.length).toBeLessThanOrEqual(200);
  });

  it('detects themes from room title and topic and tailors prompts + pacing to speaker count', () => {
    expect(detectRoomTheme('Morning Espresso Chat', 'Coffee rituals')).toBe('coffee_food');
    expect(detectRoomTheme('Tokyo Trip Stories', '')).toBe('travel');

    const fastGroup = getSmartEngagementSuggestions({
      roomTitle: 'Morning Espresso Chat',
      practiseLang: 'Japanese',
      speakerCount: 4,
      listenerCount: 6,
    });
    expect(fastGroup.recommendedDurationMinutes).toBe(1);
    expect(fastGroup.recommendedMode).toBe('FINISH_SENTENCE');
    expect(fastGroup.recommendedTab).toBe('warmup');
    expect(fastGroup.hotSeatPrompts[0]).toContain('Japanese');
    expect(fastGroup.pollPresets[0]?.question).toContain('Japanese');
    expect(fastGroup.quizPresets.length).toBeGreaterThanOrEqual(3);
    expect(fastGroup.wordCluePresets[0]?.answerText).toBe('espresso');

    const audienceHeavy = getSmartEngagementSuggestions({
      roomTitle: 'Open Q&A',
      speakerCount: 2,
      listenerCount: 8,
    });
    expect(audienceHeavy.recommendedDurationMinutes).toBe(2);
    expect(audienceHeavy.recommendedTab).toBe('poll');
    expect(audienceHeavy.energyState).toBe('crowded_audience');
    expect(audienceHeavy.autoPick.kind).toBe('POLL');
    expect(audienceHeavy.autoPick.label).toBe('Ask a quick poll');
  });

  it('chooses 1-tap auto-pick actions based on live room energy and title context', () => {
    const quietStage = getSmartEngagementSuggestions({
      roomTitle: 'Evening Chat',
      speakerCount: 1,
      listenerCount: 3,
      microMicEnabled: false,
    });
    expect(quietStage.energyState).toBe('quiet_stage');
    expect(quietStage.autoPick.kind).toBe('MICRO_MIC');
    expect(quietStage.autoPick.label).toBe('Open 30s mic');

    const tokyoCrowd = getSmartEngagementSuggestions({
      roomTitle: 'Tokyo Travel Stories',
      practiseLang: 'Japanese',
      speakerCount: 2,
      listenerCount: 6,
    });
    expect(tokyoCrowd.energyState).toBe('crowded_audience');
    expect(tokyoCrowd.autoPick.kind).toBe('QUIZ_CHAIN');
    expect(tokyoCrowd.autoPick.label).toBe('Play 3-question Tokyo quiz');
    expect(tokyoCrowd.autoPick.quizItems?.length).toBe(3);

    const livelyMultiSpeaker = getSmartEngagementSuggestions({
      roomTitle: 'Coffee Chat',
      speakerCount: 4,
      listenerCount: 2,
    });
    expect(livelyMultiSpeaker.energyState).toBe('balanced');
    expect(livelyMultiSpeaker.autoPick.kind).toBe('FINISH_SENTENCE');
    expect(livelyMultiSpeaker.twoTruthsTemplates[0]?.label).toBe('Speaker confessions');
  });

  it('builds 3 complete 1-tap story continuation lines avoiding duplicates', () => {
    const first = getSmartStoryContinuations({
      roomTitle: 'Tokyo Travel Stories',
      prompt: 'The boarding call came three minutes early…',
    });
    expect(first.length).toBe(3);

    const next = getSmartStoryContinuations({
      roomTitle: 'Tokyo Travel Stories',
      prompt: 'The boarding call came three minutes early…',
      existingLines: [first[0]!],
    });
    expect(next.length).toBe(3);
    expect(next).not.toContain(first[0]!);
  });

  it('formats word masks and applies 1-tap story twists cleanly', () => {
    expect(formatWordMask('train')).toBe('_ _ _ _ _');
    expect(formatWordMask('deja vu')).toBe('_ _ _ _  /  _ _');
    expect(applyStoryTwist('', 'Plot twist:')).toBe('Plot twist: ');
    expect(applyStoryTwist('the cat jumped.', 'Plot twist:')).toBe('Plot twist: the cat jumped.');
    expect(applyStoryTwist('Plot twist: the cat jumped.', 'Plot twist:')).toBe(
      'Plot twist: the cat jumped.',
    );
  });

  it('detects duplicate statements/options case-insensitively and finds next chain speaker', () => {
    expect(hasDuplicateEntries(['Coffee', 'tea', ' COFFEE '])).toBe(true);
    expect(hasDuplicateEntries(['Morning', 'Evening'])).toBe(false);

    const speakers: readonly RoomSpeaker[] = [
      {
        id: 'u1',
        name: 'Nadia',
        initial: 'N',
        chipClass: 'avatar-chip-blue',
        role: 'host',
        muted: false,
        speaking: false,
      },
      {
        id: 'u2',
        name: 'Tariq',
        initial: 'T',
        chipClass: 'avatar-chip-warm',
        role: 'speaker',
        muted: false,
        speaking: false,
      },
    ];
    expect(pickNextChainSpeaker(speakers, 'u1')?.name).toBe('Tariq');
    expect(pickNextChainSpeaker(speakers, 'u2')?.name).toBe('Nadia');
  });

  it('prioritizes preselected and hand-raised listeners above already-invited listeners', () => {
    const listeners: readonly RoomListener[] = [
      {
        id: 'invited',
        name: 'Sam',
        initial: 'S',
        chipClass: 'avatar-chip-blue',
        stageRequest: { kind: 'invited', inviteId: 'r1' },
      },
      {
        id: 'idle',
        name: 'Maya',
        initial: 'M',
        chipClass: 'avatar-chip-green',
        stageRequest: { kind: 'none' },
      },
      {
        id: 'hand',
        name: 'Omar',
        initial: 'O',
        chipClass: 'avatar-chip-warm',
        stageRequest: { kind: 'handRaised', queuePosition: 1 },
      },
    ];

    const sorted = sortListenersForMicInvite(listeners, 'idle');
    expect(sorted.map((l) => l.id)).toEqual(['idle', 'hand', 'invited']);
  });
});
