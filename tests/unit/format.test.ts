import { describe, expect, it } from 'vitest';
import {
  categorizeMime,
  escapeCsvCell,
  formatBytes,
  friendlyMimeLabel,
  propsToCsv,
} from '../../src/shared/format';
import type { ItemProps } from '../../src/shared/types';

describe('formatBytes', () => {
  it('formats zero and small bytes', () => {
    expect(formatBytes(0, true)).toBe('0 B');
    expect(formatBytes(512, true)).toBe('512 B');
    expect(formatBytes(512, false)).toBe('512 B');
  });

  it('formats binary units (1024)', () => {
    expect(formatBytes(1024, true)).toBe('1.00 KiB');
    expect(formatBytes(1024 * 1024 * 2.5, true)).toBe('2.50 MiB');
  });

  it('formats decimal units (1000)', () => {
    expect(formatBytes(1000, false)).toBe('1.00 KB');
    expect(formatBytes(1500 * 1000 * 1000, false)).toBe('1.50 GB');
  });
});

describe('categorizeMime & friendlyMimeLabel', () => {
  it('categorizes common MIME types', () => {
    expect(categorizeMime('application/vnd.google-apps.folder')).toBe('Folders');
    expect(categorizeMime('application/vnd.google-apps.shortcut')).toBe('Shortcuts');
    expect(categorizeMime('application/vnd.google-apps.document')).toBe('Google files');
    expect(categorizeMime('image/png')).toBe('Images');
    expect(categorizeMime('video/mp4')).toBe('Video');
    expect(categorizeMime('audio/mpeg')).toBe('Audio');
    expect(categorizeMime('application/pdf')).toBe('Documents');
    expect(categorizeMime('application/zip')).toBe('Archives');
    expect(categorizeMime('application/octet-stream')).toBe('Other');
  });

  it('returns friendly labels', () => {
    expect(friendlyMimeLabel('application/vnd.google-apps.document')).toBe('Google Docs');
    expect(friendlyMimeLabel('application/pdf')).toBe('PDF Document');
    expect(friendlyMimeLabel('image/jpeg')).toBe('Image (JPEG)');
  });
});

describe('CSV helpers', () => {
  it('escapes quotes and commas', () => {
    expect(escapeCsvCell('hello, "world"')).toBe('"hello, ""world"""');
  });

  it('exports item props to CSV', () => {
    const item: ItemProps = {
      id: 'abc123456789',
      name: 'Report, Q1.pdf',
      mimeType: 'application/pdf',
      isFolder: false,
      isShortcut: false,
      isGoogleNative: false,
      size: 2048,
      quotaBytesUsed: 2048,
      owner: 'You',
      ownedByMe: true,
      locationPath: 'My Drive / Docs',
      shared: false,
    };
    const csv = propsToCsv([item], undefined, true);
    expect(csv).toContain('"Report, Q1.pdf"');
    expect(csv).toContain('2.00 KiB');
  });
});
