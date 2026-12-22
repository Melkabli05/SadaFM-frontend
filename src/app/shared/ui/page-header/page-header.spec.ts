import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PageHeader } from './page-header';

@Component({
  imports: [PageHeader],
  template: `
    <app-page-header
      title="My notebook"
      subtitle="Keep the words you want to remember."
      titleId="notebookTitle"
      [showBack]="true"
      backAriaLabel="Back to profile"
      (back)="backCount = backCount + 1"
    >
      <span headerActions>3 saved</span>
    </app-page-header>
  `,
})
class PageHost {
  backCount = 0;
}

@Component({
  imports: [PageHeader],
  template: `
    <app-page-header
      title="Edit profile"
      [showBack]="true"
      backLabel="Profile"
      backId="profileEditorBack"
      (back)="backCount = backCount + 1"
    >
      <button type="button">Save changes</button>
    </app-page-header>
  `,
})
class TextBackHost {
  backCount = 0;
}

@Component({
  imports: [PageHeader],
  template: `
    <app-page-header title="Profile" [titleHidden]="true" [headingLevel]="2" variant="section">
      <span headerLeading>dot</span>
      <span headerTitleMeta>badge</span>
      <span headerSubtitle>rich subtitle</span>
    </app-page-header>
  `,
})
class SectionHost {}

describe('PageHeader', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PageHost, TextBackHost, SectionHost],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('renders an h1 with subtitle, icon-only back and projected actions', () => {
    const fixture = TestBed.createComponent(PageHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const heading = root.querySelector('h1');

    expect(heading?.textContent).toContain('My notebook');
    expect(heading?.id).toBe('notebookTitle');
    expect(root.querySelector('app-page-header')?.getAttribute('title')).toBeNull();
    expect(root.querySelector('.page-header-subtitle')?.textContent).toContain(
      'Keep the words you want to remember.',
    );
    expect(root.querySelector('.page-header-actions')?.textContent).toContain('3 saved');

    const back = root.querySelector<HTMLButtonElement>('.page-header-back button');
    expect(back?.getAttribute('aria-label')).toBe('Back to profile');
    expect(back?.textContent).toContain('arrow_back');
    expect(back?.textContent).not.toContain('Back to profile');
    back?.click();
    expect(fixture.componentInstance.backCount).toBe(1);
  });

  it('renders a labelled text back button and plain projected actions', () => {
    const fixture = TestBed.createComponent(TextBackHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const back = root.querySelector<HTMLButtonElement>('.page-header-back button');

    expect(back?.id).toBe('profileEditorBack');
    expect(back?.hasAttribute('aria-label')).toBe(false);
    expect(back?.textContent).toContain('Profile');
    expect(root.querySelector('.page-header-actions button')?.textContent).toContain(
      'Save changes',
    );
    back?.click();
    expect(fixture.componentInstance.backCount).toBe(1);
  });

  it('renders section scale, hidden title and leading/meta/subtitle slots', () => {
    const fixture = TestBed.createComponent(SectionHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const header = root.querySelector('app-page-header') as HTMLElement;
    const heading = root.querySelector('h2');

    expect(header.classList.contains('is-section')).toBe(true);
    expect(heading?.textContent).toContain('Profile');
    expect(heading?.classList.contains('sr-only')).toBe(true);
    expect(root.querySelector('h1')).toBeNull();
    expect(root.querySelector('.page-header-leading')?.textContent).toContain('dot');
    expect(root.querySelector('.page-header-title-meta')?.textContent).toContain('badge');
    expect(root.querySelector('.page-header-subtitle-content')?.textContent).toContain(
      'rich subtitle',
    );
    expect(root.querySelector('.page-header-back')).toBeNull();
  });
});
