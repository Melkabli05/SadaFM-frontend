import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UserIdentity, type UserIdentityLayout } from './user-identity';
import type { UserAvatarSize } from '../user-avatar/user-avatar';

@Component({
  imports: [UserIdentity],
  template: `<app-user-identity
    [name]="name"
    [handle]="handle"
    [avatarSrc]="avatarSrc"
    [avatarSize]="avatarSize"
    [layout]="layout"
    [avatarFallbackText]="fallbackText"
    [avatarChipClass]="chipClass"
  >
    @if (showMeta) {
      <span identityMeta>Profile</span>
    }
    @if (showBadge) {
      <span identityAvatarBadge class="test-badge"></span>
    }
  </app-user-identity>`,
})
class Host {
  name = 'Amina El Fassi';
  handle: string | null = 'amina';
  avatarSrc: string | null = null;
  avatarSize: UserAvatarSize | null = null;
  layout: UserIdentityLayout = 'row';
  fallbackText = '';
  chipClass = '';
  showMeta = false;
  showBadge = false;
}

describe('UserIdentity', () => {
  it('renders avatar initial, name and @handle with titles and direction', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();

    const host = fixture.nativeElement.querySelector('app-user-identity') as HTMLElement;
    expect(host.classList.contains('layout-row')).toBe(true);
    expect(host.querySelector('app-user-avatar')?.textContent?.trim()).toBe('A');
    expect(host.querySelector('app-user-avatar')?.getAttribute('aria-hidden')).toBe('true');

    const name = host.querySelector('.user-identity-name') as HTMLElement;
    expect(name.tagName).toBe('BDI');
    expect(name.getAttribute('dir')).toBe('auto');
    expect(name.getAttribute('title')).toBe('Amina El Fassi');
    expect(name.textContent).toBe('Amina El Fassi');

    const handle = host.querySelector('.user-identity-handle') as HTMLElement;
    expect(handle.tagName).toBe('BDI');
    expect(handle.getAttribute('dir')).toBe('ltr');
    expect(handle.getAttribute('title')).toBe('@amina');
    expect(handle.textContent).toBe('@amina');
  });

  it('strips a leading @ from the handle and omits an empty handle', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.handle = '@amina';
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.user-identity-handle')?.textContent).toBe(
      '@amina',
    );

    fixture.componentInstance.handle = '  ';
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.user-identity-handle')).toBeNull();
  });

  it('renders projected meta and avatar badge content', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.showMeta = true;
    fixture.componentInstance.showBadge = true;
    fixture.detectChanges();

    const meta = fixture.nativeElement.querySelector('.user-identity-meta') as HTMLElement;
    expect(meta.textContent).toContain('@amina');
    expect(meta.textContent).toContain('Profile');
    expect(
      fixture.nativeElement.querySelector('.user-identity-avatar-shell .test-badge'),
    ).toBeTruthy();
  });

  it('keeps an Arabic name intact in the bdi and derives its initial', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.name = 'محمد الكبلي';
    fixture.componentInstance.handle = null;
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.user-identity-name')?.textContent).toBe(
      'محمد الكبلي',
    );
    expect(fixture.nativeElement.querySelector('app-user-avatar')?.textContent?.trim()).toBe('م');
  });

  it('passes avatar src, size, fallback text and chip class through', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.avatarSrc = 'https://example.com/a.png';
    fixture.componentInstance.avatarSize = 'sm';
    fixture.detectChanges();

    const host = fixture.nativeElement.querySelector('app-user-identity') as HTMLElement;
    expect(host.classList.contains('has-avatar-size')).toBe(true);
    const avatar = host.querySelector('app-user-avatar') as HTMLElement;
    expect(avatar.classList.contains('avatar-size-sm')).toBe(true);
    expect(avatar.querySelector('img')?.getAttribute('src')).toBe('https://example.com/a.png');

    fixture.componentInstance.avatarSrc = null;
    fixture.componentInstance.fallbackText = 'AE';
    fixture.componentInstance.chipClass = 'avatar-chip-warm';
    fixture.detectChanges();
    expect(avatar.textContent?.trim()).toBe('AE');
    expect(avatar.querySelector('.user-avatar-face')?.classList.contains('avatar-chip-warm')).toBe(
      true,
    );
  });

  it('applies compact and stacked layout classes and stays noninteractive', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.layout = 'compact';
    fixture.detectChanges();
    const host = fixture.nativeElement.querySelector('app-user-identity') as HTMLElement;
    expect(host.classList.contains('layout-compact')).toBe(true);
    expect(host.querySelector('button, a')).toBeNull();

    fixture.componentInstance.layout = 'stacked';
    fixture.detectChanges();
    expect(host.classList.contains('layout-stacked')).toBe(true);
    expect(host.classList.contains('layout-compact')).toBe(false);
  });
});
