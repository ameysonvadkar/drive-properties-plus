import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { CACHE_TTL } from '../shared/constants';
import type { ItemProps, Totals } from '../shared/types';

export interface CachedItemEntry {
  id: string;
  props: ItemProps;
  cachedAt: number;
}

export interface CachedFolderTotalsEntry {
  folderId: string;
  totals: Totals;
  cachedAt: number;
}

export interface CachedPathEntry {
  folderId: string;
  path: string;
  cachedAt: number;
}

export interface PersistedScanState {
  scanId: string;
  folderId: string;
  queue: Array<{ id: string; depth: number }>;
  totals: Totals;
  updatedAt: number;
}

interface DrivePropsDB extends DBSchema {
  items: {
    key: string;
    value: CachedItemEntry;
  };
  folderTotals: {
    key: string;
    value: CachedFolderTotalsEntry;
  };
  paths: {
    key: string;
    value: CachedPathEntry;
  };
  scanState: {
    key: string;
    value: PersistedScanState;
  };
}

const DB_NAME = 'drive-properties-plus';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<DrivePropsDB>> | null = null;

function getDb(): Promise<IDBPDatabase<DrivePropsDB>> {
  if (!dbPromise) {
    dbPromise = openDB<DrivePropsDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('items')) {
          db.createObjectStore('items', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('folderTotals')) {
          db.createObjectStore('folderTotals', { keyPath: 'folderId' });
        }
        if (!db.objectStoreNames.contains('paths')) {
          db.createObjectStore('paths', { keyPath: 'folderId' });
        }
        if (!db.objectStoreNames.contains('scanState')) {
          db.createObjectStore('scanState', { keyPath: 'scanId' });
        }
      },
    });
  }
  return dbPromise;
}

export async function getCachedItem(id: string): Promise<ItemProps | null> {
  const db = await getDb();
  const entry = await db.get('items', id);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > CACHE_TTL.ITEM_MS) {
    await db.delete('items', id);
    return null;
  }
  return entry.props;
}

export async function setCachedItem(props: ItemProps): Promise<void> {
  const db = await getDb();
  await db.put('items', {
    id: props.id,
    props,
    cachedAt: Date.now(),
  });
}

export async function getCachedFolderTotals(
  folderId: string,
  ttlHours: number
): Promise<Totals | null> {
  const db = await getDb();
  const entry = await db.get('folderTotals', folderId);
  if (!entry) return null;
  const ttlMs = Math.max(0, ttlHours) * 60 * 60 * 1000;
  if (Date.now() - entry.cachedAt > ttlMs) {
    await db.delete('folderTotals', folderId);
    return null;
  }
  return entry.totals;
}

export async function setCachedFolderTotals(folderId: string, totals: Totals): Promise<void> {
  const db = await getDb();
  await db.put('folderTotals', {
    folderId,
    totals,
    cachedAt: Date.now(),
  });
}

export async function getCachedPath(folderId: string): Promise<string | null> {
  const db = await getDb();
  const entry = await db.get('paths', folderId);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > CACHE_TTL.PATH_MS) {
    await db.delete('paths', folderId);
    return null;
  }
  return entry.path;
}

export async function setCachedPath(folderId: string, path: string): Promise<void> {
  const db = await getDb();
  await db.put('paths', {
    folderId,
    path,
    cachedAt: Date.now(),
  });
}

export async function saveScanState(state: PersistedScanState): Promise<void> {
  const db = await getDb();
  await db.put('scanState', state);
}

export async function deleteScanState(scanId: string): Promise<void> {
  const db = await getDb();
  await db.delete('scanState', scanId);
}

export async function clearAllCache(): Promise<void> {
  const db = await getDb();
  await Promise.all([
    db.clear('items'),
    db.clear('folderTotals'),
    db.clear('paths'),
    db.clear('scanState'),
  ]);
}
