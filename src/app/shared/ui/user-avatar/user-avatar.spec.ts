import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UserAvatar, type UserAvatarSize } from './user-avatar';

@Component({
  imports: [UserAvatar],
  template: `<app-user-avatar
    [src]="url"
    [name]="name"
    [seed]="seed"
    [size]="size"
    [alt]="alt"
    [initialCount]="initialCount"
  />`,
})
class Host {
  url: string | null = null;
  name = 'Marisel V';
  seed = 'user-1';
  size: UserAvatarSize | null = null;
  alt = '';
  initialCount: 1 | 2 = 1;
}

describe('UserAvatar', () => {
  it('renders first initial from name when no photo', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent.trim()).toBe('M');
  });

  it('renders two initials when initialCount is 2', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.initialCount = 2;
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent.trim()).toBe('MV');
  });

  it('derives Arabic initials without uppercasing damage', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.name = 'محمد الكبلي';
    fixture.componentInstance.initialCount = 2;
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent.trim()).toBe('ما');
  });

  it('skips leading emoji and punctuation for the initial', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.name = '🇲🇦 Mohamed';
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent.trim()).toBe('M');
  });

  it('renders photo and falls back to initial on error', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.url = 'https://example.com/a.png';
    fixture.detectChanges();
    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(img).toBeTruthy();
    expect(img.alt).toBe('');
    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(fixture.nativeElement.textContent.trim()).toBe('M');
  });

  it('retries when src changes after an error', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.url = 'https://example.com/a.png';
    fixture.detectChanges();
    fixture.nativeElement.querySelector('img').dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    fixture.componentInstance.url = 'https://example.com/b.png';
    fixture.detectChanges();
    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(img?.src).toContain('b.png');
  });

  it('applies a deterministic chip class from seed', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const face = fixture.nativeElement.querySelector('.user-avatar-face') as HTMLElement;
    expect(face.className).toMatch(/avatar-chip-/);
  });

  it('applies size class and intrinsic dimensions', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.size = 'lg';
    fixture.componentInstance.url = 'https://example.com/a.png';
    fixture.detectChanges();
    const host = fixture.nativeElement.querySelector('app-user-avatar') as HTMLElement;
    expect(host.classList.contains('avatar-size-lg')).toBe(true);
    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('width')).toBe('48');
    expect(img.getAttribute('height')).toBe('48');
  });

  it('exposes alt text only when provided', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.url = 'https://example.com/a.png';
    fixture.componentInstance.alt = 'Marisel profile photo';
    fixture.detectChanges();
    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(img.alt).toBe('Marisel profile photo');
    const face = fixture.nativeElement.querySelector('.user-avatar-face') as HTMLElement;
    expect(face.getAttribute('aria-hidden')).toBeNull();
  });
});
