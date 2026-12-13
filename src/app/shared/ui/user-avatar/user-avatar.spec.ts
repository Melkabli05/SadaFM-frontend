import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UserAvatar } from './user-avatar';

@Component({
  imports: [UserAvatar],
  template: `<app-user-avatar [avatarUrl]="url" [name]="name" [seed]="seed" />`,
})
class Host {
  url: string | null = null;
  name = 'Marisel V';
  seed = 'user-1';
}

describe('UserAvatar', () => {
  it('renders first initial from name when no photo', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent.trim()).toBe('M');
  });

  it('renders photo and falls back to initial on error', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.url = 'https://example.com/a.png';
    fixture.detectChanges();
    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(img).toBeTruthy();
    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(fixture.nativeElement.textContent.trim()).toBe('M');
  });

  it('applies a deterministic chip class from seed', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const face = fixture.nativeElement.querySelector('.user-avatar-face') as HTMLElement;
    expect(face.className).toMatch(/avatar-chip-/);
  });
});
