import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../server/app.js';
import type { AppConfig } from '../server/config.js';
import { encryptCookiePayload, SESSION_COOKIE_NAME } from '../server/session.js';

const testConfig: AppConfig = {
  port: 3001,
  nodeEnv: 'test',
  isProd: false,
  googleClientId: 'test-client-id.apps.googleusercontent.com',
  googleClientSecret: 'test-client-secret',
  sessionSecret: 'test-secret-32-chars-minimum-value!!',
  publicBaseUrl: 'https://fast-audiobooks.onrender.com',
  isOAuthConfigured: true,
};

function makeCookieHeader(overrides: Partial<{ accessToken: string; refreshToken: string; expiryMs: number }> = {}) {
  const token = encryptCookiePayload(
    {
      accessToken: overrides.accessToken ?? 'valid-access-token',
      refreshToken: overrides.refreshToken ?? 'valid-refresh-token',
      expiryMs: overrides.expiryMs ?? Date.now() + 3_600_000,
      user: { name: 'Reader', email: 'reader@example.com' },
      issuedAt: Date.now(),
    },
    testConfig.sessionSecret
  );
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`;
}

describe('Backend BFF API routes', () => {
  it('returns /healthz ok and 401 for unauthenticated /api/books', async () => {
    const app = createApp({ config: testConfig });

    const health = await request(app).get('/healthz');
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ ok: true });

    const books = await request(app).get('/api/books');
    expect(books.status).toBe(401);
  });

  it('lists audiobooks inside Audiobooks folder and sorts chapters naturally', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("name+%3D+%27Audiobooks%27")) {
        return new Response(
          JSON.stringify({
            files: [{ id: 'root-ab', name: 'Audiobooks', mimeType: 'application/vnd.google-apps.folder' }],
          }),
          { status: 200 }
        );
      }
      if (url.includes('%27root-ab%27+in+parents')) {
        return new Response(
          JSON.stringify({
            files: [
              { id: 'book-2', name: 'Truyện B', mimeType: 'application/vnd.google-apps.folder' },
              { id: 'book-1', name: 'Truyện A', mimeType: 'application/vnd.google-apps.folder' },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('%27book-1%27+in+parents')) {
        return new Response(
          JSON.stringify({
            files: [
              { id: 'c10', name: 'Tập 10.m4a', size: '1048576', mimeType: 'audio/mp4' },
              { id: 'c2', name: 'Tập 2.m4a', size: '2097152', mimeType: 'audio/mp4' },
              { id: 'c1', name: 'Tập 1.m4a', size: '512000', mimeType: 'audio/mp4' },
              { id: 'txt', name: 'readme.txt', size: '100', mimeType: 'text/plain' },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    };

    const app = createApp({ config: testConfig, fetchImpl: mockFetch });
    const cookie = makeCookieHeader();

    const booksRes = await request(app).get('/api/books').set('Cookie', cookie);
    expect(booksRes.status).toBe(200);
    expect(booksRes.body.books).toEqual([
      { id: 'book-1', name: 'Truyện A' },
      { id: 'book-2', name: 'Truyện B' },
    ]);

    const chapRes = await request(app).get('/api/books/book-1/chapters').set('Cookie', cookie);
    expect(chapRes.status).toBe(200);
    expect(chapRes.body.chapters.map((c: { id: string; index: number }) => `${c.id}:${c.index}`)).toEqual([
      'c1:0',
      'c2:1',
      'c10:2',
    ]);
  });

  it('forwards Range requests and auto-refreshes token on 401 during /api/stream/:fileId', async () => {
    let streamCalls = 0;
    let refreshCalls = 0;
    const seenRanges: Array<string | null> = [];

    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url === 'https://oauth2.googleapis.com/token') {
        refreshCalls += 1;
        return new Response(
          JSON.stringify({ access_token: 'refreshed-access-token', expires_in: 3600 }),
          { status: 200 }
        );
      }
      if (url.includes('/files/chap-1?alt=media')) {
        streamCalls += 1;
        const headers = new Headers(init?.headers);
        seenRanges.push(headers.get('Range'));
        const auth = headers.get('Authorization');
        if (auth === 'Bearer stale-token') {
          return new Response('Unauthorized', { status: 401 });
        }
        return new Response('AUDIOBYTES', {
          status: 206,
          headers: {
            'Content-Type': 'audio/mp4',
            'Content-Range': 'bytes 0-9/100',
            'Accept-Ranges': 'bytes',
          },
        });
      }
      return new Response('Not found', { status: 404 });
    };

    const app = createApp({ config: testConfig, fetchImpl: mockFetch });
    const cookie = makeCookieHeader({ accessToken: 'stale-token' });

    const res = await request(app)
      .get('/api/stream/chap-1')
      .set('Cookie', cookie)
      .set('Range', 'bytes=0-9');

    expect(res.status).toBe(206);
    expect(res.headers['content-range']).toBe('bytes 0-9/100');
    const bodyText = Buffer.isBuffer(res.body) ? res.body.toString('utf8') : res.text;
    expect(bodyText).toBe('AUDIOBYTES');
    expect(refreshCalls).toBe(1);
    expect(streamCalls).toBe(2);
    expect(seenRanges).toEqual(['bytes=0-9', 'bytes=0-9']);
    const setCookieHeader = res.headers['set-cookie'];
    const setCookieText = Array.isArray(setCookieHeader)
      ? setCookieHeader.join(';')
      : String(setCookieHeader || '');
    expect(setCookieText).toContain(`${SESSION_COOKIE_NAME}=`);
  });

  it('merges duplicate sync files and cleans duplicates in /api/sync', async () => {
    const deletedIds: string[] = [];
    let uploadedBody = '';

    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method || 'GET';

      if (url.includes('spaces=appDataFolder')) {
        return new Response(
          JSON.stringify({
            files: [
              { id: 'sync-primary', name: 'playback_sync.json' },
              { id: 'sync-dup', name: 'playback_sync.json' },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('/files/sync-primary?alt=media')) {
        return new Response(
          JSON.stringify({
            lastUpdated: 2000,
            states: [
              {
                bookId: 'b1',
                bookName: 'Book 1',
                chapterId: 'ch1',
                chapterName: 'Tap 1',
                positionMs: 50000,
                durationMs: 100000,
                chapterIndex: 0,
                playbackSpeed: 1.5,
                lastPlayedAt: 2000,
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('/files/sync-dup?alt=media')) {
        return new Response(
          JSON.stringify({
            lastUpdated: 2500,
            states: [
              {
                bookId: 'b2',
                bookName: 'Book 2',
                chapterId: 'ch2',
                chapterName: 'Tap 2',
                positionMs: 15000,
                durationMs: 90000,
                chapterIndex: 1,
                playbackSpeed: 1.0,
                lastPlayedAt: 2500,
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('/upload/drive/v3/files/sync-primary') && method === 'PATCH') {
        uploadedBody = String(init?.body || '');
        return new Response(JSON.stringify({ id: 'sync-primary' }), { status: 200 });
      }
      if (url.endsWith('/files/sync-dup') && method === 'DELETE') {
        deletedIds.push('sync-dup');
        return new Response(null, { status: 204 });
      }
      return new Response('{}', { status: 404 });
    };

    const app = createApp({ config: testConfig, fetchImpl: mockFetch });
    const cookie = makeCookieHeader();

    const res = await request(app)
      .post('/api/sync')
      .set('Cookie', cookie)
      .send({
        localStates: [
          {
            bookId: 'b1',
            bookName: 'Book 1',
            chapterId: 'ch1',
            chapterName: 'Tap 1',
            positionMs: 80000,
            durationMs: 100000,
            chapterIndex: 0,
            playbackSpeed: 1.5,
            lastPlayedAt: 3000,
          },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.syncedCount).toBe(2);
    expect(res.body.updatedBookIds).toEqual(['b2']);
    expect(deletedIds).toEqual(['sync-dup']);
    const parsedUpload = JSON.parse(uploadedBody);
    expect(parsedUpload.states.find((s: { bookId: string }) => s.bookId === 'b1').positionMs).toBe(
      80000
    );
  });
});
