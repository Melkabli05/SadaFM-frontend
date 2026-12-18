import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { ChatCorrection } from './chat-correction';

describe('ChatCorrection', () => {
  it('highlights only the changed characters of a short correction', () => {
    const fixture = TestBed.createComponent(ChatCorrection);
    fixture.componentRef.setInput('original', 'et');
    fixture.componentRef.setInput('corrected', 'etT');
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('mark')?.textContent).toBe('T');
    expect(host.querySelector('del')).toBeNull();
  });

  it('shows the removed word, highlights its replacement, and jumps to the source', () => {
    const fixture = TestBed.createComponent(ChatCorrection);
    fixture.componentRef.setInput('reply', {
      messageId: 'original',
      kind: 'TEXT',
      snippet: 'I goed yesterday.',
      deleted: false,
    });
    fixture.componentRef.setInput('corrected', 'I went yesterday.');
    const jump = vi.fn();
    fixture.componentInstance.jump.subscribe(jump);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('del')?.textContent).toBe('goed');
    expect(host.querySelector('mark')?.textContent).toBe('went');
    host.querySelector('button')?.click();
    expect(jump).toHaveBeenCalledExactlyOnceWith('original');
  });

  it.each([
    ['ddhd', 'ddrrr'],
    ['ddhd', 'ddhL'],
    ['note  book', 'notebook'],
    ['notebook', 'note book'],
    ['مرحبا؟', 'مرحبا!'],
  ])('preserves all authored whitespace from %s to %s', (original, corrected) => {
    const fixture = TestBed.createComponent(ChatCorrection);
    fixture.componentRef.setInput('reply', {
      messageId: 'source',
      kind: 'TEXT',
      snippet: original,
      deleted: false,
    });
    fixture.componentRef.setInput('corrected', corrected);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.excerpt')?.textContent).toBe(original);
    expect(host.querySelector('.suggestion .wording')?.textContent).toBe(corrected);
  });

  it('does not consult cached text for a masked original or diff a clipped preview', () => {
    const fixture = TestBed.createComponent(ChatCorrection);
    fixture.componentRef.setInput('reply', {
      messageId: 'original',
      kind: 'TEXT',
      snippet: 'hidden text',
      deleted: true,
    });
    fixture.componentRef.setInput('original', 'hidden text');
    fixture.componentRef.setInput('corrected', 'New text');
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.textContent).not.toContain('hidden text');
    expect(host.textContent).toContain('Original message unavailable');
    expect(host.querySelector('button, del, mark')).toBeNull();

    fixture.componentRef.setInput('original', null);
    fixture.componentRef.setInput('reply', {
      messageId: 'original',
      kind: 'TEXT',
      snippet: 'a'.repeat(157) + '...',
      deleted: false,
    });
    fixture.detectChanges();
    expect(host.querySelector('button')).not.toBeNull();
    expect(host.querySelector('del, mark')).toBeNull();
  });
});
