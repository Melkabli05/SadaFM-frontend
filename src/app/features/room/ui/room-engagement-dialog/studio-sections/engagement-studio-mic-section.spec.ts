import { TestBed } from '@angular/core/testing';
import { EngagementStudioMicSection } from './engagement-studio-mic-section';

describe('EngagementStudioMicSection', () => {
  it('keeps voluntary invitations available when the stage is full without offering promotion', () => {
    const fixture = TestBed.createComponent(EngagementStudioMicSection);
    fixture.componentRef.setInput('participantCount', 2);
    fixture.componentRef.setInput('isStageFull', true);
    fixture.componentRef.setInput('listeners', [
      { id: 'a', name: 'Amine', initial: 'A', chipClass: '' },
      { id: 'b', name: 'Lina', initial: 'L', chipClass: '', invited: true },
    ]);
    const invites: string[] = [];
    fixture.componentInstance.invite.subscribe((id) => invites.push(id));
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[aria-label^="More actions"]')).toBeNull();
    expect(host.querySelector('details')?.open).toBe(false);
    expect(
      host.querySelector<HTMLButtonElement>('[aria-label="Already invited Lina"]')?.disabled,
    ).toBe(true);
    host.querySelector<HTMLButtonElement>('[aria-label="Invite Amine"]')?.click();
    expect(invites).toEqual(['a']);
  });
});
