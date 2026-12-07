import { DRIVE_API, DRIVE_MIME } from '../shared/constants';
import type { DriveFileRaw, ItemProps, Totals } from '../shared/types';
import { getAccessToken, invalidateToken } from './auth';
import { getCachedPath, setCachedPath } from './cache';

export class DriveApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'DriveApiError';
  }
}

export function buildBatchParentQuery(folderIds: string[], includeTrashed: boolean): string {
  const escaped = folderIds.map((id) => `'${id.replace(/'/g, "\\'")}' in parents`);
  const parentClause = escaped.length === 1 ? escaped[0] : `(${escaped.join(' or ')})`;
  return includeTrashed ? `${parentClause}` : `${parentClause} and trashed = false`;
}

export function computeBackoffMs(attempt: number, baseMs = 500, maxMs = 16000): number {
  const exp = Math.min(maxMs, baseMs * Math.pow(2, attempt));
  const jitter = Math.random() * 0.4 * exp;
  return Math.round(exp + jitter);
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function parseErrorResponse(res: Response): Promise<{ code: string; message: string }> {
  try {
    const json = (await res.json()) as {
      error?: {
        message?: string;
        errors?: Array<{ reason?: string; message?: string }>;
      };
    };
    const reason = json.error?.errors?.[0]?.reason ?? `HTTP_${res.status}`;
    const message = json.error?.message ?? res.statusText ?? 'Drive API error';
    return { code: reason, message };
  } catch {
    return { code: `HTTP_${res.status}`, message: res.statusText || 'Drive API error' };
  }
}

function isRetryable(status: number, code: string): boolean {
  if (status === 429 || status >= 500) return true;
  if (
    status === 403 &&
    (code === 'rateLimitExceeded' ||
      code === 'userRateLimitExceeded' ||
      code === 'sharingRateLimitExceeded')
  ) {
    return true;
  }
  return false;
}

export async function driveFetch<T>(
  path: string,
  params: Record<string, string | number | boolean>,
  signal?: AbortSignal
): Promise<T> {
  const url = new URL(`${DRIVE_API.BASE_URL}${path}`);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, String(v));
  }

  let didRetryAuth = false;

  for (let attempt = 0; attempt <= DRIVE_API.MAX_RETRIES; attempt++) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const token = await getAccessToken(false);
    const res = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal,
    });

    if (res.ok) {
      return (await res.json()) as T;
    }

    const { code, message } = await parseErrorResponse(res);

    if (res.status === 401 && !didRetryAuth) {
      didRetryAuth = true;
      await invalidateToken();
      continue;
    }

    if (isRetryable(res.status, code) && attempt < DRIVE_API.MAX_RETRIES) {
      const waitMs = computeBackoffMs(attempt);
      await sleep(waitMs, signal);
      continue;
    }

    throw new DriveApiError(res.status, code, message);
  }

  throw new DriveApiError(500, 'MAX_RETRIES', 'Exceeded maximum Drive API retries');
}

export async function getFileRaw(id: string, signal?: AbortSignal): Promise<DriveFileRaw> {
  return driveFetch<DriveFileRaw>(
    `/files/${encodeURIComponent(id)}`,
    {
      fields: DRIVE_API.ITEM_FIELDS,
      supportsAllDrives: true,
    },
    signal
  );
}

export interface ListFilesPage {
  nextPageToken?: string;
  files: DriveFileRaw[];
}

export async function* listChildrenBatch(
  folderIds: string[],
  includeTrashed: boolean,
  signal?: AbortSignal
): AsyncGenerator<DriveFileRaw[], void, unknown> {
  if (folderIds.length === 0) return;

  const q = buildBatchParentQuery(folderIds, includeTrashed);
  let pageToken: string | undefined;

  do {
    const params: Record<string, string | number | boolean> = {
      q,
      fields: DRIVE_API.LIST_FIELDS,
      pageSize: DRIVE_API.PAGE_SIZE,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
      corpora: 'allDrives',
    };
    if (pageToken) {
      params.pageToken = pageToken;
    }

    const page = await driveFetch<ListFilesPage>('/files', params, signal);
    if (page.files && page.files.length > 0) {
      yield page.files;
    }
    pageToken = page.nextPageToken;
  } while (pageToken);
}

export async function resolvePath(file: DriveFileRaw, signal?: AbortSignal): Promise<string> {
  if (!file.parents || file.parents.length === 0) {
    return file.driveId ? 'Shared Drive' : 'Shared with me / Root';
  }

  const segments: string[] = [];
  let currentParentId: string | undefined = file.parents[0];
  const visited = new Set<string>();
  const chain: Array<{ id: string; name: string }> = [];

  for (let depth = 0; depth < 32 && currentParentId; depth++) {
    if (visited.has(currentParentId)) break;
    visited.add(currentParentId);

    const cached = await getCachedPath(currentParentId);
    if (cached) {
      segments.unshift(cached);
      break;
    }

    try {
      const parent = await driveFetch<Pick<DriveFileRaw, 'id' | 'name' | 'parents' | 'driveId'>>(
        `/files/${encodeURIComponent(currentParentId)}`,
        {
          fields: 'id,name,parents,driveId',
          supportsAllDrives: true,
        },
        signal
      );

      // Root of My Drive has no parents and name "My Drive"
      const label = parent.name || (parent.driveId ? 'Shared Drive' : 'My Drive');
      segments.unshift(label);
      chain.push({ id: currentParentId, name: label });

      currentParentId = parent.parents?.[0];
    } catch {
      segments.unshift('…');
      break;
    }
  }

  // Cache intermediate paths
  let prefix = '';
  for (let i = chain.length - 1; i >= 0; i--) {
    const node = chain[i];
    if (!node) continue;
    prefix = prefix ? `${prefix} / ${node.name}` : node.name;
    await setCachedPath(node.id, prefix);
  }

  return segments.join(' / ');
}

export function mapRawToItemProps(
  raw: DriveFileRaw,
  locationPath: string,
  cachedTotals?: Totals
): ItemProps {
  const isFolder = raw.mimeType === DRIVE_MIME.FOLDER;
  const isShortcut = raw.mimeType === DRIVE_MIME.SHORTCUT;
  const isGoogleNative =
    !isFolder && !isShortcut && raw.mimeType.startsWith(DRIVE_MIME.GOOGLE_PREFIX);

  const primaryOwner = raw.owners?.[0];
  const owner = raw.ownedByMe
    ? 'You'
    : primaryOwner?.displayName || primaryOwner?.emailAddress || 'Unknown';

  return {
    id: raw.id,
    name: raw.name,
    mimeType: raw.mimeType,
    isFolder,
    isShortcut,
    isGoogleNative,
    size: Number(raw.size ?? 0),
    quotaBytesUsed: Number(raw.quotaBytesUsed ?? 0),
    createdTime: raw.createdTime,
    modifiedTime: raw.modifiedTime,
    owner,
    ownedByMe: Boolean(raw.ownedByMe),
    lastModifyingUser: raw.lastModifyingUser?.displayName,
    locationPath,
    shared: Boolean(raw.shared),
    webViewLink: raw.webViewLink,
    md5Checksum: raw.md5Checksum,
    driveId: raw.driveId,
    shortcutTargetId: raw.shortcutDetails?.targetId,
    shortcutTargetMimeType: raw.shortcutDetails?.targetMimeType,
    cachedTotals,
  };
}
