# Drive Properties+ — Chrome / Brave Extension
**Project Planning Pack: PRD · TRD · Architecture · Roadmap**
Version 0.1 · Status: Draft for kickoff

> Working name: **Drive Properties+** (rename freely: *DriveInfo*, *FolderSize for Drive*, *PropsPlus*).

---

## 0. Quick Summary

| Item | Decision |
|---|---|
| Problem | Google Drive web UI has no "Properties" view like Windows/macOS. Folder size, item count, file type breakdown, full path etc. are not visible. |
| Solution | Chrome/Brave extension (Manifest V3) that adds a Properties panel inside drive.google.com. |
| Core feature | Right-click / shortcut → **Properties** → size, contents, dates, owner, path, type, etc. Folder size is computed recursively. |
| Data source | Google Drive API v3 (OAuth), called from the extension. No own backend needed for v1. |
| Tech stack | TypeScript, Manifest V3, WXT (or Vite + CRXJS), Preact/React, IndexedDB cache |
| Browsers | Chrome, Brave (Chromium), also Edge works for free |
| Biggest risks | (1) Drive DOM changes break selectors, (2) OAuth scope verification by Google, (3) very large folders = slow/rate-limited |

---

# PART 1 — PRD (Product Requirements Document)

## 1.1 Problem Statement
On a desktop OS, right-clicking a file or folder → *Properties* shows size, number of files/folders, type, location, created/modified dates. In Google Drive's web UI:

- **Folders show no size at all.** There is no way to know how much space a folder uses.
- **Files** show size only in a limited "Details" side panel, and not for multi-selection.
- **No item count** (files/subfolders) for a folder.
- **No size breakdown** (what is eating my storage?).
- **No multi-select total** (select 10 files → total size).

Users are forced to download folders, use third-party apps, or guess.

## 1.2 Goals
1. Give users **desktop-like Properties** for any file/folder inside Drive.
2. Show **accurate recursive folder size** and item counts.
3. Work **inside the Drive page** without leaving it.
4. Be **fast, private, and safe** (read-only, no data leaves the browser).

## 1.3 Non-Goals (v1)
- Modifying, moving, deleting, or sharing files (read-only extension).
- Mobile apps / Firefox / Safari.
- Google Docs/Sheets/Slides editor pages (only Drive file browser).
- Server-side processing or user accounts.
- Storage cleanup tools (possible v2).

## 1.4 Target Users / Personas
| Persona | Need |
|---|---|
| **Student / general user** | "How big is this folder? Will it fit on my pen drive?" |
| **Freelancer / team lead** | "Which client folder uses the most storage?" |
| **Workspace user near quota** | "What is filling my 15 GB?" |
| **Power user** | Multi-select totals, file type breakdown, export to CSV |

## 1.5 User Stories
| ID | Story | Priority |
|---|---|---|
| US-1 | As a user, I right-click a folder and see its total size. | P0 |
| US-2 | As a user, I see number of files and subfolders inside a folder. | P0 |
| US-3 | As a user, I see file properties: name, type, size, owner, created, modified, location/path, ID, MIME type, shared status. | P0 |
| US-4 | As a user, I select multiple items and see the combined size. | P1 |
| US-5 | As a user, I see a progress bar while a big folder is being calculated, and can cancel. | P0 |
| US-6 | As a user, I see a breakdown by file type (Images, Videos, Docs…). | P1 |
| US-7 | As a user, I see the top 10 largest files in a folder. | P2 |
| US-8 | As a user, I see sizes inline in the list view as a new column/badge. | P2 |
| US-9 | As a user, I can copy properties or export CSV. | P2 |
| US-10 | As a user, results are cached so reopening is instant. | P1 |
| US-11 | As a user, I work with My Drive, Shared with me, and Shared Drives. | P1 |
| US-12 | As a user, I can sign out / revoke access and clear all cached data. | P0 |

## 1.6 Functional Requirements

