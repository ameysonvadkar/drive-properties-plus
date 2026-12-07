export type MimeCategory =
  | 'Images'
  | 'Video'
  | 'Audio'
  | 'Documents'
  | 'Archives'
  | 'Google files'
  | 'Folders'
  | 'Shortcuts'
  | 'Other';

export interface CategoryStats {
  count: number;
  bytes: number;
}

export interface LargestFile {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  webViewLink?: string;
}

export interface Totals {
  bytes: number;
  quotaBytes: number;
  files: number;
  folders: number;
  shortcuts: number;
  googleNativeFiles: number;
  unreadable: number;
  maxDepth: number;
  byType: Record<MimeCategory, CategoryStats>;
  largest: LargestFile[];
  scannedAt: number;
  partial?: boolean;
}

export interface DriveUser {
  displayName?: string;
  emailAddress?: string;
  me?: boolean;
}

export interface DriveShortcutDetails {
  targetId?: string;
  targetMimeType?: string;
}

export interface DriveFileRaw {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  quotaBytesUsed?: string;
  createdTime?: string;
  modifiedTime?: string;
  owners?: DriveUser[];
  lastModifyingUser?: DriveUser;
  parents?: string[];
  shared?: boolean;
  webViewLink?: string;
  md5Checksum?: string;
  shortcutDetails?: DriveShortcutDetails;
  driveId?: string;
  trashed?: boolean;
  ownedByMe?: boolean;
}

export interface ItemProps {
  id: string;
  name: string;
  mimeType: string;
  isFolder: boolean;
  isShortcut: boolean;
  isGoogleNative: boolean;
  size: number;
  quotaBytesUsed: number;
  createdTime?: string;
  modifiedTime?: string;
  owner: string;
  ownedByMe: boolean;
  lastModifyingUser?: string;
  locationPath: string;
  shared: boolean;
  webViewLink?: string;
  md5Checksum?: string;
  driveId?: string;
  shortcutTargetId?: string;
  shortcutTargetMimeType?: string;
  cachedTotals?: Totals;
}

export interface ScanOptions {
  includeTrashed: boolean;
  followShortcuts: boolean;
  forceRefresh?: boolean;
}

export interface UserSettings {
  binaryUnits: boolean;
  includeTrashed: boolean;
  followShortcuts: boolean;
  cacheTtlHours: number;
  theme: 'auto' | 'light' | 'dark';
  customClientId: string;
}

export interface AuthStatus {
  authenticated: boolean;
  hasClientId: boolean;
  expiresAt?: number;
  needsClientIdConfig?: boolean;
}

export interface SelectorHealth {
  ok: boolean;
  strategy: string;
  matchedCount: number;
}

// Content -> Background requests
export type Req =
  | { type: 'GET_PROPS'; ids: string[]; forceRefresh?: boolean }
  | { type: 'START_SIZE_SCAN'; folderId: string; options?: Partial<ScanOptions> }
  | { type: 'CANCEL_SCAN'; scanId: string }
  | { type: 'AUTH_STATUS' }
  | { type: 'AUTH_LOGIN' }
  | { type: 'AUTH_LOGOUT' }
  | { type: 'CLEAR_CACHE' }
  | { type: 'GET_SETTINGS' }
  | { type: 'OPEN_OPTIONS' };

// Background -> Content events (via port or message)
export type Evt =
  | { type: 'PROPS'; items: ItemProps[] }
  | { type: 'PROPS_ERROR'; code: string; message: string }
  | { type: 'SCAN_STARTED'; scanId: string; folderId: string }
  | { type: 'SCAN_PROGRESS'; scanId: string; folderId: string; totals: Totals; done: boolean }
  | { type: 'SCAN_ERROR'; scanId: string; folderId: string; code: string; message: string }
  | { type: 'AUTH_STATE'; status: AuthStatus }
  | { type: 'SETTINGS'; settings: UserSettings }
  | { type: 'TRIGGER_OPEN_PROPERTIES' };
