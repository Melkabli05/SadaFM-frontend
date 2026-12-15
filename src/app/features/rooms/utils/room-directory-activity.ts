import type {
  RoomDirectoryEngagement,
  VoiceRoomDto,
} from '../../../shared/models/voice-room.model';
import type { RoomCardActivity } from '../ui/room-card/room-card';

const ACTIVITIES = new Map<string, RoomCardActivity>([
  [
    'HOT_SEAT',
    { label: 'Hot seat', icon: 'local_fire_department', colorClass: 'activity-hot-seat' },
  ],
  ['QUIZ_ROUND', { label: 'Quick quiz', icon: 'quiz', colorClass: 'activity-quiz' }],
  ['WORD_CHALLENGE', { label: 'Word clue', icon: 'psychology', colorClass: 'activity-word-clue' }],
  [
    'TWO_TRUTHS',
    { label: 'Two truths and a lie', icon: 'theater_comedy', colorClass: 'activity-two-truths' },
  ],
  [
    'FINISH_SENTENCE',
    { label: 'Story chain', icon: 'auto_stories', colorClass: 'activity-story-chain' },
  ],
]);
const POLL: RoomCardActivity = { label: 'Poll', icon: 'poll', colorClass: 'activity-poll' };

export function directoryActivityFor(
  summary: RoomDirectoryEngagement | null | undefined,
  now: number,
): RoomCardActivity | null {
  if (!summary) return null;
  const activity = summary.activity ? ACTIVITIES.get(summary.activity) : undefined;
  if (activity) return activity;
  return summary.pollOpen && (summary.pollEndsAt == null || summary.pollEndsAt > now) ? POLL : null;
}

export function nextDirectoryPollDeadline(
  rooms: readonly Pick<VoiceRoomDto, 'engagement'>[],
  now: number,
): number | null {
  let next: number | null = null;
  for (const { engagement } of rooms) {
    const deadline = engagement?.pollEndsAt;
    if (
      engagement?.pollOpen &&
      deadline != null &&
      deadline > now &&
      (next === null || deadline < next)
    ) {
      next = deadline;
    }
  }
  return next;
}
