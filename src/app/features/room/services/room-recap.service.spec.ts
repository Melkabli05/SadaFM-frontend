import { TestBed } from '@angular/core/testing';
import { buildRecapCopyText, RoomRecapService } from './room-recap.service';

describe('RoomRecapService', () => {
  let service: RoomRecapService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(RoomRecapService);
  });

  it('tracks corrections directed to the user, polls, activities, reactions, and story lines', () => {
    service.startSession('room-1', 'Morning English Café', 'English');
    service.syncMessages(
      [
        {
          id: 'c1',
          authorId: 'host-1',
          author: 'Nadia',
          avatarText: 'N',
          avatarClass: 'grad',
          timeLabel: 'Just now',
          text: 'I went',
          isHost: true,
          isYou: false,
          isDirectedToYou: true,
          correction: {
            originalParts: [{ text: 'I goed', changed: true }],
            correctedParts: [{ text: 'I went', changed: true }],
            tip: 'Go is irregular.',
          },
          reactions: [],
        },
        {
          id: 'c2',
          authorId: 'other-1',
          author: 'Omar',
          avatarText: 'O',
          avatarClass: 'grad',
          timeLabel: 'Just now',
          text: 'Another phrase',
          isHost: false,
          isYou: false,
          isDirectedToYou: false,
          replyToAuthorId: 'someone-else',
          correction: {
            originalParts: [{ text: 'a', changed: true }],
            correctedParts: [{ text: 'b', changed: true }],
          },
          reactions: [],
        },
      ],
      'me-1',
    );
    service.recordPollVote('poll-1');
    service.recordActivityPlay('act-1');
    service.recordStoryLine();
    service.recordReaction();

    expect(service.liveHighlightCount()).toBe(4);

    const completed = service.finalizeSessionIfMeaningful();
    expect(completed).not.toBeNull();
    expect(completed?.correctionsReceived.length).toBe(1);
    expect(completed?.correctionsReceived[0]).toMatchObject({
      original: 'I goed',
      corrected: 'I went',
      tip: 'Go is irregular.',
      author: 'Nadia',
    });
    expect(completed?.pollsVoted).toBe(1);
    expect(completed?.activitiesPlayed).toBe(1);
    expect(completed?.storyLinesAdded).toBe(1);
    expect(completed?.reactionsSent).toBe(1);

    const notesText = buildRecapCopyText(completed!);
    expect(notesText).toContain('I goed -> I went (Go is irregular.)');
    expect(notesText).toContain('1 activities · 1 polls · 1 story lines');

    service.dismissCompletedRecap();
    expect(service.completedRecap()).toBeNull();
  });
});
