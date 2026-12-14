import type {
  EngagementMode,
  EngagementSnapshot,
  PollChoice,
  RoomPoll,
} from '../../../shared/models/voice-room.model';

interface EngagementPeekButtonBase {
  readonly label: string;
  readonly picked: boolean;
  readonly ariaLabel: string;
}

export type EngagementPeekButton =
  | (EngagementPeekButtonBase & { readonly kind: 'poll'; readonly choice: PollChoice })
  | (EngagementPeekButtonBase & { readonly kind: 'activity'; readonly choice: number });

export interface LiveEngagementPeek {
  readonly kind: 'poll' | 'activity';
  readonly iconKind: EngagementMode | 'POLL';
  readonly id: string;
  readonly icon: string;
  readonly title: string;
  readonly prompt: string;
  readonly hint: string | null;
  readonly metaLabel: string;
  readonly timerLabel: string | null;
  readonly timerPercent: number | null;
  readonly endingSoon: boolean;
  readonly buttons: readonly EngagementPeekButton[];
  readonly hasSwitchableOther: boolean;
  readonly switchTarget: 'poll' | 'activity' | null;
  readonly switchLabel: string | null;
}

export interface QuizChainPeekMeta {
  readonly currentNumber: number;
  readonly totalCount: number;
  readonly remainingCount?: number;
  readonly categoryLabel: string;
}

export interface WordPeekMeta {
  readonly pattern?: string | null;
  readonly solverCount?: number;
  readonly chainNumber?: number | null;
  readonly chainTotal?: number | null;
}

export interface QuizPeekMeta {
  readonly sessionPoints: number;
  readonly streak: number;
  readonly isCorrect?: boolean | null;
  readonly roundPoints?: number;
  readonly correctCount?: number;
  readonly totalVotes?: number;
}

export interface TruthsPeekMeta {
  readonly isAuthor: boolean;
  readonly sessionPoints: number;
  readonly streak: number;
  readonly isCorrect?: boolean | null;
  readonly roundPoints?: number;
  readonly fooledCount?: number;
  readonly totalVotes?: number;
}

export interface StoryPeekMeta {
  readonly lineCount: number;
  readonly targetBeats: number;
  readonly contributorCount: number;
  readonly latestLine?: string | null;
}

export interface HotSeatPeekMeta {
  readonly speakerName?: string | null;
}

export interface BuildEngagementPeekParams {
  readonly snapshot: EngagementSnapshot | null;
  readonly visiblePoll: RoomPoll | null;
  readonly focus: 'activity' | 'poll';
  readonly nowMs: number;
  readonly serverOffsetMs?: number;
  readonly chainMeta?: QuizChainPeekMeta | null;
  readonly wordMeta?: WordPeekMeta | null;
  readonly quizMeta?: QuizPeekMeta | null;
  readonly truthsMeta?: TruthsPeekMeta | null;
  readonly storyMeta?: StoryPeekMeta | null;
  readonly hotSeatMeta?: HotSeatPeekMeta | null;
}

