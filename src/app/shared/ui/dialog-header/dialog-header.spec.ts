import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialogRef, MatDialogState } from '@angular/material/dialog';
import { vi } from 'vitest';
import { DialogHeader } from './dialog-header';

@Component({
  imports: [DialogHeader],
  template: `<app-dialog-header title="Edit room" titleId="editModalTitle" />`,
})
class PlainHost {}

@Component({
  imports: [DialogHeader],
  template: `
    <app-dialog-header
      title="Invite people"
      subtitle="Bring someone into Morning French."
      closeLabel="Close invite dialog"
      [showClose]="true"
      [padded]="false"
      (closed)="onClosed()"
    >
      <button dialogHeaderActions type="button">Copy link</button>
    </app-dialog-header>
  `,
})
class FullHost {
  closedCount = 0;
  onClosed(): void {
    this.closedCount++;
  }
}

@Component({
  imports: [DialogHeader],
  template: `
    <app-dialog-header
      title="Choose a language"
      titleId="pickerDialogTitle"
      [focusInitial]="true"
    />
  `,
})
class FocusHost {}

describe('DialogHeader', () => {
  const dialogRef = {
    close: vi.fn(),
    getState: vi.fn(() => MatDialogState.OPEN),
  };

  beforeEach(async () => {
    dialogRef.close.mockClear();
    dialogRef.getState.mockReturnValue(MatDialogState.OPEN);
    await TestBed.configureTestingModule({
      imports: [PlainHost, FullHost, FocusHost],
      providers: [provideZonelessChangeDetection(), { provide: MatDialogRef, useValue: dialogRef }],
    }).compileComponents();
  });

  it('renders the title as mat-dialog-title with the given id and no close button', () => {
    const fixture = TestBed.createComponent(PlainHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const title = root.querySelector('h2#editModalTitle') as HTMLElement;

    expect(title.textContent).toContain('Edit room');
    expect(title.hasAttribute('mat-dialog-title')).toBe(true);
    expect(root.querySelector('.dialog-header-subtitle')).toBeNull();
    expect(root.querySelector('.dialog-header-close')).toBeNull();
    expect(root.querySelector('.dialog-header')?.classList.contains('is-unpadded')).toBe(false);
  });

  it('generates a title id when none is given', () => {
    const fixture = TestBed.createComponent(FullHost);
    fixture.detectChanges();
    const title = (fixture.nativeElement as HTMLElement).querySelector('h2') as HTMLElement;

    expect(title.id).toMatch(/^dialog-header-title-\d+$/);
  });

  it('renders subtitle, projected actions and a labelled close button', () => {
    const fixture = TestBed.createComponent(FullHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('.dialog-header-subtitle')?.textContent).toContain(
      'Bring someone into Morning French.',
    );
    expect(root.querySelector('.dialog-header-actions button')?.textContent).toContain('Copy link');
    expect(root.querySelector('.dialog-header')?.classList.contains('is-unpadded')).toBe(true);

    const close = root.querySelector('.dialog-header-close') as HTMLButtonElement;
    expect(close.getAttribute('aria-label')).toBe('Close invite dialog');
    close.click();

    expect(fixture.componentInstance.closedCount).toBe(1);
    expect(dialogRef.close).toHaveBeenCalledTimes(1);
  });

  it('does not close again when the consumer handler already closed the dialog', () => {
    dialogRef.getState.mockReturnValue(MatDialogState.CLOSING);
    const fixture = TestBed.createComponent(FullHost);
    fixture.detectChanges();
    const close = (fixture.nativeElement as HTMLElement).querySelector(
      '.dialog-header-close',
    ) as HTMLButtonElement;

    close.click();

    expect(fixture.componentInstance.closedCount).toBe(1);
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('marks the title as the initial focus target when asked', () => {
    const fixture = TestBed.createComponent(FocusHost);
    fixture.detectChanges();
    const title = (fixture.nativeElement as HTMLElement).querySelector(
      'h2#pickerDialogTitle',
    ) as HTMLElement;

    expect(title.getAttribute('tabindex')).toBe('-1');
    expect(title.hasAttribute('cdkFocusInitial')).toBe(true);
  });
});
