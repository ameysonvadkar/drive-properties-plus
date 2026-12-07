# Privacy Policy — Drive Properties+

**Effective Date:** December 2026

Drive Properties+ is a browser extension that displays file and folder properties (including recursive folder size, item counts, and file type breakdowns) inside `https://drive.google.com`.

## Data Accessed
- **Google Drive Metadata (`https://www.googleapis.com/auth/drive.metadata.readonly`)**: File and folder names, IDs, MIME types, sizes, timestamps, owners, sharing flags, and parent relationships.
- Drive Properties+ **never** requests access to file contents, and **never** modifies, deletes, or shares your files.

## How Data Is Used & Stored
- All API requests go directly from your browser to Google's official APIs (`accounts.google.com` and `www.googleapis.com`).
- OAuth access tokens are stored in `chrome.storage.session` (in-memory, cleared when the browser closes).
- Metadata and folder scan totals are cached locally in your browser's IndexedDB (`drive-properties-plus`) and can be cleared at any time from the Options page.
- **No data is transmitted to any developer-owned or third-party servers.** There are no analytics or tracking scripts.

## Revoking Access
You can sign out and revoke the OAuth token at any time from the extension's Options page, or from your Google Account's Third-Party Access settings.
