import type { StageRequestState } from '../models/stage-request.model';
import {
  canHostAcceptRaisedHand,
  canHostCancelInvite,
  canHostDeclineRaisedHand,
  canHostInviteListener,
  classifyStageProblem,
  deriveStageRequestState,
  describeListenerStageState,
  hasPendingInvite,
  hasRaisedHand,
  isStageRequestPending,
} from './stage-request.utils';

describe('stage-request.utils', () => {
  it('derives all five discriminated union variants deterministically', () => {
    expect(
      deriveStageRequestState({ onStage: false, queuePosition: 0, inviteId: null }),
    ).toEqual({ kind: 'none' });

    expect(
      deriveStageRequestState({ onStage: false, queuePosition: 2, inviteId: null }),
    ).toEqual({ kind: 'handRaised', queuePosition: 2 });

    expect(
      deriveStageRequestState({ onStage: false, queuePosition: 0, inviteId: 'inv-1' }),
    ).toEqual({ kind: 'invited', inviteId: 'inv-1' });

    expect(
      deriveStageRequestState({ onStage: false, queuePosition: 1, inviteId: 'inv-1' }),
    ).toEqual({ kind: 'handRaisedAndInvited', queuePosition: 1, inviteId: 'inv-1' });

    // On-stage always dominates even if stale queue/invite inputs exist
    expect(
      deriveStageRequestState({ onStage: true, queuePosition: 1, inviteId: 'inv-1' }),
    ).toEqual({ kind: 'onStage' });
  });

  it('allows host to accept or decline a raised hand even when an invite is already pending', () => {
    const both: StageRequestState = {
      kind: 'handRaisedAndInvited',
      queuePosition: 1,
      inviteId: 'room-1:u-1:1',
    };
    expect(hasRaisedHand(both)).toBe(true);
    expect(hasPendingInvite(both)).toBe(true);
    expect(canHostAcceptRaisedHand(both, false)).toBe(true);
    expect(canHostAcceptRaisedHand(both, true)).toBe(false);
    expect(canHostDeclineRaisedHand(both)).toBe(true);
    expect(canHostCancelInvite(both)).toBe(true);
    expect(canHostInviteListener(both, false)).toBe(false);
    expect(describeListenerStageState(both)).toBe('hand raised, stage invite pending');
  });

  it('never allows answering a raised hand with an unsolicited invite', () => {
    const handOnly: StageRequestState = { kind: 'handRaised', queuePosition: 1 };
    expect(canHostAcceptRaisedHand(handOnly, false)).toBe(true);
    expect(canHostDeclineRaisedHand(handOnly)).toBe(true);
    expect(canHostInviteListener(handOnly, false)).toBe(false);
    expect(canHostCancelInvite(handOnly)).toBe(false);
  });

  it('blocks duplicate host actions while a pending mutation is in flight', () => {
    const pendingAccept: StageRequestState = {
      kind: 'handRaised',
      queuePosition: 1,
      pending: 'acceptingHand',
    };
    expect(isStageRequestPending(pendingAccept)).toBe(true);
    expect(canHostAcceptRaisedHand(pendingAccept, false)).toBe(false);
    expect(canHostDeclineRaisedHand(pendingAccept)).toBe(false);

    const pendingInvite: StageRequestState = {
      kind: 'none',
      pending: 'inviting',
    };
    expect(canHostInviteListener(pendingInvite, false)).toBe(false);
  });

  it('classifies RFC 9457 backend stage problem URIs accurately', () => {
    expect(
      classifyStageProblem(409, 'urn:SadaFM:live-communication:problem:stage-full'),
    ).toBe('stage-full');
    expect(
      classifyStageProblem(409, 'urn:SadaFM:live-communication:problem:already-on-stage'),
    ).toBe('already-on-stage');
    expect(
      classifyStageProblem(
        409,
        'urn:SadaFM:live-communication:problem:stage-invite-already-pending',
      ),
    ).toBe('invite-already-pending');
    expect(
      classifyStageProblem(404, 'urn:SadaFM:live-communication:problem:stage-invite-not-found'),
    ).toBe('invite-not-found');
    expect(
      classifyStageProblem(403, 'urn:SadaFM:live-communication:problem:cannot-raise-hand'),
    ).toBe('cannot-raise-hand');
    expect(
      classifyStageProblem(403, 'urn:SadaFM:live-communication:problem:not-a-participant'),
    ).toBe('not-in-room');
    expect(classifyStageProblem(404, undefined)).toBe('invite-not-found');
    expect(classifyStageProblem(500, undefined)).toBe('unknown');
  });
});
