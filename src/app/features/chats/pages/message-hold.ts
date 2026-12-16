type Start = Pick<PointerEvent, 'pointerType' | 'isPrimary' | 'button' | 'clientX'>;

export function mayHoldMessage(event: Start, width: number, noSelection: boolean): boolean {
  return (
    noSelection &&
    event.isPrimary &&
    event.pointerType === 'touch' &&
    event.button === 0 &&
    event.clientX > 24 &&
    event.clientX < width - 24
  );
}

export function messageHoldMoved(
  start: { x: number; y: number },
  event: Pick<PointerEvent, 'clientX' | 'clientY'>,
): boolean {
  return Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10;
}

/** Signed horizontal movement toward the conversation's inline end. */
export function replySwipeDistance(
  start: { x: number; y: number },
  event: Pick<PointerEvent, 'clientX' | 'clientY'>,
  rtl: boolean,
): number {
  const inline = (event.clientX - start.x) * (rtl ? -1 : 1);
  return inline > 0 && inline > Math.abs(event.clientY - start.y) * 1.5 ? inline : 0;
}
