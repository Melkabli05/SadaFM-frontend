import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { EngagementStudioGamePicker } from './engagement-studio-game-picker';

describe('EngagementStudioGamePicker', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EngagementStudioGamePicker],
      providers: [provideZonelessChangeDetection()],
    });
  });

  it('shows the recommended game once and keeps configuration and quick start separate', () => {
    const fixture = TestBed.createComponent(EngagementStudioGamePicker);
    fixture.componentRef.setInput('recommendedMode', 'TWO_TRUTHS');
    fixture.componentRef.setInput('canQuickStart', true);
    const configure = vi.fn();
    const quickStart = vi.fn();
    fixture.componentInstance.modeSelect.subscribe(configure);
    fixture.componentInstance.quickStart.subscribe(quickStart);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const rows = root.querySelectorAll<HTMLButtonElement>('.studio-game-catalog-row');
    expect(rows).toHaveLength(6);
    expect(rows[0]?.dataset['mode']).toBe('TWO_TRUTHS');
    expect(root.querySelectorAll('[data-mode="TWO_TRUTHS"]')).toHaveLength(1);

    const start = root.querySelector<HTMLButtonElement>('#quickStartSuggestedActivityBtn');
    expect(start?.getAttribute('aria-label')).toBe('Quick start: Two truths & a lie');
    start?.click();
    expect(quickStart).toHaveBeenCalledOnce();
    expect(configure).not.toHaveBeenCalled();
    rows[0]?.click();
    expect(configure).toHaveBeenCalledWith('TWO_TRUTHS');

    fixture.componentRef.setInput('canQuickStart', false);
    fixture.detectChanges();
    expect(root.querySelector('#quickStartSuggestedActivityBtn')).toBeNull();
    expect(root.querySelector('[data-mode="TWO_TRUTHS"]')).not.toBeNull();
  });
});
