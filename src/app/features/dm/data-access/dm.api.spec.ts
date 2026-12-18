import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';
import { DmApi } from './dm.api';
import type { DmMessage, DmSend } from '../models/dm.models';

describe('F-09 DM API', () => {
  let http: HttpTestingController;
  let api: DmApi;
  const root = '/api/v1/dm';
  const thread = `${root}/conversations/thread`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(
          withInterceptors([
            (req, next) =>
              next(
                req.clone({
                  setHeaders: { Authorization: 'DPoP test-token', DPoP: 'test-proof' },
                }),
              ),
          ]),
        ),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
      ],
    });
    api = TestBed.inject(DmApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists folders and preserves the opaque inbox cursor', () => {
    api.inboxPage('ARCHIVED', 'opaque+cursor/==').subscribe();
    const request = http.expectOne((req) => req.url === `${root}/conversations`);
    expect(request.request.params.get('tab')).toBe('ARCHIVED');
    expect(request.request.params.get('cursor')).toBe('opaque+cursor/==');
    expect(request.request.transferCache).toBe(false);
    request.flush({ items: [], hasMore: false });
  });

  it('leaves history and thread change cursors independent', () => {
    api.historyPage('thread', 'message-cursor').subscribe();
    const history = http.expectOne((req) => req.url === `${thread}/messages`);
    expect(history.request.params.keys()).toEqual(['cursor']);
    history.flush({ items: [], hasMore: false });

    const result = vi.fn();
    api.changes('thread', 42).subscribe(result);
    const changes = http.expectOne(`${thread}/changes?afterSequence=42&size=50`);
    expect(changes.request.transferCache).toBe(false);
    const reset = {
      items: [],
      updates: [],
      nextSequence: 104,
      hasMore: false,
      resetRequired: true,
    };
    changes.flush(reset);
    expect(result).toHaveBeenCalledWith(reset);
  });

  it('uses the original send ID and includes the quoted message on retry', () => {
    const payload = {
      clientMsgId: 'client-id',
      kind: 'CORRECTION',
      body: 'I go yesterday',
      correctedBody: 'I went yesterday',
      replyToMessageId: 'original',
    } satisfies DmSend;
    for (const status of [503, 201]) {
      api.send('thread', payload).subscribe({ error: () => undefined });
      const request = http.expectOne({ url: `${thread}/messages`, method: 'POST' });
      expect(request.request.body).toEqual(payload);
      expect(request.request.headers.get('DPoP')).toBe('test-proof');
      request.flush({}, { status, statusText: status === 503 ? 'Unavailable' : 'Created' });
    }
  });

  it('loads quoted context and preserves structured room invitations', () => {
    const got = vi.fn();
    api.context('thread', 'invite').subscribe(got);
    const invitation = {
      kind: 'ROOM_INVITE',
      id: 'invite',
      invitation: { roomId: 'room', title: 'French practice', targetLanguage: 'fr' },
    } satisfies Pick<DmMessage, 'kind' | 'id' | 'invitation'>;
    http.expectOne(`${thread}/messages/invite/context`).flush({
      anchorMessageId: 'invite',
      items: [invitation],
    });
    expect(got).toHaveBeenCalledWith({ anchorMessageId: 'invite', items: [invitation] });
  });

  it('sets and removes reactions and declines a message request', () => {
    api.react('thread', 'message', '❤️').subscribe();
    const reaction = `${thread}/messages/message/reaction`;
    const add = http.expectOne({ url: reaction, method: 'PUT' });
    expect(add.request.body).toEqual({ emoji: '❤️' });
    add.flush([{ emoji: '❤️', userId: 'current-user' }]);
    api.react('thread', 'message', null).subscribe();
    http.expectOne({ url: reaction, method: 'DELETE' }).flush([]);
    api.decide('thread', 'decline').subscribe();
    http.expectOne({ url: `${thread}/decline`, method: 'POST' }).flush(null);
  });

  it('uses F-09 archive, mute and unread endpoints without changing the chat socket', () => {
    api.archive('thread', true).subscribe();
    http.expectOne({ url: `${thread}/archive`, method: 'POST' }).flush(null);
    api.archive('thread', false).subscribe();
    http.expectOne({ url: `${thread}/archive`, method: 'DELETE' }).flush(null);
    api.mute('thread', null).subscribe();
    const mute = http.expectOne({ url: `${thread}/mute`, method: 'PATCH' });
    expect(mute.request.body).toEqual({ mutedUntil: null });
    mute.flush(null);
    const count = vi.fn();
    api.unreadCount().subscribe(count);
    http.expectOne(`${root}/unread-count`).flush({ unreadConversations: 3 });
    expect(count).toHaveBeenCalledWith({ unreadConversations: 3 });
  });

  it('rejects an insecure storage grant without fetching it', () => {
    const onError = vi.fn();
    api.loadVoice('voice').subscribe({ error: onError });
    http
      .expectOne(`${root}/messages/voice/media-url`)
      .flush({ playbackUrl: 'http://storage.example/private' });
    expect(onError).toHaveBeenCalled();
    http.expectNone('http://storage.example/private');
  });

  it('pages newer history with its opaque cursor and toggles reactions by message ID', () => {
    api.historyPage('thread', 'newer-cursor', 'NEWER').subscribe();
    const newer = http.expectOne(`${thread}/messages?cursor=newer-cursor&direction=NEWER`);
    expect(newer.request.transferCache).toBe(false);
    newer.flush({ items: [], hasMore: false });

    const result = vi.fn();
    api.toggleReaction('message', '😮').subscribe(result);
    const toggle = http.expectOne({ url: `${root}/messages/message/reaction`, method: 'PUT' });
    expect(toggle.request.body).toEqual({ emoji: '😮' });
    toggle.flush([{ emoji: '😮', userId: 'viewer' }]);
    expect(result).toHaveBeenCalledWith([{ emoji: '😮', userId: 'viewer' }]);
  });

  it('sends neither auth credentials nor DPoP proof to the signed storage URL', () => {
    const recording = new Blob(['audio'], { type: 'audio/ogg' });
    const uploadUrl = 'https://storage.example/voice?signature=a%2Fb';
    api
      .uploadVoice(
        {
          conversationId: 'thread',
          mediaObjectKey: 'voice',
          uploadUrl,
          expiresAt: '2026-12-19T00:00:00Z',
        },
        recording,
        'audio/ogg',
      )
      .subscribe();
    const put = http.expectOne({ url: uploadUrl, method: 'PUT' });
    expect(put.request.headers.get('Content-Type')).toBe('audio/ogg');
    expect(put.request.headers.has('Authorization')).toBe(false);
    expect(put.request.headers.has('DPoP')).toBe(false);
    expect(put.request.credentials).toBe('omit');
    expect(put.request.redirect).toBe('error');
    put.flush('');

    api.loadVoice('voice').subscribe();
    const grant = http.expectOne(`${root}/messages/voice/media-url`);
    expect(grant.request.headers.has('DPoP')).toBe(true);
    grant.flush({ playbackUrl: 'https://storage.example/voice?read=abc' });
    const get = http.expectOne('https://storage.example/voice?read=abc');
    expect(get.request.headers.has('Authorization')).toBe(false);
    expect(get.request.credentials).toBe('omit');
    get.flush(recording);
  });
});
