import { Component, signal } from '@angular/core';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { EditableSection } from './editable-section';

@Component({
  selector: 'app-editable-section-host',
  imports: [EditableSection],
  template: `
    <app-editable-section
      sectionTitle="About"
      sectionId="about-section"
      [editing]="editing()"
      [editable]="editable()"
      [dirty]="dirty()"
      [saving]="saving()"
      [canSave]="canSave()"
      [errorMessage]="errorMessage()"
      [savedMessage]="savedMessage()"
      (editingChange)="onEditingChange($event)"
      (saved)="onSaved()"
      (cancelled)="onCancelled()"
      (retried)="onRetried()"
    >
      <p sectionView id="viewValue">Current bio</p>
      <div sectionEdit>
        <input id="firstField" type="text" value="Current bio" />
      </div>
    </app-editable-section>
  `,
})
class EditableSectionHost {
  readonly editing = signal(false);
  readonly editable = signal(true);
  readonly dirty = signal(false);
  readonly saving = signal(false);
  readonly canSave = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly savedMessage = signal<string | null>(null);

  readonly onEditingChange = vi.fn((next: boolean) => this.editing.set(next));
  readonly onSaved = vi.fn();
  readonly onCancelled = vi.fn(() => {
    this.dirty.set(false);
    this.editing.set(false);
  });
  readonly onRetried = vi.fn();
}

describe('EditableSection', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EditableSectionHost],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('shows view content initially, swaps to edit on Edit click, shows Done when clean, and Save/Cancel only when dirty', async () => {
    const fixture = TestBed.createComponent(EditableSectionHost);
    fixture.detectChanges();
    const hostEl = fixture.nativeElement as HTMLElement;

    expect(hostEl.querySelector('#viewValue')).toBeTruthy();
    expect(hostEl.querySelector('#firstField')).toBeNull();
    expect(hostEl.textContent).not.toContain('Save');
    expect(hostEl.textContent).not.toContain('Cancel');

    const editBtn = hostEl.querySelector('button[aria-label="Edit About"]') as HTMLButtonElement;
    editBtn.click();
    fixture.detectChanges();
    await Promise.resolve();

    expect(hostEl.querySelector('#firstField')).toBeTruthy();
    expect(hostEl.querySelector('#viewValue')).toBeNull();
    expect(hostEl.textContent).toContain('Done');
    expect(hostEl.textContent).not.toContain('Save');
    expect(hostEl.textContent).not.toContain('Cancel');

    fixture.componentInstance.dirty.set(true);
    fixture.detectChanges();
    expect(hostEl.textContent).not.toContain('Done');
    expect(hostEl.textContent).toContain('Cancel');
    expect(hostEl.textContent).toContain('Save');

    const buttons = Array.from(hostEl.querySelectorAll('button'));
    const saveBtn = buttons.find((b) => b.textContent?.includes('Save')) as HTMLButtonElement;
    saveBtn.click();
    expect(fixture.componentInstance.onSaved).toHaveBeenCalledTimes(1);

    const cancelBtn = buttons.find((b) => b.textContent?.includes('Cancel')) as HTMLButtonElement;
    cancelBtn.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.onCancelled).toHaveBeenCalledTimes(1);
    expect(hostEl.querySelector('#viewValue')).toBeTruthy();
  });

  it('closes on Escape when unchanged, stays open when dirty, and renders error + Try again and Saved live region', () => {
    const fixture = TestBed.createComponent(EditableSectionHost);
    fixture.detectChanges();
    const hostEl = fixture.nativeElement as HTMLElement;
    const section = hostEl.querySelector('section') as HTMLElement;

    fixture.componentInstance.editing.set(true);
    fixture.detectChanges();

    section.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.editing()).toBe(false);

    fixture.componentInstance.editing.set(true);
    fixture.componentInstance.dirty.set(true);
    fixture.componentInstance.errorMessage.set('Could not save.');
    fixture.detectChanges();

    section.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.editing()).toBe(true);

    const alert = hostEl.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Could not save.');
    const retryBtn = alert?.querySelector('button') as HTMLButtonElement;
    retryBtn.click();
    expect(fixture.componentInstance.onRetried).toHaveBeenCalledTimes(1);

    fixture.componentInstance.dirty.set(false);
    fixture.componentInstance.editing.set(false);
    fixture.componentInstance.savedMessage.set('Saved');
    fixture.detectChanges();
    expect(hostEl.querySelector('[role="status"][aria-live="polite"]')?.textContent).toContain('Saved');
  });
});