export function formatPeekTimer(seconds: number | null): string | null {
  if (seconds === null) return null;
  if (seconds <= 0) return 'Wrap up';
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function activityPeekTitle(type: EngagementMode): string {
  switch (type) {
    case 'HOT_SEAT':
      return 'Hot seat';
    case 'TWO_TRUTHS':
      return 'Two truths';
    case 'FINISH_SENTENCE':
      return 'Story chain';
    case 'QUIZ_ROUND':
      return 'Quick quiz';
    case 'WORD_CHALLENGE':
      return 'Word clue';
  }
}

export function activityPeekIcon(type: EngagementMode): string {
  switch (type) {
    case 'HOT_SEAT':
      return 'local_fire_department';
    case 'TWO_TRUTHS':
      return 'psychology';
    case 'FINISH_SENTENCE':
      return 'edit_note';
    case 'QUIZ_ROUND':
      return 'quiz';
    case 'WORD_CHALLENGE':
      return 'lightbulb';
  }
}

export function buildEngagementPeekModel(
  params: BuildEngagementPeekParams,
): LiveEngagementPeek | null {
  const {
    snapshot,
    visiblePoll,
    focus,
    nowMs,
    serverOffsetMs = 0,
    chainMeta = null,
    wordMeta = null,
    quizMeta = null,
    truthsMeta = null,
    storyMeta = null,
    hotSeatMeta = null,
  } = params;
  const activity = snapshot?.activity ?? null;

  if (!activity && !visiblePoll) return null;

  const hasBoth = Boolean(activity && visiblePoll);
  const showPoll = Boolean(visiblePoll && (!activity || focus === 'poll'));

  if (showPoll && visiblePoll) {
    const total = visiblePoll.countA + visiblePoll.countB;
    const buttons: EngagementPeekButton[] =
      visiblePoll.status === 'OPEN'
        ? [
            {
              kind: 'poll',
              label: 'A',
              choice: 'A',
              picked: snapshot?.myPollVote === 'A',
              ariaLabel: `Vote A: ${visiblePoll.optionA}`,
            },
            {
              kind: 'poll',
              label: 'B',
              choice: 'B',
              picked: snapshot?.myPollVote === 'B',
              ariaLabel: `Vote B: ${visiblePoll.optionB}`,
            },
          ]
        : [];

    return {
      kind: 'poll',
      iconKind: 'POLL',
      id: visiblePoll.id,
      icon: 'thumbs_up_down',
      title: 'Poll',
      prompt: visiblePoll.question,
      hint: `A: ${visiblePoll.optionA} · B: ${visiblePoll.optionB}`,
      metaLabel:
        visiblePoll.status === 'CLOSED'
          ? `Final · ${total} ${total === 1 ? 'vote' : 'votes'}`
          : visiblePoll.resultsHidden
            ? 'Results hidden until it closes'
            : total === 0
              ? 'Vote now'
              : `${total} ${total === 1 ? 'vote' : 'votes'}`,
      timerLabel: null,
      timerPercent: null,
      endingSoon: false,
      buttons,
      hasSwitchableOther: hasBoth,
      switchTarget: hasBoth ? 'activity' : null,
      switchLabel: hasBoth && activity ? activityPeekTitle(activity.type) : null,
    };
  }

  if (!activity) return null;

  const isRevealed =
    (activity.type === 'QUIZ_ROUND' &&
      activity.answerIndex !== null &&
      activity.answerIndex !== undefined) ||
    (activity.type === 'TWO_TRUTHS' &&
      activity.oddIndex !== null &&
      activity.oddIndex !== undefined) ||
    (activity.type === 'WORD_CHALLENGE' && Boolean(activity.answerText));

  const remainingSeconds =
    !isRevealed && activity.endsAt != null
      ? Math.max(0, Math.ceil((activity.endsAt - (nowMs + serverOffsetMs)) / 1000))
      : null;
  // Story progress is already in metaLabel; repeating it as the timer
  // showed the same count twice in the peek bar.
  const timerLabel = formatPeekTimer(remainingSeconds);
  const timerPercent =
    isRevealed || activity.endsAt == null
      ? null
      : Math.max(
          0,
          Math.min(
            100,
            Math.round(((activity.endsAt - (nowMs + serverOffsetMs)) / Math.max(1000, activity.endsAt - activity.startedAt)) * 100),
          ),
        );
  const endingSoon = remainingSeconds !== null && remainingSeconds > 0 && remainingSeconds <= 10;

  let prompt = activity.prompt?.trim() ?? '';
  let buttons: EngagementPeekButton[] = [];
  const totalVotes = (activity.counts ?? []).reduce(
    (sum, n) => sum + (Number.isFinite(n) ? n : 0),
    0,
  );
  let metaLabel = '';
  let hint: string | null = null;

  if (activity.type === 'HOT_SEAT') {
    if (hotSeatMeta?.speakerName) {
      hint = `Speaking now: ${hotSeatMeta.speakerName}`;
    }
  } else if (activity.type === 'FINISH_SENTENCE') {
    if (storyMeta?.latestLine) {
      hint = storyMeta.latestLine;
    }
    if (storyMeta) {
      const progress =
        storyMeta.targetBeats > 0
          ? `${storyMeta.lineCount} of ${storyMeta.targetBeats} lines`
          : `${storyMeta.lineCount} ${storyMeta.lineCount === 1 ? 'line' : 'lines'}`;
      metaLabel =
        storyMeta.contributorCount > 0
          ? `${progress} · ${storyMeta.contributorCount} ${
              storyMeta.contributorCount === 1 ? 'contributor' : 'contributors'
            }`
          : progress;
    }
  } else if (activity.type === 'TWO_TRUTHS') {
    const statements = activity.statements ?? [];
    const revealed = activity.oddIndex !== null && activity.oddIndex !== undefined;
    if (statements.length === 0) {
      prompt = 'Waiting for 3 statements…';
    } else if (revealed) {
      const lieIdx = activity.oddIndex ?? 0;
      prompt = `Lie was #${lieIdx + 1}: ${statements[lieIdx] ?? ''}`;
      if (truthsMeta) {
        if (truthsMeta.isAuthor && truthsMeta.totalVotes != null) {
          hint =
            (truthsMeta.fooledCount ?? 0) > 0
              ? `Fooled ${truthsMeta.fooledCount} of ${truthsMeta.totalVotes} (+${truthsMeta.roundPoints ?? 0} pts)`
              : `Spotted by the room (0 fooled)`;
        } else if (truthsMeta.isCorrect === true) {
          const streakNote = truthsMeta.streak > 1 ? ` · ${truthsMeta.streak} streak` : '';
          hint = `Spotted (+${truthsMeta.roundPoints ?? 0} pts${streakNote})`;
        } else if (truthsMeta.isCorrect === false) {
          hint = 'Missed this bluff';
        }
        if (truthsMeta.sessionPoints > 0) {
          metaLabel = `${truthsMeta.sessionPoints} pts`;
        }
      }
    } else {
      prompt = 'Spot the lie — pick 1, 2, or 3';
      buttons = statements.map((statement, index) => ({
        kind: 'activity',
        label: String(index + 1),
        choice: index,
        picked: snapshot?.myGuess === index,
        ariaLabel: `Guess statement ${index + 1}: ${statement}`,
      }));
      const pickedIdx = snapshot?.myGuess;
      if (pickedIdx != null && statements[pickedIdx]) {
        hint = `Your guess #${pickedIdx + 1}: ${statements[pickedIdx]}`;
      }
      metaLabel = [
        truthsMeta && truthsMeta.sessionPoints > 0 ? `${truthsMeta.sessionPoints} pts` : '',
        totalVotes > 0 ? `${totalVotes} ${totalVotes === 1 ? 'guess' : 'guesses'}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
    }
  } else if (activity.type === 'QUIZ_ROUND') {
    const options = activity.options ?? [];
    const revealed = activity.answerIndex !== null && activity.answerIndex !== undefined;
    const chainTag =
      chainMeta && chainMeta.totalCount > 1
        ? `Quiz ${chainMeta.currentNumber}/${chainMeta.totalCount}`
        : null;
    if (revealed) {
      const answer = options[activity.answerIndex ?? -1] ?? '';
      prompt = answer ? `Answer: ${answer}` : prompt || 'Quiz revealed';
      const outcomeParts: string[] = [];
      if (quizMeta?.isCorrect === true) {
        const streakSuffix = quizMeta.streak > 1 ? ` · ${quizMeta.streak} streak` : '';
        outcomeParts.push(`Right (+${quizMeta.roundPoints ?? 0} pts${streakSuffix})`);
      } else if (quizMeta?.isCorrect === false) {
        outcomeParts.push('Wrong');
      } else {
        outcomeParts.push('No pick');
      }
      if (quizMeta && (quizMeta.totalVotes ?? 0) > 0) {
        outcomeParts.push(`${quizMeta.correctCount ?? 0}/${quizMeta.totalVotes} right`);
      }
      if (outcomeParts.length > 0) {
        hint = outcomeParts.join(' · ');
      }
      metaLabel = [
        chainTag,
        quizMeta && quizMeta.sessionPoints > 0 ? `${quizMeta.sessionPoints} pts` : '',
      ]
        .filter(Boolean)
        .join(' · ');
    } else if (options.length > 0) {
      prompt = prompt || 'Pick the right answer';
      buttons = options.map((option, index) => ({
        kind: 'activity',
        label: String(index + 1),
        choice: index,
        picked: snapshot?.myGuess === index,
        ariaLabel: `Answer ${index + 1}: ${option}`,
      }));
      const pickedIdx = snapshot?.myGuess;
      if (pickedIdx != null && options[pickedIdx]) {
        hint = `Picked #${pickedIdx + 1}: ${options[pickedIdx]}`;
      }
      metaLabel = [
        chainTag,
        quizMeta && quizMeta.sessionPoints > 0 ? `${quizMeta.sessionPoints} pts` : '',
        totalVotes > 0 ? `${totalVotes} answered` : '',
      ]
        .filter(Boolean)
        .join(' · ');
    }
  } else if (activity.type === 'WORD_CHALLENGE') {
    const wordChainTag =
      wordMeta?.chainNumber && wordMeta?.chainTotal && wordMeta.chainTotal > 1
        ? `Word ${wordMeta.chainNumber}/${wordMeta.chainTotal}`
        : null;
    if (activity.answerText) {
      prompt = activity.answerText;
      metaLabel = wordChainTag ?? '';
    } else {
      const pattern = wordMeta?.pattern ?? activity.wordMask ?? null;
      if (pattern) {
        hint = pattern;
      }
      const solverLabel =
        wordMeta?.solverCount && wordMeta.solverCount > 0 ? `${wordMeta.solverCount} solved` : null;
      metaLabel = [wordChainTag, solverLabel].filter(Boolean).join(' · ');
    }
  }

  const pollNeedsVote =
    hasBoth &&
    visiblePoll?.status === 'OPEN' &&
    snapshot?.myPollVote !== 'A' &&
    snapshot?.myPollVote !== 'B';

  return {
    kind: 'activity',
    iconKind: activity.type,
    id: activity.id,
    icon: activityPeekIcon(activity.type),
    title: activityPeekTitle(activity.type),
    prompt,
    hint,
    metaLabel,
    timerLabel,
    timerPercent,
    endingSoon,
    buttons,
    hasSwitchableOther: hasBoth,
    switchTarget: hasBoth ? 'poll' : null,
    switchLabel: hasBoth ? (pollNeedsVote ? 'Poll · Vote' : 'Poll') : null,
  };
}
