import { directoryActivityFor, nextDirectoryPollDeadline } from './room-directory-activity';

describe('live directory activity presentation', () => {
  it('prioritizes a running activity over a concurrently open poll', () => {
    expect(
      directoryActivityFor({ revision: 1, activity: 'QUIZ_ROUND', pollOpen: true }, 100)?.label,
    ).toBe('Quick quiz');
    expect(directoryActivityFor({ revision: 2, pollOpen: true }, 100)?.label).toBe('Poll');
  });

  it('does not invent unsupported activities or retain an expired poll', () => {
    expect(directoryActivityFor(undefined, 100)).toBeNull();
    expect(
      directoryActivityFor({ revision: 1, activity: 'UNSUPPORTED', pollOpen: false }, 100),
    ).toBeNull();
    expect(directoryActivityFor({ revision: 1, pollOpen: true, pollEndsAt: 101 }, 100)?.label).toBe(
      'Poll',
    );
    expect(directoryActivityFor({ revision: 1, pollOpen: true, pollEndsAt: 101 }, 101)).toBeNull();
    expect(directoryActivityFor({ revision: 1, pollOpen: false, pollEndsAt: 101 }, 100)).toBeNull();
  });

  it('uses the next future deadline so the whole feed can share one timer', () => {
    const rooms = [
      { engagement: { revision: 1, pollOpen: true, pollEndsAt: 120 } },
      { engagement: { revision: 1, pollOpen: true, pollEndsAt: 110 } },
      { engagement: { revision: 1, pollOpen: false, pollEndsAt: 105 } },
    ];
    expect(nextDirectoryPollDeadline(rooms, 100)).toBe(110);
    expect(nextDirectoryPollDeadline(rooms, 110)).toBe(120);
    expect(nextDirectoryPollDeadline(rooms, 120)).toBeNull();
  });
});
