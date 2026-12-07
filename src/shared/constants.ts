import type { MimeCategory, UserSettings } from './types';

export const DRIVE_MIME = {
  FOLDER: 'application/vnd.google-apps.folder',
  SHORTCUT: 'application/vnd.google-apps.shortcut',
  GOOGLE_PREFIX: 'application/vnd.google-apps.',
} as const;

export const OAUTH_CONFIG = {
  // Replace with your Google Cloud OAuth 2.0 Web Application Client ID,
  // or configure it at runtime in the extension Options page.
  DEFAULT_CLIENT_ID: '',
  AUTH_ENDPOINT: 'https://accounts.google.com/o/oauth2/v2/auth',
  REVOKE_ENDPOINT: 'https://oauth2.googleapis.com/revoke',
  SCOPE: 'https://www.googleapis.com/auth/drive.metadata.readonly',
} as const;

export const DRIVE_API = {
  BASE_URL: 'https://www.googleapis.com/drive/v3',
  PAGE_SIZE: 1000,
  BATCH_PARENT_SIZE: 20,
  MAX_CONCURRENCY: 6,
  MAX_RETRIES: 5,
  ITEM_FIELDS:
    'id,name,mimeType,size,quotaBytesUsed,createdTime,modifiedTime,owners(displayName,emailAddress,me),lastModifyingUser(displayName),parents,shared,webViewLink,md5Checksum,shortcutDetails,driveId,trashed,ownedByMe',
  LIST_FIELDS:
    'nextPageToken,files(id,name,mimeType,size,quotaBytesUsed,parents,shortcutDetails,webViewLink)',
} as const;

export const CACHE_TTL = {
  ITEM_MS: 10 * 60 * 1000, // 10 minutes
  PATH_MS: 60 * 60 * 1000, // 1 hour
  DEFAULT_FOLDER_HOURS: 24,
} as const;

export const DEFAULT_SETTINGS: UserSettings = {
  binaryUnits: true,
  includeTrashed: false,
  followShortcuts: false,
  cacheTtlHours: CACHE_TTL.DEFAULT_FOLDER_HOURS,
  theme: 'auto',
  customClientId: '',
};

export const MIME_CATEGORIES: MimeCategory[] = [
  'Images',
  'Video',
  'Audio',
  'Documents',
  'Archives',
  'Google files',
  'Folders',
  'Shortcuts',
  'Other',
];

export const PORT_NAME = 'drive-props-stream';
