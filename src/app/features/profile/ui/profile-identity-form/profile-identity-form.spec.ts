import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ProfileIdentityForm } from './profile-identity-form';

describe('ProfileIdentityForm', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProfileIdentityForm],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
  });

  it('validates display name and username, builds minimal patches, and resets cleanly', () => {
    const fixture = TestBed.createComponent(ProfileIdentityForm);
    fixture.componentRef.setInput('savedDisplayName', 'Yuki');
    fixture.componentRef.setInput('savedUsername', 'yuki');
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    expect(comp.dirty()).toBe(false);
    expect(comp.canSave()).toBe(false);

    // Change only display name -> patch contains only displayName
    comp.model.update((m) => ({ ...m, displayName: 'Yuki Sato' }));
    fixture.detectChanges();
    expect(comp.dirty()).toBe(true);
    expect(comp.canSave()).toBe(true);
    expect(comp.buildPatch()).toEqual({ displayName: 'Yuki Sato' });

    // Invalid username pattern disables save
    comp.model.update((m) => ({ ...m, username: 'Bad Name!' }));
    fixture.detectChanges();
    expect(comp.identityForm.username().invalid()).toBe(true);
    expect(comp.canSave()).toBe(false);

    // Taken username disables save
    comp.model.update((m) => ({ ...m, username: 'taken_user' }));
    fixture.componentRef.setInput('usernameAvailability', 'taken');
    fixture.detectChanges();
    expect(comp.identityForm.username().invalid()).toBe(true);
    expect(comp.canSave()).toBe(false);

    // Server error shows error and blocks save
    fixture.componentRef.setInput('usernameAvailability', null);
    fixture.componentRef.setInput('serverUsernameError', 'Username is taken');
    fixture.detectChanges();
    expect(comp.identityForm.username().errors()[0]?.message).toBe('Username is taken');

    // Reset restores saved values
    comp.reset();
    fixture.detectChanges();
    expect(comp.model()).toEqual({ displayName: 'Yuki', username: 'yuki' });
    expect(comp.dirty()).toBe(false);
  });
});
