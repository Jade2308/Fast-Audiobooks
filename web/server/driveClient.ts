import { mergePlaybackStates } from '../shared/syncMerger.js';
import { naturalCompare } from '../shared/titleUtils.js';
import type {
  AudioBook,
  Chapter,
  PlaybackStateEntity,
  SyncApiResponse,
  SyncPayload,
} from '../shared/types.js';
import type { FetchLike } from './googleAuth.js';

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const SYNC_FILE_NAME = 'playback_sync.json';

interface DriveFileItem {
  id: string;
  name: string;
  mimeType?: string;
  size?: string;
  shortcutDetails?: {
    targetId?: string;
  };
}

interface DriveListResponse {
  files?: DriveFileItem[];
  nextPageToken?: string;
}

export class DriveHttpError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
  }
}

async function parseDriveError(res: Response, fallback: string): Promise<DriveHttpError> {
  const errJson = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
  };
  const msg = errJson.error?.message || `${fallback}: HTTP ${res.status}`;
  return new DriveHttpError(res.status, msg);
}

export async function listAudioBooks(
  accessToken: string,
  fetchImpl: FetchLike = fetch
): Promise<AudioBook[]> {
  const books: AudioBook[] = [];
  const parentQuery =
    "(name = 'Audiobooks' or name = 'Audiobook' or name = 'audiobooks' or name = 'Audio Books') and " +
    "(mimeType = 'application/vnd.google-apps.folder' or mimeType = 'application/vnd.google-apps.shortcut') and " +
    'trashed = false';

  const parentUrl = new URL(DRIVE_FILES_API);
  parentUrl.searchParams.set('q', parentQuery);
  parentUrl.searchParams.set('supportsAllDrives', 'true');
  parentUrl.searchParams.set('includeItemsFromAllDrives', 'true');
  parentUrl.searchParams.set('fields', 'files(id, name, mimeType, shortcutDetails)');

  const parentRes = await fetchImpl(parentUrl.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!parentRes.ok) {
    throw await parseDriveError(parentRes, 'Lỗi tải thư mục Audiobooks');
  }

  const parentData = (await parentRes.json()) as DriveListResponse;
  const parentFolders = parentData.files || [];

  for (const parent of parentFolders) {
    const actualParentId =
      parent.mimeType === 'application/vnd.google-apps.shortcut'
        ? parent.shortcutDetails?.targetId || parent.id
        : parent.id;

    const subQuery =
      `'${actualParentId}' in parents and ` +
      "(mimeType = 'application/vnd.google-apps.folder' or mimeType = 'application/vnd.google-apps.shortcut') and " +
      'trashed = false';

    let pageToken: string | undefined;
    do {
      const subUrl = new URL(DRIVE_FILES_API);
      subUrl.searchParams.set('q', subQuery);
      subUrl.searchParams.set('supportsAllDrives', 'true');
      subUrl.searchParams.set('includeItemsFromAllDrives', 'true');
      subUrl.searchParams.set('fields', 'nextPageToken, files(id, name, mimeType, shortcutDetails)');
      subUrl.searchParams.set('orderBy', 'name');
      subUrl.searchParams.set('pageSize', '200');
      if (pageToken) {
        subUrl.searchParams.set('pageToken', pageToken);
      }

      const subRes = await fetchImpl(subUrl.toString(), {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!subRes.ok) {
        if (subRes.status === 401) {
          throw await parseDriveError(subRes, 'Phiên Drive hết hạn');
        }
        break;
      }

      const subData = (await subRes.json()) as DriveListResponse;
      for (const sub of subData.files || []) {
        const subId =
          sub.mimeType === 'application/vnd.google-apps.shortcut'
            ? sub.shortcutDetails?.targetId || sub.id
            : sub.id;

        if (!books.some((b) => b.id === subId)) {
          books.push({ id: subId, name: sub.name });
        }
      }
      pageToken = subData.nextPageToken;
    } while (pageToken);
  }

  books.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  return books;
}

export async function listChapters(
  accessToken: string,
  bookFolderId: string,
  fetchImpl: FetchLike = fetch
): Promise<Chapter[]> {
  const chapters: Chapter[] = [];
  let pageToken: string | undefined;

  const query = `'${bookFolderId}' in parents and mimeType != 'application/vnd.google-apps.folder' and trashed = false`;

  do {
    const url = new URL(DRIVE_FILES_API);
    url.searchParams.set('q', query);
    url.searchParams.set('supportsAllDrives', 'true');
    url.searchParams.set('includeItemsFromAllDrives', 'true');
    url.searchParams.set('fields', 'nextPageToken, files(id, name, size, mimeType)');
    url.searchParams.set('orderBy', 'name');
    url.searchParams.set('pageSize', '500');
    if (pageToken) {
      url.searchParams.set('pageToken', pageToken);
    }

    const res = await fetchImpl(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) {
      throw await parseDriveError(res, 'Lỗi tải danh sách chương');
    }

    const data = (await res.json()) as DriveListResponse;
    for (const file of data.files || []) {
      const nameLower = file.name.toLowerCase();
      const isAudio =
        nameLower.endsWith('.m4a') ||
        nameLower.endsWith('.m4b') ||
        nameLower.endsWith('.mp3') ||
        nameLower.endsWith('.aac') ||
        nameLower.endsWith('.ogg') ||
        Boolean(file.mimeType?.startsWith('audio/'));

      if (isAudio) {
        chapters.push({
          id: file.id,
          name: file.name,
          sizeBytes: file.size ? parseInt(file.size, 10) : 0,
          index: chapters.length,
          mimeType: file.mimeType,
        });
      }
    }

    pageToken = data.nextPageToken;
  } while (pageToken);

  chapters.sort((a, b) => naturalCompare(a.name, b.name));
  return chapters.map((c, idx) => ({ ...c, index: idx }));
}

export async function fetchDriveMedia(params: {
  accessToken: string;
  fileId: string;
  method?: string;
  rangeHeader?: string;
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
}): Promise<Response> {
  const f = params.fetchImpl ?? fetch;
  const driveUrl = `${DRIVE_FILES_API}/${encodeURIComponent(params.fileId)}?alt=media&supportsAllDrives=true`;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${params.accessToken}`,
  };
  if (params.rangeHeader) {
    headers['Range'] = params.rangeHeader;
  }

  return f(driveUrl, {
    method: params.method === 'HEAD' ? 'HEAD' : 'GET',
    headers,
    signal: params.signal,
  });
}

export async function performTwoWaySync(params: {
  accessToken: string;
  localStates: PlaybackStateEntity[];
  deviceModel?: string;
  fetchImpl?: FetchLike;
}): Promise<SyncApiResponse> {
  const f = params.fetchImpl ?? fetch;
  const { accessToken, localStates, deviceModel = 'Web Browser' } = params;

  const searchUrl = new URL(DRIVE_FILES_API);
  searchUrl.searchParams.set('spaces', 'appDataFolder');
  searchUrl.searchParams.set('q', `name = '${SYNC_FILE_NAME}' and trashed = false`);
  searchUrl.searchParams.set('orderBy', 'modifiedTime desc');
  searchUrl.searchParams.set('fields', 'files(id, name, modifiedTime)');

  const searchRes = await f(searchUrl.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!searchRes.ok) {
    throw await parseDriveError(searchRes, 'Không thể tìm kiếm file đồng bộ');
  }

  const searchData = (await searchRes.json()) as DriveListResponse;
  const files = searchData.files || [];
  const primaryFile = files[0] || null;
  const duplicateFiles = files.slice(1);

  const remoteStates: PlaybackStateEntity[] = [];
  for (const file of files) {
    try {
      const downloadRes = await f(`${DRIVE_FILES_API}/${encodeURIComponent(file.id)}?alt=media`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (downloadRes.ok) {
        const text = await downloadRes.text();
        if (text.trim()) {
          const payload = JSON.parse(text) as Partial<SyncPayload>;
          if (Array.isArray(payload.states)) {
            remoteStates.push(...payload.states);
          }
        }
      }
    } catch {
      // Ignore malformed duplicate file so sync keeps moving
    }
  }

  const outcome = mergePlaybackStates(remoteStates, localStates);
  const mergedList = outcome.mergedStates;

  if (mergedList.length === 0) {
    return {
      success: true,
      message: 'Chưa có truyện nào để đồng bộ',
      syncedCount: 0,
      mergedStates: [],
      updatedBookIds: [],
    };
  }

  const shouldUpload =
    primaryFile === null || outcome.hasLocalChangesToUpload || duplicateFiles.length > 0;

  if (shouldUpload) {
    const uploadPayload: SyncPayload = {
      lastUpdated: Date.now(),
      deviceModel,
      states: mergedList,
    };
    const jsonString = JSON.stringify(uploadPayload, null, 2);

    if (primaryFile) {
      const updateRes = await f(
        `${DRIVE_UPLOAD_API}/${encodeURIComponent(primaryFile.id)}?uploadType=media`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: jsonString,
        }
      );
      if (!updateRes.ok) {
        throw await parseDriveError(updateRes, 'Lỗi cập nhật tệp đồng bộ');
      }
    } else {
      const boundary = '-------314159265358979323846';
      const delimiter = `\r\n--${boundary}\r\n`;
      const closeDelimiter = `\r\n--${boundary}--`;
      const metadata = {
        name: SYNC_FILE_NAME,
        parents: ['appDataFolder'],
        mimeType: 'application/json',
      };
      const multipartBody =
        delimiter +
        'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
        JSON.stringify(metadata) +
        delimiter +
        'Content-Type: application/json\r\n\r\n' +
        jsonString +
        closeDelimiter;

      const createRes = await f(`${DRIVE_UPLOAD_API}?uploadType=multipart`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: multipartBody,
      });
      if (!createRes.ok) {
        throw await parseDriveError(createRes, 'Lỗi tạo tệp đồng bộ mới');
      }
    }

    for (const dup of duplicateFiles) {
      try {
        await f(`${DRIVE_FILES_API}/${encodeURIComponent(dup.id)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accessToken}` },
        });
      } catch {
        // Best-effort cleanup of duplicate sync files
      }
    }
  }

  return {
    success: true,
    message: `Đã đồng bộ thành công ${mergedList.length} truyện`,
    syncedCount: mergedList.length,
    mergedStates: mergedList,
    updatedBookIds: outcome.updatedFromRemoteBookIds,
  };
}
