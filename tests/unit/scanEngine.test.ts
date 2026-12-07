import { describe, expect, it, vi } from 'vitest';
import { DRIVE_MIME } from '../../src/shared/constants';
import type { DriveFileRaw } from '../../src/shared/types';
import { DriveApiError } from '../../src/background/driveApi';
import { runFolderScan, type ScanDependencies } from '../../src/background/scanEngine';

vi.mock('../../src/background/cache', () => ({
  getCachedFolderTotals: vi.fn().mockResolvedValue(null),
  setCachedFolderTotals: vi.fn().mockResolvedValue(undefined),
  saveScanState: vi.fn().mockResolvedValue(undefined),
  deleteScanState: vi.fn().mockResolvedValue(undefined),
}));

function makeMockDeps(tree: Record<string, DriveFileRaw[]>, byId: Record<string, DriveFileRaw> = {}): ScanDependencies {
  return {
    async *listBatch(folderIds) {
      const results: DriveFileRaw[] = [];
      for (const fid of folderIds) {
        if (fid === 'FORBIDDEN_FOLDER') {
          throw new DriveApiError(403, 'insufficientFilePermissions', 'No access');
        }
        results.push(...(tree[fid] ?? []));
      }
      if (results.length > 0) {
        yield results;
      }
    },
    async getFile(id) {
      const f = byId[id];
      if (!f) throw new DriveApiError(404, 'notFound', 'Not found');
      return f;
    },
  };
}

describe('runFolderScan', () => {
  it('computes recursive folder size, counts, dedupe, native docs, and largest files', async () => {
    const sharedFile: DriveFileRaw = {
      id: 'file-shared',
      name: 'photo.jpg',
      mimeType: 'image/jpeg',
      size: '5000',
      quotaBytesUsed: '5000',
      parents: ['root-folder'],
    };

    const tree: Record<string, DriveFileRaw[]> = {
      'root-folder': [
        sharedFile,
        {
          id: 'doc-1',
          name: 'Notes',
          mimeType: 'application/vnd.google-apps.document',
          parents: ['root-folder'],
        },
        {
          id: 'shortcut-1',
          name: 'Link to video',
          mimeType: DRIVE_MIME.SHORTCUT,
          shortcutDetails: { targetId: 'target-vid' },
          parents: ['root-folder'],
        },
        {
          id: 'sub-1',
          name: 'Subfolder',
          mimeType: DRIVE_MIME.FOLDER,
          parents: ['root-folder'],
        },
      ],
      'sub-1': [
        // Duplicate reference to sharedFile should be deduped!
        { ...sharedFile, parents: ['sub-1'] },
        {
          id: 'video-1',
          name: 'clip.mp4',
          mimeType: 'video/mp4',
          size: '15000',
          quotaBytesUsed: '15000',
          parents: ['sub-1'],
        },
      ],
    };

    const controller = new AbortController();
    const progressCalls: number[] = [];

    const totals = await runFolderScan(
      'scan-1',
      'root-folder',
      { includeTrashed: false, followShortcuts: false, forceRefresh: true },
      24,
      {
        onProgress: (t, done) => {
          if (done) progressCalls.push(t.bytes);
        },
        onError: () => {
          throw new Error('Unexpected error');
        },
      },
      controller.signal,
      makeMockDeps(tree),
      false
    );

    expect(totals.bytes).toBe(20000);
    expect(totals.files).toBe(3); // photo.jpg + Notes + clip.mp4
    expect(totals.folders).toBe(1);
    expect(totals.shortcuts).toBe(1);
    expect(totals.googleNativeFiles).toBe(1);
    expect(totals.maxDepth).toBe(2);
    expect(totals.largest.map((f) => f.id)).toEqual(['video-1', 'file-shared']);
    expect(progressCalls).toEqual([20000]);
  });

  it('follows shortcuts when followShortcuts=true', async () => {
    const tree: Record<string, DriveFileRaw[]> = {
      'root-folder': [
        {
          id: 'shortcut-1',
          name: 'Shortcut to Archive',
          mimeType: DRIVE_MIME.SHORTCUT,
          shortcutDetails: { targetId: 'target-zip' },
          parents: ['root-folder'],
        },
      ],
    };
    const byId: Record<string, DriveFileRaw> = {
      'target-zip': {
        id: 'target-zip',
        name: 'backup.zip',
        mimeType: 'application/zip',
        size: '4096',
        quotaBytesUsed: '4096',
      },
    };

    const totals = await runFolderScan(
      'scan-2',
      'root-folder',
      { includeTrashed: false, followShortcuts: true, forceRefresh: true },
      24,
      { onProgress: () => {}, onError: () => {} },
      new AbortController().signal,
      makeMockDeps(tree, byId),
      false
    );

    expect(totals.bytes).toBe(4096);
    expect(totals.files).toBe(1);
    expect(totals.shortcuts).toBe(1);
  });

  it('handles cancellation cleanly and marks partial=true', async () => {
    const controller = new AbortController();
    controller.abort();

    const totals = await runFolderScan(
      'scan-3',
      'root-folder',
      { includeTrashed: false, followShortcuts: false, forceRefresh: true },
      24,
      { onProgress: () => {}, onError: () => {} },
      controller.signal,
      makeMockDeps({}),
      false
    );

    expect(totals.partial).toBe(true);
  });

  it('counts unreadable folders on 403 insufficientFilePermissions', async () => {
    const tree: Record<string, DriveFileRaw[]> = {
      'root-folder': [
        {
          id: 'FORBIDDEN_FOLDER',
          name: 'Private',
          mimeType: DRIVE_MIME.FOLDER,
          parents: ['root-folder'],
        },
      ],
    };

    const totals = await runFolderScan(
      'scan-4',
      'root-folder',
      { includeTrashed: false, followShortcuts: false, forceRefresh: true },
      24,
      { onProgress: () => {}, onError: () => {} },
      new AbortController().signal,
      makeMockDeps(tree),
      false
    );

    expect(totals.folders).toBe(1);
    expect(totals.unreadable).toBe(1);
  });
});
