import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SectionHeader } from './section-header';

@Component({
  imports: [SectionHeader],
  template: `
    <app-section-header
      title="Activities"
      subtitle="Pick a game for this room."
      titleId="activitiesTitle"
      [showBack]="true"
      backLabel="Back to setup"
      (back)="backCount = backCount + 1"
    >
      <span headerLeading>icon</span>
      <span headerTitleMeta>badge</span>
      <button headerActions type="button">Manage</button>
    </app-section-header>
  `,
})
class SectionHost {
  backCount = 0;
}

@Component({
  imports: [SectionHeader],
  template: `<app-section-header title="Explore people" [headingLevel]="3" />`,
})
class LevelHost {}

describe('SectionHeader', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SectionHost, LevelHost],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('defaults to an h2 at section scale and forwards slots and back', () => {
    const fixture = TestBed.createComponent(SectionHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('app-page-header')?.classList.contains('is-section')).toBe(true);
    expect(root.querySelector('h2')?.textContent).toContain('Activities');
    expect(root.querySelector('h2')?.id).toBe('activitiesTitle');
    expect(root.querySelector('.page-header-subtitle')?.textContent).toContain(
      'Pick a game for this room.',
    );
    expect(root.querySelector('.page-header-leading')?.textContent).toContain('icon');
    expect(root.querySelector('.page-header-title-meta')?.textContent).toContain('badge');
    expect(root.querySelector('.page-header-actions button')?.textContent).toContain('Manage');

    root.querySelector<HTMLButtonElement>('.page-header-back button')?.click();
    expect(fixture.componentInstance.backCount).toBe(1);
  });

  it('honours an explicit heading level', () => {
    const fixture = TestBed.createComponent(LevelHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('h3')?.textContent).toContain('Explore people');
    expect(root.querySelector('h2')).toBeNull();
  });
});
