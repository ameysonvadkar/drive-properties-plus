import { DRIVE_MIME, MIME_CATEGORIES } from './constants';
import type { CategoryStats, ItemProps, MimeCategory, Totals } from './types';

export function formatBytes(bytes: number, binary = true): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const base = binary ? 1024 : 1000;
  const units = binary
    ? ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB']
    : ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  if (bytes < base) return `${Math.round(bytes)} B`;
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(base)), units.length - 1);
  return `${(bytes / Math.pow(base, i)).toFixed(2)} ${units[i]}`;
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat().format(n);
}

export function formatDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

const DOCUMENT_MIMES = new Set([
  'application/pdf',
  'application/rtf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.oasis.opendocument.text',
  'application/vnd.oasis.opendocument.spreadsheet',
  'application/vnd.oasis.opendocument.presentation',
]);

const ARCHIVE_MIMES = new Set([
  'application/zip',
  'application/x-zip-compressed',
  'application/x-rar-compressed',
  'application/vnd.rar',
  'application/x-7z-compressed',
  'application/gzip',
  'application/x-gzip',
  'application/x-tar',
  'application/x-bzip2',
]);

export function categorizeMime(mimeType: string): MimeCategory {
  if (mimeType === DRIVE_MIME.FOLDER) return 'Folders';
  if (mimeType === DRIVE_MIME.SHORTCUT) return 'Shortcuts';
  if (mimeType.startsWith(DRIVE_MIME.GOOGLE_PREFIX)) return 'Google files';
  if (mimeType.startsWith('image/')) return 'Images';
  if (mimeType.startsWith('video/')) return 'Video';
  if (mimeType.startsWith('audio/')) return 'Audio';
  if (mimeType.startsWith('text/') || DOCUMENT_MIMES.has(mimeType)) return 'Documents';
  if (ARCHIVE_MIMES.has(mimeType)) return 'Archives';
  return 'Other';
}

export function friendlyMimeLabel(mimeType: string): string {
  if (mimeType === DRIVE_MIME.FOLDER) return 'Folder';
  if (mimeType === DRIVE_MIME.SHORTCUT) return 'Drive Shortcut';
  if (mimeType === 'application/vnd.google-apps.document') return 'Google Docs';
  if (mimeType === 'application/vnd.google-apps.spreadsheet') return 'Google Sheets';
  if (mimeType === 'application/vnd.google-apps.presentation') return 'Google Slides';
  if (mimeType === 'application/vnd.google-apps.form') return 'Google Forms';
  if (mimeType === 'application/vnd.google-apps.drawing') return 'Google Drawings';
  if (mimeType.startsWith(DRIVE_MIME.GOOGLE_PREFIX)) {
    const sub = mimeType.slice(DRIVE_MIME.GOOGLE_PREFIX.length);
    return `Google ${sub.charAt(0).toUpperCase() + sub.slice(1)}`;
  }
  if (mimeType === 'application/pdf') return 'PDF Document';
  if (mimeType.startsWith('image/')) return `Image (${mimeType.slice(6).toUpperCase()})`;
  if (mimeType.startsWith('video/')) return `Video (${mimeType.slice(6).toUpperCase()})`;
  if (mimeType.startsWith('audio/')) return `Audio (${mimeType.slice(6).toUpperCase()})`;
  return mimeType || 'Unknown';
}

export function createEmptyTotals(): Totals {
  const byType = {} as Record<MimeCategory, CategoryStats>;
  for (const cat of MIME_CATEGORIES) {
    byType[cat] = { count: 0, bytes: 0 };
  }
  return {
    bytes: 0,
    quotaBytes: 0,
    files: 0,
    folders: 0,
    shortcuts: 0,
    googleNativeFiles: 0,
    unreadable: 0,
    maxDepth: 0,
    byType,
    largest: [],
    scannedAt: Date.now(),
  };
}

export function escapeCsvCell(value: string | number | boolean | undefined): string {
  const str = value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function propsToCsv(items: ItemProps[], totals?: Totals, binary = true): string {
  const headers = [
    'ID',
    'Name',
    'Type',
    'MIME Type',
    'Size (Bytes)',
    'Size (Formatted)',
    'Quota Used (Bytes)',
    'Location',
    'Owner',
    'Created',
    'Modified',
    'Shared',
    'Link',
  ];
  const rows = [headers.map(escapeCsvCell).join(',')];

  for (const item of items) {
    const effectiveBytes = item.isFolder && totals ? totals.bytes : item.size;
    rows.push(
      [
        item.id,
        item.name,
        friendlyMimeLabel(item.mimeType),
        item.mimeType,
        effectiveBytes,
        formatBytes(effectiveBytes, binary),
        item.quotaBytesUsed,
        item.locationPath,
        item.owner,
        item.createdTime ?? '',
        item.modifiedTime ?? '',
        item.shared ? 'Yes' : 'No',
        item.webViewLink ?? '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  if (totals && totals.largest.length > 0) {
    rows.push('');
    rows.push('Top Largest Files');
    rows.push(['ID', 'Name', 'MIME Type', 'Size (Bytes)', 'Size (Formatted)', 'Link'].join(','));
    for (const f of totals.largest) {
      rows.push(
        [f.id, f.name, f.mimeType, f.size, formatBytes(f.size, binary), f.webViewLink ?? '']
          .map(escapeCsvCell)
          .join(',')
      );
    }
  }

  return rows.join('\n');
}
