import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { SwipeToReply } from './swipe-to-reply';

@Component({
  imports: [SwipeToReply],
  template: `
    <article [appSwipeToReply]="enabled" (swipedReply)="reply()">
      <span data-swipe-reply-surface>Message</span>
      <button type="button" data-swipe-reply-surface>Play</button>
    </article>
  `,
})
class FixtureComponent {
  enabled = true;
  reply = vi.fn();
}

function pointer(
  target: EventTarget,
  type: string,
  clientX: number,
  clientY: number,
  pointerId = 1,
) {
  const event = new Event(type, { bubbles: true });
  Object.assign(event, {
    pointerId,
    pointerType: 'touch',
    isPrimary: pointerId === 1,
    button: 0,
    clientX,
    clientY,
  });
  target.dispatchEvent(event);
}

function setup(rtl = false) {
  const fixture = TestBed.createComponent(FixtureComponent);
  fixture.detectChanges();
  const host = fixture.nativeElement.querySelector('article') as HTMLElement;
  if (rtl) host.style.direction = 'rtl';
  const bubble = host.querySelector('span')!;
  return { fixture, host, bubble, reply: fixture.componentInstance.reply };
}

describe('SwipeToReply', () => {
  it.each([false, true])('commits an inline swipe and resets the cue (RTL: %s)', (rtl) => {
    const { host, bubble, reply } = setup(rtl);
    const end = rtl ? 115 : 245;
    pointer(bubble, 'pointerdown', 180, 100);
    pointer(window, 'pointermove', end, 101);
    expect(host.classList.contains('reply-swipe-ready')).toBe(true);
    expect(reply).not.toHaveBeenCalled();
    pointer(window, 'pointerup', end, 101);
    expect(reply).toHaveBeenCalledOnce();
    expect(host.classList.contains('reply-swipe-ready')).toBe(false);
    expect(host.style.getPropertyValue('--reply-swipe-shift')).toBe('');
  });

  it.each([
    { x: 200, y: 185 }, // vertical
    { x: 115, y: 101 }, // backward
    { x: 211, y: 102 }, // short horizontal
  ])('does not reply on a vertical, short or backward drag: %j', ({ x, y }) => {
    const { bubble, reply } = setup();
    pointer(bubble, 'pointerdown', 180, 100);
    pointer(window, 'pointermove', x, y);
    pointer(window, 'pointerup', x, y);
    expect(reply).not.toHaveBeenCalled();
  });

  it('ignores interactive targets, browser edges, and multi-touch', () => {
    const { host, bubble, reply } = setup();
    pointer(host.querySelector('button')!, 'pointerdown', 180, 100);
    pointer(window, 'pointerup', 245, 100);
    pointer(bubble, 'pointerdown', 8, 100);
    pointer(window, 'pointerup', 80, 100);
    pointer(bubble, 'pointerdown', 180, 100);
    pointer(window, 'pointerdown', 200, 100, 2);
    pointer(window, 'pointerup', 245, 100);
    expect(reply).not.toHaveBeenCalled();
  });
});
