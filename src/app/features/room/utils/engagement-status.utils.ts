import type { PollChoice, RoomActivity, RoomPoll } from '../../../shared/models/voice-room.model';

export interface ActivityStatusCue {
  readonly phase: 'waiting' | 'picked' | 'revealed' | 'advancing' | 'final';
  readonly statusText: string;
  readonly nextActionText: string;
}

export interface DeriveActivityStatusParams {
  readonly activity: RoomActivity;
  readonly isHostOrModerator: boolean;
  readonly isRevealed: boolean;
  readonly autopilotActive: boolean;
  readonly myGuess?: number | null;
  readonly totalVotes?: number;
  readonly chainRemainingCount?: number;
  readonly chainTotalCount?: number;
  readonly isAuthor?: boolean;
  readonly hasSolvedWord?: boolean;
  readonly wordSolversCount?: number;
  readonly canContributeStory?: boolean;
  readonly storyLineSubmitted?: boolean;
  readonly storyLineCount?: number;
  readonly storyTargetBeats?: number;
  readonly isMyTurn?: boolean;
  readonly activeSpeakerName?: string | null;
  readonly nextSpeakerName?: string | null;
  readonly canSubmitTruths?: boolean;
}

export function deriveActivityStatusCue(params: DeriveActivityStatusParams): ActivityStatusCue {
  const {
    activity,
    isHostOrModerator,
    isRevealed,
    autopilotActive,
    myGuess = null,
    totalVotes = 0,
    chainRemainingCount = 0,
    chainTotalCount = 1,
    isAuthor = false,
    hasSolvedWord = false,
    wordSolversCount = 0,
    canContributeStory = false,
    storyLineSubmitted = false,
    storyLineCount = 0,
    storyTargetBeats = 5,
    isMyTurn = false,
    activeSpeakerName = null,
    nextSpeakerName = null,
    canSubmitTruths = false,
  } = params;

  switch (activity.type) {
    case 'QUIZ_ROUND': {
      if (isRevealed) {
        if (chainRemainingCount > 0) {
          return {
            phase: 'advancing',
            statusText: 'Round revealed',
            nextActionText: autopilotActive
              ? 'Next question starts automatically'
              : 'Waiting for host to advance',
          };
        }
        if (chainTotalCount > 1) {
          return {
            phase: 'final',
            statusText: 'Quiz chain finished',
            nextActionText: autopilotActive
              ? 'Opening final standings…'
              : 'Final scores saved to standings',
          };
        }
        return {
          phase: 'final',
          statusText: 'Answer revealed',
          nextActionText: 'Scores saved to standings',
        };
      }

      if (myGuess !== null && myGuess !== undefined) {
        return {
          phase: 'picked',
          statusText: 'Answer saved — you can switch until reveal',
          nextActionText: '',
        };
      }

      if (isHostOrModerator) {
        return {
          phase: 'waiting',
          statusText:
            totalVotes > 0 ? `${totalVotes} ${totalVotes === 1 ? 'answer' : 'answers'} in` : '',
          nextActionText: '',
        };
      }

      return {
        phase: 'waiting',
        statusText: 'Tap an option to answer',
        nextActionText: '',
      };
    }

    case 'WORD_CHALLENGE': {
      if (isRevealed) {
        if (chainRemainingCount > 0) {
          return {
            phase: 'advancing',
            statusText: 'Answer revealed',
            nextActionText: autopilotActive
              ? 'Next word starts automatically'
              : 'Host advances when ready',
          };
        }
        return {
          phase: 'final',
          statusText: 'Word revealed',
          nextActionText: 'Scores saved to standings',
        };
      }

      if (hasSolvedWord) {
        return {
          phase: 'picked',
          statusText: 'Solved — score locked in',
          nextActionText: autopilotActive ? 'Revealing full answer shortly…' : 'Waiting for reveal',
        };
      }

      if (isAuthor) {
        return {
          phase: 'waiting',
          statusText:
            wordSolversCount > 0
              ? `${wordSolversCount} ${wordSolversCount === 1 ? 'player' : 'players'} solved`
              : '',
          nextActionText: autopilotActive ? '' : 'Reveal letter hints anytime',
        };
      }

      return {
        phase: 'waiting',
        statusText:
          wordSolversCount > 0
            ? `${wordSolversCount} solved — type your guess`
            : 'Type your guess below',
        nextActionText: autopilotActive
          ? 'Letter hints reveal automatically'
          : 'First solve earns fastest bonus',
      };
    }

    case 'TWO_TRUTHS': {
      const hasStatements = Boolean(activity.statements && activity.statements.length > 0);
      if (!hasStatements) {
        return {
          phase: 'waiting',
          statusText: canSubmitTruths
            ? 'Submit 2 true lines and 1 lie'
            : 'Waiting for 3 lines from stage',
          nextActionText: 'Voting opens as soon as lines arrive',
        };
      }

      if (isRevealed) {
        return {
          phase: 'final',
          statusText: 'Bluff revealed',
          nextActionText: 'Points saved to standings',
        };
      }

      if (isAuthor) {
        return {
          phase: 'waiting',
          statusText:
            totalVotes > 0
              ? `${totalVotes} ${totalVotes === 1 ? 'guess' : 'guesses'} submitted`
              : 'Room is trying to spot your lie',
          nextActionText: autopilotActive
            ? 'Reveals automatically when timer ends'
            : 'Reveal answer anytime',
        };
      }

      if (myGuess !== null && myGuess !== undefined) {
        return {
          phase: 'picked',
          statusText: 'Pick saved',
          nextActionText: 'Reveals automatically when timer ends',
        };
      }

      return {
        phase: 'waiting',
        statusText: 'Pick the statement you think is a lie',
        nextActionText: 'Reveals automatically when timer ends',
      };
    }

    case 'HOT_SEAT': {
      if (isMyTurn) {
        return {
          phase: 'waiting',
          statusText: 'You are in the hot seat',
          nextActionText: 'Tap I’m done when finished',
        };
      }
      return {
        phase: 'waiting',
        statusText: activeSpeakerName ? `${activeSpeakerName} is speaking` : 'Hot seat live',
        nextActionText: nextSpeakerName
          ? `Up next: ${nextSpeakerName}`
          : 'Auto-rotates when timer ends',
      };
    }

    case 'FINISH_SENTENCE': {
      if (canContributeStory) {
        return {
          phase: 'waiting',
          statusText: 'Your turn to continue the story',
          nextActionText: 'Add the next line below',
        };
      }
      if (storyLineSubmitted) {
        return {
          phase: 'picked',
          statusText: 'Line added to the story',
          nextActionText: autopilotActive
            ? 'Moving to the next speaker…'
            : 'The host will pass the turn when ready',
        };
      }
      return {
        phase: 'waiting',
        statusText: activeSpeakerName
          ? `Waiting for ${activeSpeakerName}’s line`
          : storyTargetBeats > 0
            ? `${storyLineCount} of ${storyTargetBeats} lines so far`
            : `${storyLineCount} ${storyLineCount === 1 ? 'line' : 'lines'} so far`,
        nextActionText: nextSpeakerName
          ? `Up next: ${nextSpeakerName}`
          : 'Turns rotate automatically',
      };
    }
  }
}

