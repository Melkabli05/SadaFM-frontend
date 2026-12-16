import { mayHoldMessage, messageHoldMoved } from './message-hold';

describe('message touch hold', () => {
  const touch = { pointerType: 'touch', isPrimary: true, button: 0, clientX: 120 };
  it('only starts with a primary touch away from navigation edges and active selection', () => {
    expect(mayHoldMessage(touch, 320, true)).toBe(true);
    expect(mayHoldMessage(touch, 320, false)).toBe(false);
    expect(mayHoldMessage({ ...touch, clientX: 313 }, 320, true)).toBe(false);
    expect(mayHoldMessage({ ...touch, clientX: 12 }, 320, true)).toBe(false);
    expect(mayHoldMessage({ ...touch, pointerType: 'mouse' }, 320, true)).toBe(false);
    expect(mayHoldMessage({ ...touch, isPrimary: false }, 320, true)).toBe(false);
  });
  it('cancels meaningful vertical or horizontal movement', () => {
    expect(messageHoldMoved({ x: 120, y: 205 }, { clientX: 122, clientY: 210 })).toBe(false);
    expect(messageHoldMoved({ x: 120, y: 205 }, { clientX: 120, clientY: 217 })).toBe(true);
    expect(messageHoldMoved({ x: 120, y: 205 }, { clientX: 132, clientY: 205 })).toBe(true);
  });
});
