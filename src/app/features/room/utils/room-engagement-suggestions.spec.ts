import type { RoomListener, RoomSpeaker } from '../models/live-room.model';
import {
  detectRoomTheme,
  getSmartEngagementSuggestions,
  hasDuplicateEntries,
  pickNextChainSpeaker,
  sortListenersForMicInvite,
} from './room-engagement-suggestions';

describe('room-engagement-suggestions', () => {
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

    const audienceHeavy = getSmartEngagementSuggestions({
      roomTitle: 'Open Q&A',
      speakerCount: 2,
      listenerCount: 8,
    });
    expect(audienceHeavy.recommendedDurationMinutes).toBe(2);
    expect(audienceHeavy.recommendedTab).toBe('poll');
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