### FR-1 Entry points (how the user opens Properties)
1. **Floating "Properties" button / toolbar button** shown when ≥1 item is selected (most reliable).
2. **Keyboard shortcut** (default `Alt+I`, configurable).
3. **Extension toolbar icon** → opens panel for current selection.
4. **Right-click context menu entry** (injected into Drive's custom menu). *Best-effort, as Drive's menu is custom DOM and fragile; fallback to 1–3.*

### FR-2 Properties Panel contents
**File:** name, type/MIME, size, size on Drive (quota), owner, created, modified, last modified by, location (path), shared (yes/no, link access), file ID, MD5 (if available), version count, link to open.
**Folder:** everything above plus total size, number of files, number of subfolders, depth, type breakdown, largest files, count of items not counted (see edge cases).
**Multi-select:** combined size, count of files/folders, breakdown.

### FR-3 Folder size calculation
- Recursive traversal of the folder tree using Drive API.
- Progress: items scanned, bytes so far, % estimate (indeterminate if unknown).
- Cancel button.
- Partial results shown live.
- Result cached with timestamp; "Refresh" button.

### FR-4 Settings (options page)
- Units: binary (GiB) vs decimal (GB).
- Shortcut key.
- Include trashed items (default off).
- Count shortcuts as: ignore / follow target (default ignore).
- Cache TTL, clear cache.
- Theme: auto / light / dark.
- Sign out / revoke.

### FR-5 Onboarding
- First run: short explanation + "Connect Google Drive" button + privacy note (what is accessed, nothing leaves the device).

## 1.7 Non-Functional Requirements
| Area | Requirement |
|---|---|
| Performance | Panel opens < 300 ms for files. Folder with 1,000 items computed < 5 s; 100k items < 3 min with live progress. |
| Reliability | Graceful handling of API errors, 429/5xx with exponential backoff. |
| Privacy | All processing local. No analytics by default. No data sent to any server except Google APIs. |
| Security | Read-only scope, no remote code, strict CSP, no `eval`. |
| Compatibility | Chrome ≥ 114, Brave (current), Edge. Manifest V3. |
| Accessibility | Keyboard navigable, ARIA roles, high contrast. |
| Resilience | Selector breakage should degrade (button/shortcut/popup still works) rather than crash. |

## 1.8 Edge Cases & Business Rules
| Case | Behaviour |
|---|---|
| **Google-native files** (Docs, Sheets, Slides) | API returns no `size`. Show "Google file (doesn't count toward quota)" — counted as 0 bytes, but included in item count. *(Verify: native files created before 2021 vs after may differ.)* |
| **Shortcuts** | Not followed by default (avoids double counting / loops). Counted as items, 0 bytes. |
| **Files in multiple folders / duplicates** | Count each file once (dedupe by file ID). |
| **Trashed items** | Excluded by default. |
| **Shared with me folders** | Works if user has at least viewer access; some items may be inaccessible → show "N items could not be read". |
| **Shared Drives** | Requires `supportsAllDrives=true` and `includeItemsFromAllDrives=true`. |
| **Folder you don't own** | Size reflects visible content, not owner's quota usage. Label clearly. |
| **File versions** | `size` = current version. `quotaBytesUsed` includes kept-forever revisions. Show both where possible. |
| **Very large folders (500k+ items)** | Show warning, allow cancel, persist partial results. |
| **Deleted/changed during scan** | Result is a snapshot; show scan timestamp. |

## 1.9 Success Metrics
- Properties panel opens correctly on ≥ 95% of attempts across Drive layouts (list + grid).
- Folder size within ±0 bytes of API sum (self-consistency tests).
- Crash-free sessions > 99%.
- Chrome Web Store rating ≥ 4.3 after first 100 reviews.
- Weekly active users, retention (only if user opts into anonymous telemetry).

## 1.10 Release Phases
| Phase | Scope |
|---|---|
| **MVP (v0.1)** | OAuth, file + folder properties, recursive folder size, progress/cancel, floating button + shortcut. |
| **v0.5** | Multi-select, type breakdown, caching, settings page, Shared Drives. |
| **v1.0** | Context-menu injection, inline size badges, CSV export, polish, Web Store launch. |
| **v1.x** | Largest files view, duplicate finder (hash-based), storage dashboard. |

---

# PART 2 — TRD (Technical Requirements Document)

## 2.1 Key Technical Decision: How do we get the data?

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| **A. Drive API v3 via OAuth** | Official, stable, accurate sizes, recursive listing possible | Needs Google Cloud project, OAuth consent screen, scope verification | ✅ **Chosen** |
| B. Scrape Drive DOM | No auth | Sizes not in DOM for folders; breaks often; incomplete | ❌ |
| C. Reverse-engineer internal Drive endpoints | No OAuth prompt | Unofficial, against ToS risk, breaks without notice | ❌ |

**We use the DOM only for two things:** (1) detecting which items are selected (via their file IDs), (2) injecting UI. All data comes from the official API.

## 2.2 Tech Stack
| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript (strict) | Safety on API shapes |
| Extension framework | **WXT** (recommended) or Vite + `@crxjs/vite-plugin` | MV3 tooling, HMR, multi-browser builds |
| UI | Preact (small) or React | Panel + options page |
| Styling | Tailwind or CSS Modules, inside **Shadow DOM** | Avoid clashing with Drive CSS |
| State | Zustand / signals | Light |
| Storage | `chrome.storage.local` (settings), **IndexedDB** via `idb` (cache) | Large caches |
| Auth | `chrome.identity.launchWebAuthFlow` + OAuth 2.0 PKCE | Works in Chrome **and Brave** (see 2.3) |
| Testing | Vitest (unit), Playwright (E2E with extension loaded) | |
| Lint/format | ESLint, Prettier | |
| CI | GitHub Actions: lint → test → build → zip artifact | |

## 2.3 Authentication Design (important for Brave)
- `chrome.identity.getAuthToken()` only works reliably in **Google Chrome** with a signed-in browser profile. **Brave does not support it properly.**
- Therefore use **`chrome.identity.launchWebAuthFlow`** with an OAuth client of type **Web application**, redirect URI = `https://<extension-id>.chromiumapp.org/`.
- Use **Authorization Code + PKCE**. Access tokens last ~1 hour.
- Refresh tokens: with a pure client-side flow Google may not issue a refresh token to public clients in this setup. Practical v1 approach: use the **implicit/PKCE flow with `prompt=none` silent re-auth** when the token expires (works while user is signed in to Google in that browser). If silent refresh fails → show "Reconnect" button.
- *(Optional v2: tiny serverless token-exchange function to hold a client secret and enable refresh tokens. Adds backend; avoid for MVP.)*
- Store token in `chrome.storage.session` (memory, cleared on browser close), not `local`.
- Keep a **fixed extension ID** during development by setting `key` in `manifest.json`, otherwise redirect URI changes.

**OAuth scope choice**
| Scope | Sensitivity | Notes |
|---|---|---|
| `https://www.googleapis.com/auth/drive.metadata.readonly` | **Restricted** | Metadata only (name, size, parents). ✅ Least privilege that works. Requires Google OAuth verification (+ possibly security assessment for public release). |
| `drive.readonly` | Restricted | More than needed. ❌ |
| `drive.file` | Non-sensitive | Only files the app created/opened. ❌ Doesn't work for browsing all Drive. |

> **Plan for this early.** For personal/testing use, keep the OAuth app in *Testing* mode (up to 100 test users, no verification needed, tokens expire in 7 days for refresh tokens). For public Web Store release you must complete Google's verification for restricted scopes. Start this process well before launch.

## 2.4 Drive API Usage

**List children of a folder (single level)**
```
GET https://www.googleapis.com/drive/v3/files
  ?q='FOLDER_ID' in parents and trashed=false
  &fields=nextPageToken,files(id,name,mimeType,size,quotaBytesUsed,parents,shortcutDetails)
  &pageSize=1000
  &supportsAllDrives=true
  &includeItemsFromAllDrives=true
  &corpora=allDrives            // or 'user' when not using shared drives
```

**Optimization: query many folders per request**
```
q=('ID1' in parents or 'ID2' in parents or ... 'ID20' in parents) and trashed=false
```
Group ~20–50 folder IDs per call (watch URL/query length limits) → far fewer requests than 1 request per folder.

**Get one item's full metadata**
```
GET /drive/v3/files/{id}
  ?fields=id,name,mimeType,size,quotaBytesUsed,createdTime,modifiedTime,
          owners(displayName,emailAddress),lastModifyingUser(displayName),
          parents,shared,webViewLink,md5Checksum,shortcutDetails,driveId
  &supportsAllDrives=true
```

**Path resolution:** walk `parents[0]` upward with cached lookups until root (or shared drive root). Cache aggressively.

**Quotas / limits:** Drive API default quota is generous (on the order of 12,000 requests / 60 s per project/user — verify in Cloud Console). Still implement:
- Concurrency limit (4–8 parallel requests).
- Exponential backoff with jitter on `403 rateLimitExceeded`, `429`, `5xx`.
- Always use `fields=` to shrink payloads.

## 2.5 Folder Size Algorithm

```
function computeFolderSize(rootId, signal):
    queue = [rootId]            // folder IDs to expand (BFS, level by level)
    seen  = Set()               // dedupe file IDs
    totals = {bytes:0, files:0, folders:0, byType:{}, largest:MinHeap(10)}

    while queue not empty and not signal.aborted:
        batch = queue.splice(0, 20)
        for page in listChildren(batch):          // handles nextPageToken
            for item in page.files:
                if item.id in seen: continue
                seen.add(item.id)
                if item.mimeType == FOLDER:
                    totals.folders++; queue.push(item.id)
                elif item.mimeType == SHORTCUT:
                    totals.shortcuts++            // ignore target by default
                else:
                    totals.files++
                    totals.bytes += Number(item.size ?? 0)
                    totals.byType[category(item.mimeType)] += size
                    totals.largest.push(item)
            emitProgress(totals)                  // throttle to ~4 Hz
    return totals
```
Notes:
- `size` is a **string** in API JSON → parse with `BigInt` or `Number` (safe up to 9 PB as Number; use BigInt to be strict).
- Run in the **service worker** or an **offscreen document** (service workers can be killed after ~30 s idle in MV3; keep alive by active `fetch` + port messaging, or persist the queue to IndexedDB so the scan can resume).
- **Resumable scans:** persist `queue`, `seen` (or counters), `totals` every N pages to IndexedDB.
- Memory: for 1M items, `seen` Set of IDs is ~50–100 MB; acceptable but consider skipping dedupe when `parents.length == 1` for items (only files with multiple parents are a concern in practice; the API now enforces single parent for new files, so dedupe is mostly legacy).

## 2.6 Detecting Selection in the Drive Page (Content Script)
- Drive rows/tiles carry the file ID in DOM attributes (commonly `data-id` on row/tile elements) and selected state via `aria-selected="true"` or a selected CSS class.
- Use a `MutationObserver` on the main list container + `click`/`keydown` listeners to track selection.
- **These selectors are undocumented and can change.** Isolate all DOM knowledge in one module (`drive-dom.ts`) with:
  - A list of fallback selectors.
  - A self-test that runs on load and reports "selectors OK / broken" to the panel.
  - Remote-configurable selectors (optional, v2) to hotfix without a Web Store release (must be data only, never code, to stay compliant).
- Fallback when selection can't be detected: use the **URL** (`/drive/folders/<id>` gives current folder ID) so "Properties of this folder" always works; also allow pasting a Drive link.

## 2.7 Manifest (MV3) — starting point
```json
{
  "manifest_version": 3,
  "name": "Drive Properties+",
  "version": "0.1.0",
  "description": "See size, item count and full properties for any file or folder in Google Drive.",
  "minimum_chrome_version": "114",
  "permissions": ["identity", "storage", "contextMenus", "offscreen"],
  "host_permissions": [
    "https://drive.google.com/*",
    "https://www.googleapis.com/*",
    "https://accounts.google.com/*"
  ],
  "background": { "service_worker": "background.js", "type": "module" },
  "content_scripts": [{
    "matches": ["https://drive.google.com/*"],
    "js": ["content.js"],
    "run_at": "document_idle"
  }],
  "action": { "default_title": "Drive Properties+" },
  "options_page": "options.html",
  "commands": {
    "open-properties": {
      "suggested_key": { "default": "Alt+I" },
      "description": "Open Properties for selected item"
    }
  },
  "icons": { "16": "icons/16.png", "48": "icons/48.png", "128": "icons/128.png" },
  "content_security_policy": {
    "extension_pages": "script-src 'self'; object-src 'self'"
  }
}
```
Note: In MV3 you can't use `identity.email` etc. without extra permissions; we don't need them. Remove `offscreen` if not used.

## 2.8 Message Contract (content ⇄ background)
```ts
// content → background
type Req =
  | { type: 'GET_PROPS'; ids: string[] }
  | { type: 'START_SIZE_SCAN'; folderId: string; options: ScanOptions }
  | { type: 'CANCEL_SCAN'; scanId: string }
  | { type: 'AUTH_STATUS' } | { type: 'AUTH_LOGIN' } | { type: 'AUTH_LOGOUT' };

// background → content (via port, streaming)
type Evt =
  | { type: 'PROPS'; items: ItemProps[] }
  | { type: 'SCAN_PROGRESS'; scanId: string; totals: Totals; done: boolean }
  | { type: 'SCAN_ERROR'; scanId: string; code: string; message: string };
```

## 2.9 Data Model (IndexedDB)
| Store | Key | Value | TTL |
|---|---|---|---|
| `items` | fileId | metadata (name, mime, size, parents, modifiedTime…) | 10 min |
| `folderTotals` | folderId | totals, scannedAt, folder `modifiedTime` | 24 h (user setting) |
| `scanState` | scanId | queue, counters (for resume) | until done |
| `paths` | folderId | resolved path string | 1 h |

`chrome.storage.local`: settings. `chrome.storage.session`: access token.

**Cache invalidation:** Drive folder `modifiedTime` only changes for direct children, not deep descendants, so it's **not reliable** for invalidation. Use TTL + manual Refresh. (v2: use the Drive `changes` API with a page token to detect modifications.)

## 2.10 Error Handling Matrix
| Error | Cause | Handling |
|---|---|---|
| 401 | Token expired | Silent re-auth, retry once, else "Reconnect" |
| 403 `rateLimitExceeded` / `userRateLimitExceeded` | Quota | Backoff + reduce concurrency |
| 403 `insufficientFilePermissions` | No access | Skip item, count in "unreadable" |
| 404 | Deleted/moved | Skip, note |
| 5xx / network | Transient | Retry ×5 with backoff, then fail scan with partial results |
| Service worker killed | MV3 lifecycle | Resume from persisted `scanState` |
| DOM selector broken | Drive UI change | Fallback to URL/toolbar; show banner |

## 2.11 Security & Privacy
- **Read-only metadata scope only.** Never request content scopes.
- No remote code, no `eval`, no inline scripts (MV3 CSP).
- Shadow DOM + sanitized text rendering (never `innerHTML` with file names — file names are user-controlled → XSS risk). Use `textContent`.
- Token never exposed to the page context; only the service worker calls Google APIs. Content script never sees the token.
- No third-party analytics in v1. If added later: opt-in, anonymous, no file names/IDs.
- Provide **Privacy Policy** (required by Web Store + Google OAuth verification) stating: data accessed = file metadata; used only to display to the user; not stored remotely; not sold/shared.
- **Google API Services User Data Policy / Limited Use** compliance required.

## 2.12 Testing Strategy
| Level | What |
|---|---|
| Unit | Size aggregation, BFS logic, backoff, formatters (GiB vs GB), path resolver |
| Integration | Mock Drive API (MSW) with generated trees: 10, 10k, 100k items; shortcuts; native docs; pagination |
| E2E | Playwright with unpacked extension against a **test Google account** with a fixture folder tree of known size |
| Manual matrix | Chrome stable/beta, Brave, Edge; list vs grid; light/dark; My Drive / Shared with me / Shared Drives |
| Regression | Selector self-test run daily in CI against a test account (catches Drive UI changes early) |

## 2.13 Build, Release, Distribution
- Build → `dist/` → zip → upload to **Chrome Web Store** (Brave installs directly from it).
- Dev account fee (one-time, ~US$5).
- Store listing needs: description, screenshots, privacy policy URL, permission justifications (esp. `identity`, host permissions, and the restricted Drive scope).
- Semantic versioning, changelog, GitHub Releases.
- Brave: no separate store; mention in README "works in Brave via Chrome Web Store". Brave Shields don't block the extension; test with Shields on.

---

# PART 3 — Architecture

## 3.1 High-Level Diagram
```
┌────────────────────────────────────────────────────────────┐
│                     Browser (Chrome / Brave)                │
│                                                            │
│  ┌─────────────────────── drive.google.com tab ──────────┐ │
│  │  Drive Web App (untouched)                            │ │
│  │                                                       │ │
│  │  Content Script (isolated world)                      │ │
│  │   ├─ drive-dom.ts   (selection detection, selectors)  │ │
│  │   ├─ ui/ (Shadow DOM: Properties panel, button)       │ │
│  │   └─ messaging client                                 │ │
│  └──────────────────────────┬────────────────────────────┘ │
│                  chrome.runtime ports/messages             │
│  ┌──────────────────────────▼────────────────────────────┐ │
│  │ Background Service Worker                             │ │
│  │   ├─ auth/       (launchWebAuthFlow, PKCE, token)     │ │
│  │   ├─ drive-api/  (client, retry, rate limiter)        │ │
│  │   ├─ scan/       (BFS engine, progress, cancel)       │ │
│  │   ├─ cache/      (IndexedDB wrapper)                  │ │
│  │   └─ commands / contextMenus / action handlers        │ │
│  └───────────┬───────────────────────────┬───────────────┘ │
│              │                           │                 │
│     IndexedDB / storage            Options page (UI)       │
└──────────────┼───────────────────────────┼─────────────────┘
               │ HTTPS                     │
               ▼                           
   Google OAuth (accounts.google.com)   Google Drive API v3
```
No custom backend in v1.

## 3.2 Component Responsibilities
| Component | Responsibility |
|---|---|
| **Content script** | Detect selection & current folder, render UI in Shadow DOM, relay user actions. Never touches tokens or Google APIs. |
| **Service worker** | Single owner of auth, API calls, scanning, caching. |
| **Scan engine** | BFS traversal, batching, dedupe, progress, cancel, resume. |
| **Drive API client** | Typed wrapper: `getFile`, `listChildren`, `resolvePath`; handles pagination, `fields`, retries. |
| **Cache layer** | Read-through cache with TTL. |
| **Options page** | Settings, account, cache management, privacy info. |
| **UI panel** | Properties view: tabs (General · Contents · Breakdown). |

## 3.3 Sequence: Folder Properties
```
User            Content Script        Service Worker          Google
 │ select folder      │                      │                    │
 │ press Alt+I ──────►│                      │                    │
 │                    │ GET_PROPS(id) ──────►│                    │
 │                    │                      │ cache? miss        │
 │                    │                      │ GET /files/id ────►│
 │                    │◄──── PROPS ──────────│◄───────────────────│
 │  panel shows basics│                      │                    │
 │                    │ START_SIZE_SCAN ────►│                    │
 │                    │                      │ list children ×N ─►│
 │                    │◄── SCAN_PROGRESS ────│◄───────────────────│
 │  live counter ◄────│        ...           │        ...         │
 │                    │◄── SCAN_PROGRESS(done)                    │
 │  final size shown  │                      │ save to cache      │
```

## 3.4 Suggested Repository Structure
```
drive-properties-extension/
├─ README.md
├─ docs/
│  ├─ PRD.md  TRD.md  ARCHITECTURE.md  PRIVACY.md
├─ src/
│  ├─ background/
│  │   ├─ index.ts
│  │   ├─ auth.ts
│  │   ├─ driveApi.ts
│  │   ├─ scanEngine.ts
│  │   ├─ cache.ts
│  │   └─ messaging.ts
│  ├─ content/
│  │   ├─ index.ts
│  │   ├─ driveDom.ts        # ALL selectors live here
│  │   ├─ selection.ts
│  │   └─ ui/ (Panel.tsx, Button.tsx, styles.css)
│  ├─ options/ (index.html, Options.tsx)
│  ├─ shared/  (types.ts, format.ts, constants.ts)
│  └─ manifest.config.ts
├─ tests/ (unit/, integration/, e2e/, fixtures/)
├─ .github/workflows/ci.yml
├─ package.json  tsconfig.json  wxt.config.ts
```

## 3.5 UI Wireframe (Properties panel)
```
┌───────────────────────────────────────┐
│ 📁 Project Files                  ✕   │
├───────────────────────────────────────┤
│  General | Contents | Breakdown       │
├───────────────────────────────────────┤
│ Type:        Folder                   │
│ Location:    My Drive / College / SEM6│
│ Size:        2.48 GB  (2,664,201,112 B)│
│ Contains:    842 files, 37 folders    │
│ Owner:       You                      │
│ Created:     12 Jan 2025, 10:42       │
│ Modified:    03 Nov 2026, 18:05       │
│ Shared:      Yes (3 people)           │
│ ID:          1AbC…xyz     [copy]      │
├───────────────────────────────────────┤
│ ███████████░░░  Scanning… 612/842     │
│ [Cancel]            [Refresh] [Export]│
└───────────────────────────────────────┘
```
"Breakdown" tab: horizontal bar by category (Images, Video, Audio, Docs, Archives, Google files, Other) + top 10 largest files.

---

# PART 4 — Project Plan

## 4.1 Milestones
| # | Milestone | Deliverable | Est. |
|---|---|---|---|
| M0 | **Spikes** | (a) OAuth via `launchWebAuthFlow` works in Chrome **and** Brave; (b) read `data-id` / selection from Drive DOM; (c) fetch a folder's children with API | 2–3 days |
| M1 | Skeleton | WXT project, manifest, build, CI, messaging | 2 days |
| M2 | File properties | Single-file properties panel | 3 days |
| M3 | Folder size | BFS engine, progress, cancel, caching | 4–5 days |
| M4 | Polish MVP | Settings, errors, onboarding, icons, dark mode | 3 days |
| M5 | Test & harden | Test suite, Chrome/Brave/Edge matrix, large-folder test | 3–4 days |
| M6 | Release prep | Privacy policy, Google OAuth verification, store listing | 1–3+ weeks (verification wait) |
| M7 | v0.5 / v1.0 features | Multi-select, breakdown, context menu, inline badges | 2–3 weeks |

## 4.2 Risks & Mitigations
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Drive DOM changes break selection | High | Medium | Isolated selectors, fallbacks (URL, toolbar button), daily CI self-test |
| OAuth restricted-scope verification delay/rejection | Medium | High | Start early; clear privacy policy; minimal scope; demo video; ship as "test users" beta meanwhile |
| `getAuthToken` fails in Brave | Certain | High | Already avoided: use `launchWebAuthFlow` |
| No refresh token in client-only flow | Medium | Medium | Silent re-auth; optional tiny serverless exchange later |
| MV3 service worker killed mid-scan | High | Medium | Persist scan state; resume; offscreen doc if needed |
| API rate limits on huge folders | Medium | Medium | Batched parent queries, concurrency cap, backoff |
| Inaccurate size expectations (native docs, versions, shared) | Medium | Low | Clear labels + tooltips explaining what's counted |
| Web Store review rejection (permissions) | Low–Med | Medium | Justify each permission; no remote code |

## 4.3 Setup Checklist (do this first)
1. [ ] Create Google Cloud project → enable **Google Drive API**.
2. [ ] Configure **OAuth consent screen** (External, Testing mode), add yourself as test user.
3. [ ] Create OAuth client → type **Web application**; redirect URI `https://<EXTENSION_ID>.chromiumapp.org/`.
4. [ ] Generate a stable extension key (`key` in manifest) so the ID doesn't change.
5. [ ] `npm create wxt@latest` → TypeScript + Preact.
6. [ ] Load unpacked in Chrome and Brave (`chrome://extensions` / `brave://extensions`, Developer mode).
7. [ ] Run spikes M0 (a), (b), (c).
8. [ ] Create a **fixture folder tree** in a test Drive with known sizes for tests.
9. [ ] Draft privacy policy (host on GitHub Pages).

## 4.4 Open Questions (decide before M3)
1. Do we want inline size badges in the list view in v1, or keep a panel only?
2. Silent re-auth vs tiny backend for refresh tokens?
3. Free forever, or freemium later (e.g., storage dashboard)? Affects verification/Limited-Use compliance.
4. Support Workspace (organization) accounts with admin-restricted third-party apps? (Admins may block the app; show a helpful error.)
5. Name + branding (avoid "Google"/"Drive" trademark misuse in the name; "for Google Drive" phrasing is generally safer than "Google Drive …").

## 4.5 Legal / Branding Notes
- Don't use Google logos or imply endorsement.
- Follow Chrome Web Store program policies and Google API Services User Data Policy (Limited Use).
- Keep the extension **single-purpose** (view properties) — store policy requirement.

---

# Appendix A — Handy Formatters
```ts
export function formatBytes(bytes: number, binary = true): string {
  const base = binary ? 1024 : 1000;
  const units = binary ? ['B','KiB','MiB','GiB','TiB','PiB'] : ['B','KB','MB','GB','TB','PB'];
  if (bytes < base) return `${bytes} B`;
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(base)), units.length - 1);
  return `${(bytes / Math.pow(base, i)).toFixed(2)} ${units[i]}`;
}
```

# Appendix B — MIME Categories
| Category | MIME prefix / examples |
|---|---|
| Images | `image/*` |
| Video | `video/*` |
| Audio | `audio/*` |
| Documents | `application/pdf`, `text/*`, MS Office types |
| Archives | `application/zip`, `x-rar`, `x-7z-compressed`, `gzip` |
| Google files | `application/vnd.google-apps.document / spreadsheet / presentation / form / drawing` |
| Folders | `application/vnd.google-apps.folder` |
| Shortcuts | `application/vnd.google-apps.shortcut` |

# Appendix C — Useful References
- Drive API v3 reference: `developers.google.com/drive/api/reference/rest/v3`
- Search query terms: `developers.google.com/drive/api/guides/search-files`
- Chrome identity API: `developer.chrome.com/docs/extensions/reference/api/identity`
- MV3 service worker lifecycle: `developer.chrome.com/docs/extensions/develop/concepts/service-workers`
- OAuth restricted scope verification: Google Cloud Console → OAuth consent screen → Verification Center
- WXT framework: `wxt.dev`

*(Verify quota numbers, scope sensitivity classification, and DOM details against current docs at build time, as they change over time.)*
