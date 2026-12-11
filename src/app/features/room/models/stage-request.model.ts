export type StageRequestPendingAction =
  | 'raisingHand'
  | 'loweringHand'
  | 'acceptingHand'
  | 'decliningHand'
  | 'inviting'
  | 'cancellingInvite'
  | 'acceptingInvite'
  | 'decliningInvite'
  | 'claimingSeat'
  | 'leavingStage';

export type StageRequestErrorCode =
  | 'stage-full'
  | 'already-on-stage'
  | 'invite-already-pending'
  | 'invite-not-found'
  | 'cannot-raise-hand'
  | 'not-in-room'
  | 'unknown';

export interface StageRequestError {
  readonly code: StageRequestErrorCode;
  readonly message: string;
}

/**
 * Single discriminated-union representation of a participant's stage request state.
 * Mirrors backend Redis truth (StageState.java:12-17, claim_stage_seat.lua,
 * accept_stage_invite.lua, invite_to_stage.lua, raise_hand.lua).
 */
import type { MicroMicIntent } from './live-room.model';

export interface QueueTurnInfo {
  readonly intent?: MicroMicIntent | null;
  readonly requestedMode: 'STANDARD' | 'MICRO_MIC';
  readonly shareIntent: boolean;
}

export type StageRequestState =
  | {
      readonly kind: 'none';
      readonly pending?: StageRequestPendingAction;
      readonly error?: StageRequestError;
    }
  | {
      readonly kind: 'handRaised';
      readonly queuePosition: number;
      readonly queue?: QueueTurnInfo;
      readonly pending?: StageRequestPendingAction;
      readonly error?: StageRequestError;
    }
  | {
      readonly kind: 'invited';
      readonly inviteId: string;
      readonly pending?: StageRequestPendingAction;
      readonly error?: StageRequestError;
    }
  | {
      readonly kind: 'handRaisedAndInvited';
      readonly queuePosition: number;
      readonly queue?: QueueTurnInfo;
      readonly inviteId: string;
      readonly pending?: StageRequestPendingAction;
      readonly error?: StageRequestError;
    }
  | {
      readonly kind: 'onStage';
      readonly pending?: StageRequestPendingAction;
      readonly error?: StageRequestError;
    };

export interface ActiveStageInvite {
  readonly inviteId: string;
  readonly roomId: string;
  readonly roomTitle: string;
  readonly inviterId?: string | null;
  readonly inviterLabel: string;
  readonly inviterAvatarUrl: string | null;
  readonly inviterInitial: string;
  readonly inviterChipClass: string;
  readonly expiresAt?: string | null;
  readonly hasRaisedHand: boolean;
  readonly pending?: 'acceptingInvite' | 'decliningInvite';
  readonly error?: StageRequestError;
}
