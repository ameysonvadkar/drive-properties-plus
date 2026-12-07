import { DRIVE_API, DRIVE_MIME } from '../shared/constants';
import { categorizeMime, createEmptyTotals } from '../shared/format';
import type { DriveFileRaw, LargestFile, ScanOptions, Totals } from '../shared/types';
import {
  deleteScanState,
  getCachedFolderTotals,
  saveScanState,
  setCachedFolderTotals,
} from './cache';
import { DriveApiError, getFileRaw, listChildrenBatch } from './driveApi';

export interface ScanCallbacks {
  onProgress: (totals: Totals, done: boolean) => void;
  onError: (code: string, message: string) => void;
}

export interface ScanDependencies {
  listBatch: (
    folderIds: string[],
    includeTrashed: boolean,
    signal?: AbortSignal
  ) => AsyncGenerator<DriveFileRaw[], void, unknown>;
  getFile: (id: string, signal?: AbortSignal) => Promise<DriveFileRaw>;
}

const defaultDeps: ScanDependencies = {
  listBatch: listChildrenBatch,
  getFile: getFileRaw,
};

function insertTopLargest(largest: LargestFile[], candidate: LargestFile, limit = 10): void {
  if (candidate.size <= 0) return;
  if (largest.length < limit) {
    largest.push(candidate);
    largest.sort((a, b) => b.size - a.size);
    return;
  }
  const minItem = largest[largest.length - 1];
  if (minItem && candidate.size > minItem.size) {
    largest[largest.length - 1] = candidate;
    largest.sort((a, b) => b.size - a.size);
  }
}

export async function runFolderScan(
  scanId: string,
  rootFolderId: string,
  options: ScanOptions,
  cacheTtlHours: number,
  callbacks: ScanCallbacks,
  signal: AbortSignal,
  deps: ScanDependencies = defaultDeps,
  persistState = true
): Promise<Totals> {
  if (!options.forceRefresh) {
    const cached = await getCachedFolderTotals(rootFolderId, cacheTtlHours);
    if (cached) {
      callbacks.onProgress(cached, true);
      return cached;
    }
  }

  const totals = createEmptyTotals();
  const seen = new Set<string>([rootFolderId]);
  const queue: Array<{ id: string; depth: number }> = [{ id: rootFolderId, depth: 0 }];
  let lastEmitAt = 0;
  let pagesProcessed = 0;

  const maybeEmit = (force = false) => {
    const now = Date.now();
    if (force || now - lastEmitAt >= 250) {
      lastEmitAt = now;
      totals.scannedAt = now;
      callbacks.onProgress(
        {
          ...totals,
          byType: { ...totals.byType },
          largest: [...totals.largest],
        },
        false
      );
    }
  };

  try {
    while (queue.length > 0) {
      if (signal.aborted) {
        totals.partial = true;
        totals.scannedAt = Date.now();
        callbacks.onProgress(totals, true);
        return totals;
      }

      const batchItems = queue.splice(0, DRIVE_API.BATCH_PARENT_SIZE);
      const batchIds = batchItems.map((b) => b.id);
      const depthByParent = new Map(batchItems.map((b) => [b.id, b.depth]));

      try {
        for await (const page of deps.listBatch(batchIds, options.includeTrashed, signal)) {
          for (const item of page) {
            if (seen.has(item.id)) continue;
            seen.add(item.id);

            const parentId = item.parents?.[0];
            const parentDepth = parentId ? (depthByParent.get(parentId) ?? 0) : 0;
            const itemDepth = parentDepth + 1;
            if (itemDepth > totals.maxDepth) {
              totals.maxDepth = itemDepth;
            }

            await processScannedItem(item, itemDepth, options, totals, queue, seen, signal, deps);
          }

          pagesProcessed++;
          maybeEmit(false);

          if (persistState && pagesProcessed % 10 === 0) {
            await saveScanState({
              scanId,
              folderId: rootFolderId,
              queue: [...queue],
              totals,
              updatedAt: Date.now(),
            });
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          totals.partial = true;
          totals.scannedAt = Date.now();
          callbacks.onProgress(totals, true);
          return totals;
        }
        if (
          err instanceof DriveApiError &&
          (err.code === 'insufficientFilePermissions' || err.status === 404)
        ) {
          totals.unreadable += batchIds.length;
          continue;
        }
        throw err;
      }
    }

    totals.scannedAt = Date.now();
    totals.partial = false;
    await setCachedFolderTotals(rootFolderId, totals);
    if (persistState) {
      await deleteScanState(scanId);
    }
    callbacks.onProgress(totals, true);
    return totals;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      totals.partial = true;
      totals.scannedAt = Date.now();
      callbacks.onProgress(totals, true);
      return totals;
    }
    const code = err instanceof DriveApiError ? err.code : 'SCAN_FAILED';
    const message = err instanceof Error ? err.message : 'Folder scan failed';
    totals.partial = true;
    totals.scannedAt = Date.now();
    callbacks.onError(code, message);
    return totals;
  }
}

async function processScannedItem(
  item: DriveFileRaw,
  depth: number,
  options: ScanOptions,
  totals: Totals,
  queue: Array<{ id: string; depth: number }>,
  seen: Set<string>,
  signal: AbortSignal,
  deps: ScanDependencies
): Promise<void> {
  if (item.mimeType === DRIVE_MIME.FOLDER) {
    totals.folders++;
    totals.byType.Folders.count++;
    queue.push({ id: item.id, depth });
    return;
  }

  if (item.mimeType === DRIVE_MIME.SHORTCUT) {
    totals.shortcuts++;
    totals.byType.Shortcuts.count++;

    if (options.followShortcuts && item.shortcutDetails?.targetId) {
      const targetId = item.shortcutDetails.targetId;
      if (!seen.has(targetId)) {
        seen.add(targetId);
        try {
          const target = await deps.getFile(targetId, signal);
          await processScannedItem(target, depth, options, totals, queue, seen, signal, deps);
        } catch {
          totals.unreadable++;
        }
      }
    }
    return;
  }

  totals.files++;
  const size = Number(item.size ?? 0);
  const quotaBytes = Number(item.quotaBytesUsed ?? 0);
  const isGoogleNative = item.mimeType.startsWith(DRIVE_MIME.GOOGLE_PREFIX);

  if (isGoogleNative) {
    totals.googleNativeFiles++;
  }

  totals.bytes += size;
  totals.quotaBytes += quotaBytes;

  const cat = categorizeMime(item.mimeType);
  totals.byType[cat].count++;
  totals.byType[cat].bytes += size;

  if (size > 0) {
    insertTopLargest(totals.largest, {
      id: item.id,
      name: item.name,
      size,
      mimeType: item.mimeType,
      webViewLink: item.webViewLink,
    });
  }
}
