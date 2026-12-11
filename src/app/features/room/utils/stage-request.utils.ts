import type {
  StageRequestError,
  StageRequestErrorCode,
  StageRequestPendingAction,
  QueueTurnInfo,
  StageRequestState,
} from '../models/stage-request.model';

export function assertNever(value: never): never {
  throw new Error(`Unhandled stage request state: ${JSON.stringify(value)}`);
}

export interface DeriveStageRequestInput {
  readonly onStage: boolean;
  readonly queuePosition: number;
  readonly inviteId: string | null;
  readonly queue?: QueueTurnInfo;
  readonly pending?: StageRequestPendingAction;
  readonly error?: StageRequestError;
}

export function deriveStageRequestState(input: DeriveStageRequestInput): StageRequestState {
  const meta = {
    ...(input.pending ? { pending: input.pending } : {}),
    ...(input.error ? { error: input.error } : {}),
  };

  if (input.onStage) {
    return { kind: 'onStage', ...meta };
  }

  const hasHand = input.queuePosition > 0;
  const inviteId = input.inviteId;

  if (hasHand && inviteId) {
    return {
      kind: 'handRaisedAndInvited',
      queuePosition: input.queuePosition,
      ...(input.queue ? { queue: input.queue } : {}),
      inviteId,
      ...meta,
    };
  }

  if (hasHand) {
    return {
      kind: 'handRaised',
      queuePosition: input.queuePosition,
      ...(input.queue ? { queue: input.queue } : {}),
      ...meta,
    };
  }

  if (inviteId) {
    return {
      kind: 'invited',
      inviteId,
      ...meta,
    };
  }

  return { kind: 'none', ...meta };
}

export function hasRaisedHand(state: StageRequestState): boolean {
  switch (state.kind) {
    case 'handRaised':
    case 'handRaisedAndInvited':
      return true;
    case 'none':
    case 'invited':
    case 'onStage':
      return false;
    default:
      return assertNever(state);
  }
}

export function hasPendingInvite(state: StageRequestState): boolean {
  switch (state.kind) {
    case 'invited':
    case 'handRaisedAndInvited':
      return true;
    case 'none':
    case 'handRaised':
    case 'onStage':
      return false;
    default:
      return assertNever(state);
  }
}

export function isStageRequestPending(state: StageRequestState): boolean {
  return state.pending !== undefined;
}

/**
 * Host/moderator may accept a raised hand via POST /stage/promote/{targetUserId}
 * for BOTH `handRaised` and `handRaisedAndInvited` (claim_stage_seat.lua atomically
 * settles both the raised hand and any pending invite).
 */
export function canHostAcceptRaisedHand(state: StageRequestState, isStageFull: boolean): boolean {
  if (isStageFull || state.pending !== undefined) return false;
  switch (state.kind) {
    case 'handRaised':
    case 'handRaisedAndInvited':
      return true;
    case 'none':
    case 'invited':
    case 'onStage':
      return false;
    default:
      return assertNever(state);
  }
}

export function canHostDeclineRaisedHand(state: StageRequestState): boolean {
  if (state.pending !== undefined) return false;
  switch (state.kind) {
    case 'handRaised':
    case 'handRaisedAndInvited':
      return true;
    case 'none':
    case 'invited':
    case 'onStage':
      return false;
    default:
      return assertNever(state);
  }
}

/**
 * Host/moderator may send an unsolicited stage invite ONLY when the listener
 * has neither a raised hand nor an existing pending invite.
 * Raised-hand requests are accepted or declined, never answered with an invite.
 */
export function canHostInviteListener(state: StageRequestState, isStageFull: boolean): boolean {
  if (isStageFull || state.pending !== undefined) return false;
  switch (state.kind) {
    case 'none':
      return true;
    case 'handRaised':
    case 'invited':
    case 'handRaisedAndInvited':
    case 'onStage':
      return false;
    default:
      return assertNever(state);
  }
}

export function canHostCancelInvite(state: StageRequestState): boolean {
  if (state.pending !== undefined) return false;
  switch (state.kind) {
    case 'invited':
    case 'handRaisedAndInvited':
      return true;
    case 'none':
    case 'handRaised':
    case 'onStage':
      return false;
    default:
      return assertNever(state);
  }
}

export function describeListenerStageState(state: StageRequestState): string {
  switch (state.kind) {
    case 'handRaisedAndInvited':
      return 'hand raised, stage invite pending';
    case 'handRaised':
      return 'hand raised';
    case 'invited':
      return 'stage invite pending';
    case 'onStage':
      return 'on stage';
    case 'none':
      return 'listening';
    default:
      return assertNever(state);
  }
}

export function classifyStageProblem(
  status?: number,
  problemType?: string,
): StageRequestErrorCode {
  if (problemType?.endsWith(':stage-full')) return 'stage-full';
  if (problemType?.endsWith(':already-on-stage')) return 'already-on-stage';
  if (problemType?.endsWith(':stage-invite-already-pending')) return 'invite-already-pending';
  if (problemType?.endsWith(':stage-invite-not-found')) return 'invite-not-found';
  if (problemType?.endsWith(':cannot-raise-hand')) return 'cannot-raise-hand';
  if (problemType?.endsWith(':not-a-participant') || problemType?.endsWith(':not-in-room')) {
    return 'not-in-room';
  }
  if (status === 404) return 'invite-not-found';
  return 'unknown';
}
