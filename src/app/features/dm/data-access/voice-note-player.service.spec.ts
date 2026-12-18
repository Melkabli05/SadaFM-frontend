import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import { VoiceNotePlayerService } from './voice-note-player.service';

describe('DM voice playback identity isolation', () => {
  afterEach(() => vi.restoreAllMocks());

  it('cancels the old grant and never resumes playback after reset', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
      ],
    });
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    const player = TestBed.inject(VoiceNotePlayerService);
    const http = TestBed.inject(HttpTestingController);
    const pending = player.toggle('old-account');
    const grant = http.expectOne('/api/v1/dm/messages/old-account/media-url');
    player.reset();
    await pending;
    expect(grant.cancelled).toBe(true);
    expect(play).not.toHaveBeenCalled();
    expect(player.activeMessageId()).toBeNull();
    expect(player.loadingId()).toBeNull();
    http.verify({ ignoreCancelled: true });
  });
});
