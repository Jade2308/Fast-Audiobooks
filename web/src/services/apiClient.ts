import type {
  AudioBook,
  AuthMeResponse,
  Chapter,
  PlaybackStateEntity,
  SyncApiResponse,
} from '../../shared/types.js';

export class UnauthorizedError extends Error {
  constructor(message = 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    ...init,
  });

  if (res.status === 401) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new UnauthorizedError(errBody.error || undefined);
  }

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
    throw new Error(errBody.error || errBody.message || `HTTP ${res.status}`);
  }

  return (await res.json()) as T;
}

export const apiClient = {
  getAuthMe(): Promise<AuthMeResponse> {
    return fetchJson<AuthMeResponse>('/auth/me');
  },

  async logout(): Promise<void> {
    await fetch('/auth/logout', { method: 'POST', credentials: 'same-origin' });
  },

  async listBooks(): Promise<AudioBook[]> {
    const data = await fetchJson<{ books: AudioBook[] }>('/api/books');
    return data.books;
  },

  async listChapters(bookId: string): Promise<Chapter[]> {
    const data = await fetchJson<{ chapters: Chapter[] }>(
      `/api/books/${encodeURIComponent(bookId)}/chapters`
    );
    return data.chapters;
  },

  performSync(localStates: PlaybackStateEntity[], deviceModel: string): Promise<SyncApiResponse> {
    return fetchJson<SyncApiResponse>('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ localStates, deviceModel }),
    });
  },

  getStreamUrl(fileId: string): string {
    return `/api/stream/${encodeURIComponent(fileId)}`;
  },

  getDownloadUrl(fileId: string): string {
    return `/api/download/${encodeURIComponent(fileId)}`;
  },
};