export function derivePollStatusCue(params: {
  readonly poll: RoomPoll;
  readonly myVote: PollChoice | null | undefined;
  readonly autopilotActive: boolean;
}): ActivityStatusCue {
  const { poll, myVote, autopilotActive } = params;
  const total = poll.countA + poll.countB;

  if (poll.status === 'CLOSED') {
    return {
      phase: 'final',
      statusText: `Final result · ${total} ${total === 1 ? 'vote' : 'votes'}`,
      nextActionText: autopilotActive ? 'This card will hide automatically' : 'Dismiss it when you are done',
    };
  }

  // Hidden results: counts arrive masked to zero, so never quote a total.
  const hidden = poll.resultsHidden === true;
  if (myVote === 'A' || myVote === 'B') {
    return {
      phase: 'picked',
      statusText: hidden
        ? 'Vote saved · results hidden until it closes'
        : `Vote saved · ${total} ${total === 1 ? 'vote' : 'votes'} so far`,
      nextActionText: hidden
        ? 'You can change your vote until it closes'
        : autopilotActive
          ? 'It may close automatically once everyone has voted'
          : 'Results update live',
    };
  }

  return {
    phase: 'waiting',
    statusText: hidden
      ? 'Tap an option to vote · results hidden until it closes'
      : total > 0
        ? `${total} ${total === 1 ? 'vote' : 'votes'} so far — tap an option to vote`
        : 'Tap an option to vote',
    nextActionText: hidden
      ? 'Results will show when the poll closes'
      : autopilotActive
        ? 'It may close automatically once everyone has voted'
        : 'Results update live',
  };
}
