import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ChatsRecipientPicker } from './chats-recipient-picker';

function mount(overrides: Record<string, unknown> = {}) {
  TestBed.configureTestingModule({ imports: [ChatsRecipientPicker] });
  const fixture = TestBed.createComponent(ChatsRecipientPicker);
  for (const [key, value] of Object.entries({
    query: '',
    term: '',
    canSearch: false,
    recent: [],
    followed: [],
    loadingSuggestions: false,
    suggestionsFailed: false,
    loading: false,
    failed: false,
    recipients: [],
    ...overrides,
  })) {
    fixture.componentRef.setInput(key, value);
  }
  return fixture;
}

describe('ChatsRecipientPicker', () => {
  it('renders and emits selection without requiring any auth or HTTP providers', () => {
    const recipient = { id: 'contact', displayName: 'Contact' };
    const fixture = mount({ recent: [recipient] });
    const selected = vi.fn();
    fixture.componentInstance.recipientSelected.subscribe(selected);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const row = host.querySelector<HTMLButtonElement>('.recipient-row')!;
    expect(row.textContent).toContain('Contact');
    host
      .querySelector('input')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(row);
    row.click();
    expect(selected).toHaveBeenCalledExactlyOnceWith(recipient);
  });

  it('shows handles for ambiguous suggestions and all search results', () => {
    const one = { id: 'one', displayName: 'Samir', username: 'samir_one' };
    const two = { id: 'two', displayName: 'SAMIR', username: 'samir_two' };
    const three = { id: 'three', displayName: 'Jilali', username: 'jilali' };
    const fixture = mount({ recent: [one], followed: [two, three] });
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain(one.username);
    expect(host.textContent).toContain(two.username);
    expect(host.textContent).not.toContain(three.username);

    fixture.componentRef.setInput('term', 'jilali');
    fixture.componentRef.setInput('canSearch', true);
    fixture.componentRef.setInput('recipients', [three]);
    fixture.detectChanges();
    expect(host.querySelector('[aria-label="People found"]')?.textContent).toContain(
      three.username,
    );
    expect(host.querySelector('[aria-label="Recent chats"]')).toBeNull();
  });

  it('keeps the mobile sheet above a keyboard that changes only the visual viewport', () => {
    const viewport = Object.assign(new EventTarget(), { height: 800, offsetTop: 0, scale: 1 });
    vi.stubGlobal('visualViewport', viewport);
    const height = vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(800);
    const pane = document.createElement('div');
    pane.className = 'sada-people-picker-sheet';
    document.body.append(pane);
    try {
      const fixture = mount();
      pane.append(fixture.nativeElement);
      fixture.detectChanges();
      TestBed.tick();
      expect(pane.style.getPropertyValue('--people-picker-keyboard-inset')).toBe('0px');

      viewport.height = 300;
      viewport.offsetTop = 40;
      viewport.dispatchEvent(new Event('resize'));
      expect(pane.style.getPropertyValue('--people-picker-visible-height')).toBe('300px');
      expect(pane.style.getPropertyValue('--people-picker-keyboard-inset')).toBe('460px');

      viewport.scale = 2;
      viewport.dispatchEvent(new Event('resize'));
      expect(pane.style.getPropertyValue('--people-picker-keyboard-inset')).toBe('');

      fixture.destroy();
      viewport.scale = 1;
      viewport.dispatchEvent(new Event('resize'));
      expect(pane.style.getPropertyValue('--people-picker-keyboard-inset')).toBe('');
    } finally {
      pane.remove();
      height.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
