import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ProfileAboutForm } from './profile-about-form';

describe('ProfileAboutForm', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProfileAboutForm],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('shows the optional onboarding counter only near the limit', () => {
    const fixture = TestBed.createComponent(ProfileAboutForm);
    fixture.componentRef.setInput('savedBio', '');
    fixture.componentRef.setInput('optional', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#aboutCounter')).toBeNull();

    fixture.componentInstance.model.set({ bio: 'a'.repeat(275) });
    fixture.detectChanges();
    expect(host.querySelector('#aboutCounter')?.textContent).toContain('275 / 300');
  });

  it('validates max 300 chars and blank-only text, renders counter without clear icon, and resets cleanly', () => {
    const fixture = TestBed.createComponent(ProfileAboutForm);
    fixture.componentRef.setInput('savedBio', 'Hi');
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#aboutClear')).toBeNull();
    expect(host.querySelector('#aboutCounter')?.textContent).toContain('2 / 300');
    expect(comp.dirty()).toBe(false);

    comp.model.set({ bio: '   ' });
    fixture.detectChanges();
    expect(comp.aboutForm.bio().invalid()).toBe(true);
    expect(comp.canSave()).toBe(false);

    comp.model.set({ bio: 'a'.repeat(301) });
    fixture.detectChanges();
    expect(comp.aboutForm.bio().invalid()).toBe(true);

    comp.model.set({ bio: '  Practice daily\nSpanish  ' });
    fixture.detectChanges();
    expect(comp.canSave()).toBe(true);
    expect(comp.sanitizedBio()).toBe('Practice daily\nSpanish');

    comp.reset();
    fixture.detectChanges();
    expect(comp.dirty()).toBe(false);
    expect(comp.model().bio).toBe('Hi');
  });
});
