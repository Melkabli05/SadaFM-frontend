import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { buildRecapCopyText, RoomRecapService } from './room-recap.service';

describe('RoomRecapService', () => {
  let service: RoomRecapService;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    service = TestBed.inject(RoomRecapService);
  });

  afterEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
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
        status: 'PENDING',
        canResolve: false,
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
        status: 'PENDING',
        canResolve: false,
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

  it('captures personal notes, saved chat phrases, closed poll outcomes, revealed games, and story lines', () => {
    service.startSession('room-2', 'Tokyo Transit', 'Japanese');

    const added = service.addPersonalNote('  すみません  means excuse me  ');
    expect(added?.text).toBe('すみません means excuse me');

    const toggledOn = service.toggleSavedMessage({
      id: 'm-saved',
      authorId: 'sp-2',
      author: 'Kenji',
      avatarText: 'K',
      avatarClass: 'grad',
      timeLabel: 'Just now',
      text: '次の駅で降ります',
      isHost: false,
      isYou: false,
      reactions: [],
    });
    expect(toggledOn).toBe(true);
    expect(service.savedCorrectionIds().has('m-saved')).toBe(true);

    service.syncMessages([
      {
        id: 'st-1',
        authorId: 'sp-2',
        author: 'Kenji',
        avatarText: 'K',
        avatarClass: 'grad',
        timeLabel: 'Just now',
        text: 'Story: We missed the last train.',
        isHost: false,
        isYou: false,
        reactions: [],
      },
    ]);

    service.recordPollSnapshot(
      {
        id: 'poll-9',
        question: 'Window or aisle seat?',
        optionA: 'Window',
        optionB: 'Aisle',
        status: 'CLOSED',
        countA: 5,
        countB: 2,
      },
      'A',
    );

    service.recordActivitySnapshot(
      {
        id: 'quiz-9',
        type: 'QUIZ_ROUND',
        authorId: 'host',
        startedAt: Date.now() - 10_000,
        prompt: 'Which platform is Yamanote Line?',
        options: ['Track 1', 'Track 4'],
        answerIndex: 1,
      },
    );

    service.recordActivitySnapshot(
      {
        id: 'truths-9',
        type: 'TWO_TRUTHS',
        authorId: 'host',
        startedAt: Date.now() - 5_000,
        statements: ['Suica works on buses', 'Trains never stop at night', 'Shibuya is busy'],
        oddIndex: 1,
      },
      'Last train usually stops around midnight.',
    );

    const liveSnap = service.getLiveSnapshot();
    expect(liveSnap?.personalNotes.length).toBe(1);
    expect(liveSnap?.pollHighlights[0]).toMatchObject({
      question: 'Window or aisle seat?',
      countA: 5,
      countB: 2,
      closed: true,
      myVote: 'A',
    });
    expect(liveSnap?.gameHighlights.length).toBe(2);
    expect(liveSnap?.storyLines[0]).toMatchObject({
      author: 'Kenji',
      text: 'We missed the last train.',
    });

    const completed = service.finalizeSessionIfMeaningful();
    expect(completed).not.toBeNull();
    const copy = buildRecapCopyText(completed!);
    expect(copy).toContain('Your notes:');
    expect(copy).toContain('すみません means excuse me');
    expect(copy).toContain('次の駅で降ります');
    expect(copy).toContain('Poll: Window or aisle seat? — Window (5) vs Aisle (2)');
    expect(copy).toContain('Which platform is Yamanote Line? -> Track 4');
    expect(copy).toContain('Two Truths & One Lie -> Trains never stop at night (Last train usually stops around midnight.)');
    expect(copy).toContain('Story chain:');
    expect(copy).toContain('Kenji: We missed the last train.');

    // Allows adding and deleting personal notes even after leaving the room.
    const postLeaveNote = service.addPersonalNote('Review counter words');
    expect(postLeaveNote).not.toBeNull();
    expect(service.completedRecap()?.personalNotes.length).toBe(2);

    service.removePersonalNote(postLeaveNote!.id);
    expect(service.completedRecap()?.personalNotes.length).toBe(1);
  });

  it('persists completed recap across service re-instantiation until dismissed', () => {
    service.startSession('room-3', 'French Bistro', 'French');
    service.addPersonalNote('Je voudrais un café');
    service.finalizeSessionIfMeaningful();

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const freshService = TestBed.inject(RoomRecapService);
    expect(freshService.completedRecap()?.roomTitle).toBe('French Bistro');
    expect(freshService.completedRecap()?.personalNotes[0]?.text).toBe('Je voudrais un café');

    freshService.dismissCompletedRecap();
    expect(freshService.completedRecap()).toBeNull();
    expect(window.localStorage.getItem('sadafm:session_recap:completed:v1')).toBeNull();
  });
});
