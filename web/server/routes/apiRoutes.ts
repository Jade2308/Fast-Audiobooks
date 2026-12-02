import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { Request, Response, Router } from 'express';
import type { PlaybackStateEntity } from '../../shared/types.js';
import type { AppConfig } from '../config.js';
import {
  DriveHttpError,
  fetchDriveMedia,
  listAudioBooks,
  listChapters,
  performTwoWaySync,
} from '../driveClient.js';
import { ensureFreshSession, FetchLike } from '../googleAuth.js';
import { clearSessionCookie, readSession, SessionData } from '../session.js';

export interface ApiRouterDeps {
  config: AppConfig;
  fetchImpl?: FetchLike;
}

const STREAM_FORWARD_HEADERS = [
  'content-type',
  'content-length',
  'content-range',
  'accept-ranges',
  'etag',
];

async function resolveSession(
  req: Request,
  res: Response,
  config: AppConfig,
  fetchImpl: FetchLike
): Promise<SessionData | null> {
  const existing = readSession(req, config.sessionSecret);
  if (!existing) {
    res.status(401).json({ error: 'Phiên đăng nhập chưa có hoặc đã hết hạn.' });
    return null;
  }
  try {
    return await ensureFreshSession({
      session: existing,
      req,
      res,
      config,
      fetchImpl,
    });
  } catch (err: unknown) {
    clearSessionCookie(res, req);
    const message = err instanceof Error ? err.message : 'Phiên đăng nhập đã hết hạn.';
    res.status(401).json({ error: message });
    return null;
  }
}

async function runWithTokenRetry<T>(
  req: Request,
  res: Response,
  config: AppConfig,
  fetchImpl: FetchLike,
  fn: (accessToken: string) => Promise<T>
): Promise<T | undefined> {
  const session = await resolveSession(req, res, config, fetchImpl);
  if (!session) return undefined;

  try {
    return await fn(session.accessToken);
  } catch (err: unknown) {
    if (err instanceof DriveHttpError && err.status === 401 && session.refreshToken) {
      try {
        const refreshed = await ensureFreshSession({
          session,
          req,
          res,
          config,
          fetchImpl,
          forceRefresh: true,
        });
        return await fn(refreshed.accessToken);
      } catch {
        clearSessionCookie(res, req);
        res.status(401).json({ error: 'Phiên Google Drive đã hết hạn. Vui lòng đăng nhập lại.' });
        return undefined;
      }
    }
    throw err;
  }
}

export function createApiRouter({ config, fetchImpl = fetch }: ApiRouterDeps): Router {
  const router = Router();

  router.get('/books', async (req, res) => {
    try {
      const books = await runWithTokenRetry(req, res, config, fetchImpl, (token) =>
        listAudioBooks(token, fetchImpl)
      );
      if (books !== undefined) {
        res.json({ books });
      }
    } catch (err: unknown) {
      const status = err instanceof DriveHttpError ? err.status : 502;
      const message = err instanceof Error ? err.message : 'Không thể tải danh sách truyện';
      res.status(status >= 400 ? status : 502).json({ error: message });
    }
  });

  router.get('/books/:bookId/chapters', async (req, res) => {
    try {
      const bookId = req.params.bookId;
      const chapters = await runWithTokenRetry(req, res, config, fetchImpl, (token) =>
        listChapters(token, bookId, fetchImpl)
      );
      if (chapters !== undefined) {
        res.json({ chapters });
      }
    } catch (err: unknown) {
      const status = err instanceof DriveHttpError ? err.status : 502;
      const message = err instanceof Error ? err.message : 'Không thể tải danh sách chương';
      res.status(status >= 400 ? status : 502).json({ error: message });
    }
  });

  const handleMediaProxy = async (req: Request, res: Response, isDownload: boolean) => {
    const fileId = req.params.fileId;
    if (!fileId) {
      res.status(400).json({ error: 'Thiếu fileId' });
      return;
    }

    let session = await resolveSession(req, res, config, fetchImpl);
    if (!session) return;

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    const rangeHeader =
      !isDownload && typeof req.headers.range === 'string' ? req.headers.range : undefined;

    try {
      let driveRes = await fetchDriveMedia({
        accessToken: session.accessToken,
        fileId,
        method: req.method,
        rangeHeader,
        signal: abortController.signal,
        fetchImpl,
      });

      if (driveRes.status === 401 && session.refreshToken) {
        await driveRes.body?.cancel().catch(() => {});
        session = await ensureFreshSession({
          session,
          req,
          res,
          config,
          fetchImpl,
          forceRefresh: true,
        });
        driveRes = await fetchDriveMedia({
          accessToken: session.accessToken,
          fileId,
          method: req.method,
          rangeHeader,
          signal: abortController.signal,
          fetchImpl,
        });
      }

      if (driveRes.status === 401) {
        clearSessionCookie(res, req);
        res.status(401).json({ error: 'Phiên Google Drive đã hết hạn.' });
        return;
      }

      res.status(driveRes.status);
      for (const h of STREAM_FORWARD_HEADERS) {
        const val = driveRes.headers.get(h);
        if (val !== null) {
          res.setHeader(h, val);
        }
      }
      if (!driveRes.headers.get('accept-ranges') && !isDownload) {
        res.setHeader('Accept-Ranges', 'bytes');
      }
      res.setHeader('Cache-Control', 'no-store');

      if (req.method === 'HEAD' || !driveRes.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(driveRes.body as unknown as NodeReadableStream);
      nodeStream.on('error', () => {
        if (!res.writableEnded) {
          res.end();
        }
      });
      nodeStream.pipe(res);
    } catch (err: unknown) {
      if (abortController.signal.aborted) return;
      if (!res.headersSent) {
        const message = err instanceof Error ? err.message : 'Lỗi kết nối Google Drive';
        res.status(502).json({ error: message });
      } else if (!res.writableEnded) {
        res.end();
      }
    }
  };

  router.get('/stream/:fileId', (req, res) => void handleMediaProxy(req, res, false));
  router.head('/stream/:fileId', (req, res) => void handleMediaProxy(req, res, false));
  router.get('/download/:fileId', (req, res) => void handleMediaProxy(req, res, true));

  router.post('/sync', async (req, res) => {
    const body = req.body as { localStates?: PlaybackStateEntity[]; deviceModel?: string } | undefined;
    const localStates = Array.isArray(body?.localStates) ? body.localStates : [];
    const deviceModel =
      typeof body?.deviceModel === 'string' && body.deviceModel.trim()
        ? body.deviceModel.trim()
        : 'Fast Audiobooks Web';

    try {
      const result = await runWithTokenRetry(req, res, config, fetchImpl, (token) =>
        performTwoWaySync({
          accessToken: token,
          localStates,
          deviceModel,
          fetchImpl,
        })
      );
      if (result !== undefined) {
        res.json(result);
      }
    } catch (err: unknown) {
      const status = err instanceof DriveHttpError ? err.status : 502;
      const message = err instanceof Error ? err.message : 'Không thể đồng bộ Google Drive';
      res.status(status >= 400 ? status : 502).json({
        success: false,
        message: `Lỗi đồng bộ: ${message}`,
        syncedCount: 0,
        mergedStates: localStates,
        updatedBookIds: [],
      });
    }
  });

  return router;
}
