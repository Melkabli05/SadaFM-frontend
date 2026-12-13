import assert from 'node:assert/strict';
import test from 'node:test';
import type { RoomActivity, RoomPoll } from '../../../shared/models/voice-room.model';
import { deriveActivityStatusCue, derivePollStatusCue } from './engagement-status.utils';

const BASE_QUIZ: RoomActivity = {
  id: 'q1',
  type: 'QUIZ_ROUND',
  authorId: 'host-1',
  startedAt: 1000,
  prompt: 'Capital of Morocco?',
  options: ['Rabat', 'Casablanca', 'Fes', 'Tangier'],
  answerIndex: null,
  counts: [1, 0, 0, 0],
};

test('deriveActivityStatusCue distinguishes host vs participant and pre/post-reveal quiz states', () => {
  const participantUnpicked = deriveActivityStatusCue({
    activity: BASE_QUIZ,
    isHostOrModerator: false,
    isRevealed: false,
    autopilotActive: true,
    myGuess: null,
    totalVotes: 2,
  });
  assert.equal(participantUnpicked.phase, 'waiting');
  assert.match(participantUnpicked.statusText, /Tap an option/i);

  const participantPicked = deriveActivityStatusCue({
    activity: BASE_QUIZ,
    isHostOrModerator: false,
    isRevealed: false,
    autopilotActive: true,
    myGuess: 0,
    totalVotes: 2,
  });
  assert.equal(participantPicked.phase, 'picked');
  assert.match(participantPicked.statusText, /Answer saved/i);

  const hostWaiting = deriveActivityStatusCue({
    activity: BASE_QUIZ,
    isHostOrModerator: true,
    isRevealed: false,
    autopilotActive: true,
    totalVotes: 3,
  });
  assert.equal(hostWaiting.phase, 'waiting');
  assert.match(hostWaiting.statusText, /3 answers in/);

  const chainAdvancing = deriveActivityStatusCue({
    activity: BASE_QUIZ,
    isHostOrModerator: false,
    isRevealed: true,
    autopilotActive: true,
    chainRemainingCount: 2,
    chainTotalCount: 5,
  });
  assert.equal(chainAdvancing.phase, 'advancing');
  assert.match(chainAdvancing.nextActionText, /Next question starts automatically/i);

  const finalRound = deriveActivityStatusCue({
    activity: BASE_QUIZ,
    isHostOrModerator: false,
    isRevealed: true,
    autopilotActive: true,
    chainRemainingCount: 0,
    chainTotalCount: 5,
  });
  assert.equal(finalRound.phase, 'final');
  assert.match(finalRound.nextActionText, /Opening final standings/i);
});

test('deriveActivityStatusCue handles word clue, hot seat, story chain, and two truths', () => {
  const wordSolved = deriveActivityStatusCue({
    activity: { id: 'w1', type: 'WORD_CHALLENGE', authorId: 'u2', startedAt: 1000, prompt: 'Clue' },
    isHostOrModerator: false,
    isRevealed: false,
    autopilotActive: true,
    hasSolvedWord: true,
    wordSolversCount: 1,
  });
  assert.equal(wordSolved.phase, 'picked');
  assert.match(wordSolved.statusText, /Solved/i);

  const hotSeatMine = deriveActivityStatusCue({
    activity: { id: 'h1', type: 'HOT_SEAT', authorId: 'u1', startedAt: 1000, prompt: 'Tell a story' },
    isHostOrModerator: false,
    isRevealed: false,
    autopilotActive: true,
    isMyTurn: true,
  });
  assert.equal(hotSeatMine.statusText, 'Your turn');
  assert.equal(hotSeatMine.nextActionText, '');

  const storyTurn = deriveActivityStatusCue({
    activity: { id: 's1', type: 'FINISH_SENTENCE', authorId: 'u1', startedAt: 1000, prompt: 'Once...' },
    isHostOrModerator: false,
    isRevealed: false,
    autopilotActive: true,
    canContributeStory: true,
  });
  assert.match(storyTurn.statusText, /Your turn/i);
});

test('derivePollStatusCue tracks vote state and auto-close cues', () => {
  const openPoll: RoomPoll = {
    id: 'p1',
    question: 'Faster pace?',
    optionA: 'Yes',
    optionB: 'Keep calm',
    countA: 2,
    countB: 1,
    status: 'OPEN',
  };

  assert.equal(
    derivePollStatusCue({ poll: openPoll, myVote: null, autopilotActive: true }).phase,
    'waiting',
  );
  assert.equal(
    derivePollStatusCue({ poll: openPoll, myVote: 'A', autopilotActive: true }).phase,
    'picked',
  );
  assert.equal(
    derivePollStatusCue({ poll: { ...openPoll, status: 'CLOSED' }, myVote: 'A', autopilotActive: true }).phase,
    'final',
  );
});
