import { PORT_NAME } from '../shared/constants';
import type { Evt, ItemProps, Req } from '../shared/types';
import {
  getAuthStatus,
  getSettings,
  loginInteractive,
  logoutAndRevoke,
} from './auth';
import {
  clearAllCache,
  getCachedFolderTotals,
  getCachedItem,
  setCachedItem,
} from './cache';
import {
  DriveApiError,
  getFileRaw,
  mapRawToItemProps,
  resolvePath,
} from './driveApi';
import { runFolderScan } from './scanEngine';

const activeScans = new Map<string, AbortController>();
const portActiveScan = new WeakMap<chrome.runtime.Port, string>();

function safePost(port: chrome.runtime.Port, evt: Evt): void {
  try {
    port.postMessage(evt);
  } catch {
    // Port disconnected
  }
}

async function handleGetProps(
  ids: string[],
  forceRefresh: boolean | undefined,
  port: chrome.runtime.Port
): Promise<void> {
  const settings = await getSettings();
  const items: ItemProps[] = [];

  for (const id of ids) {
    if (!forceRefresh) {
      const cached = await getCachedItem(id);
      if (cached) {
        if (cached.isFolder && !cached.cachedTotals) {
          const cachedTotals = await getCachedFolderTotals(id, settings.cacheTtlHours);
          if (cachedTotals) cached.cachedTotals = cachedTotals;
        }
        items.push(cached);
        continue;
      }
    }

    const raw = await getFileRaw(id);
    const locationPath = await resolvePath(raw);
    const cachedTotals =
      raw.mimeType === 'application/vnd.google-apps.folder' && !forceRefresh
        ? (await getCachedFolderTotals(id, settings.cacheTtlHours)) ?? undefined
        : undefined;
    const props = mapRawToItemProps(raw, locationPath, cachedTotals);
    await setCachedItem(props);
    items.push(props);
  }

  safePost(port, { type: 'PROPS', items });
}

async function handleStartScan(
  folderId: string,
  options: { includeTrashed?: boolean; followShortcuts?: boolean; forceRefresh?: boolean } | undefined,
  port: chrome.runtime.Port
): Promise<void> {
  const prevScanId = portActiveScan.get(port);
  if (prevScanId) {
    activeScans.get(prevScanId)?.abort();
    activeScans.delete(prevScanId);
  }

  const settings = await getSettings();
  const scanId = `${folderId}-${Date.now()}`;
  const controller = new AbortController();
  activeScans.set(scanId, controller);
  portActiveScan.set(port, scanId);

  safePost(port, { type: 'SCAN_STARTED', scanId, folderId });

  try {
    await runFolderScan(
      scanId,
      folderId,
      {
        includeTrashed: options?.includeTrashed ?? settings.includeTrashed,
        followShortcuts: options?.followShortcuts ?? settings.followShortcuts,
        forceRefresh: options?.forceRefresh ?? false,
      },
      settings.cacheTtlHours,
      {
        onProgress: (totals, done) => {
          safePost(port, {
            type: 'SCAN_PROGRESS',
            scanId,
            folderId,
            totals,
            done,
          });
        },
        onError: (code, message) => {
          safePost(port, {
            type: 'SCAN_ERROR',
            scanId,
            folderId,
            code,
            message,
          });
        },
      },
      controller.signal
    );
  } finally {
    activeScans.delete(scanId);
  }
}

export function setupMessaging(): void {
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== PORT_NAME) return;

    port.onMessage.addListener((msg: Req) => {
      void (async () => {
        try {
          switch (msg.type) {
            case 'AUTH_STATUS': {
              const status = await getAuthStatus();
              safePost(port, { type: 'AUTH_STATE', status });
              break;
            }
            case 'AUTH_LOGIN': {
              const status = await loginInteractive();
              safePost(port, { type: 'AUTH_STATE', status });
              break;
            }
            case 'AUTH_LOGOUT': {
              const status = await logoutAndRevoke();
              safePost(port, { type: 'AUTH_STATE', status });
              break;
            }
            case 'GET_SETTINGS': {
              const settings = await getSettings();
              safePost(port, { type: 'SETTINGS', settings });
              break;
            }
            case 'CLEAR_CACHE': {
              await clearAllCache();
              break;
            }
            case 'OPEN_OPTIONS': {
              await chrome.runtime.openOptionsPage();
              break;
            }
            case 'GET_PROPS': {
              await handleGetProps(msg.ids, msg.forceRefresh, port);
              break;
            }
            case 'START_SIZE_SCAN': {
              await handleStartScan(msg.folderId, msg.options, port);
              break;
            }
            case 'CANCEL_SCAN': {
              const controller = activeScans.get(msg.scanId);
              if (controller) {
                controller.abort();
                activeScans.delete(msg.scanId);
              }
              break;
            }
          }
        } catch (err) {
          const code =
            err instanceof DriveApiError
              ? err.code
              : err instanceof Error && err.message === 'NO_CLIENT_ID'
                ? 'NO_CLIENT_ID'
                : 'INTERNAL_ERROR';
          const message = err instanceof Error ? err.message : 'Unexpected error';
          if (msg.type === 'GET_PROPS') {
            safePost(port, { type: 'PROPS_ERROR', code, message });
          } else if (msg.type === 'AUTH_LOGIN') {
            const status = await getAuthStatus();
            safePost(port, { type: 'AUTH_STATE', status });
            safePost(port, { type: 'PROPS_ERROR', code, message });
          } else {
            safePost(port, { type: 'PROPS_ERROR', code, message });
          }
        }
      })();
    });
  });
}
