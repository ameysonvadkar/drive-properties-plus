# Drive Properties+ (Chrome / Brave Extension)

Desktop-like **Properties** panel inside Google Drive (`drive.google.com`) with recursive folder size calculation, item counts, file type breakdown, top largest files, multi-select totals, and CSV export.

## Features
- **Properties Panel** in Shadow DOM (General, Contents, Breakdown tabs)
- **Recursive Folder Size** via Drive API v3 with batched parent queries, deduplication, live progress, and cancellation
- **Entry Points**: Floating Properties button, `Alt+I` shortcut, context menu, and extension toolbar icon
- **Works in Chrome & Brave**: Uses `chrome.identity.launchWebAuthFlow` instead of `chrome.identity.getAuthToken`
- **Local Caching**: IndexedDB (`idb`) with configurable TTL and manual refresh
- **Read-Only & Private**: Uses `drive.metadata.readonly`; no backend, no analytics

## Development & Build

```bash
npm install
npm run typecheck
npm test
npm run build
```

The built Manifest V3 extension is output to `dist/chrome-mv3/`.

## Loading in Chrome / Brave & OAuth Setup
1. Open `chrome://extensions` (or `brave://extensions`), enable **Developer mode**, and click **Load unpacked** → select `dist/chrome-mv3/`.
2. Open the extension's **Options** page and copy the **Authorized redirect URI** (`https://<extension-id>.chromiumapp.org/`).
3. In [Google Cloud Console](https://console.cloud.google.com/):
   - Create a project and enable **Google Drive API**.
   - Configure **OAuth consent screen** (External, Testing mode) and add your Google account as a test user.
   - Create an **OAuth 2.0 Client ID** of type **Web application** and add the redirect URI from step 2.
4. Paste the Client ID into the extension's **Options** page and click **Connect Google Drive**.
