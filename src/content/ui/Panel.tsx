import { useEffect, useRef, useState } from 'preact/hooks';
import { MIME_CATEGORIES } from '../../shared/constants';
import {
  formatBytes,
  formatDate,
  formatNumber,
  friendlyMimeLabel,
  propsToCsv,
} from '../../shared/format';
import type {
  AuthStatus,
  ItemProps,
  SelectorHealth,
  Totals,
  UserSettings,
} from '../../shared/types';

export interface PanelProps {
  items: ItemProps[];
  loading: boolean;
  error: { code: string; message: string } | null;
  authStatus: AuthStatus | null;
  settings: UserSettings;
  totals: Totals | null;
  scanning: boolean;
  selectorHealth: SelectorHealth;
  onClose: () => void;
  onLogin: () => void;
  onOpenOptions: () => void;
  onRefresh: () => void;
  onCancelScan: () => void;
}

type TabId = 'general' | 'contents' | 'breakdown';

type ResizeDir = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';
const RESIZE_DIRS: ResizeDir[] = ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'];

export function Panel(props: PanelProps) {
  const [activeTab, setActiveTab] = useState<TabId>('general');
  const [copiedId, setCopiedId] = useState(false);

  const [pos, setPos] = useState(() => ({
    x: typeof window !== 'undefined' ? Math.max(16, window.innerWidth - 410) : 20,
    y: 72,
  }));
  const [size, setSize] = useState({ width: 390, height: 520 });

  const dragRef = useRef<{
    mode: 'drag' | 'resize';
    dir?: ResizeDir;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  useEffect(() => {
    const MIN_W = 310;
    const MIN_H = 260;

    const onPointerMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;

      if (d.mode === 'drag') {
        const maxX = Math.max(12, window.innerWidth - 120);
        const maxY = Math.max(12, window.innerHeight - 60);
        setPos({
          x: Math.min(maxX, Math.max(12, d.origX + dx)),
          y: Math.min(maxY, Math.max(12, d.origY + dy)),
        });
        return;
      }

      const dir = d.dir ?? 'se';
      let nextX = d.origX;
      let nextY = d.origY;
      let nextW = d.origW;
      let nextH = d.origH;

      if (dir.includes('e')) {
        const maxW = Math.max(MIN_W, window.innerWidth - d.origX - 12);
        nextW = Math.min(maxW, Math.max(MIN_W, d.origW + dx));
      }
      if (dir.includes('s')) {
        const maxH = Math.max(MIN_H, window.innerHeight - d.origY - 12);
        nextH = Math.min(maxH, Math.max(MIN_H, d.origH + dy));
      }
      if (dir.includes('w')) {
        const rightEdge = d.origX + d.origW;
        const clampedX = Math.max(12, Math.min(rightEdge - MIN_W, d.origX + dx));
        nextX = clampedX;
        nextW = rightEdge - clampedX;
      }
      if (dir.includes('n')) {
        const bottomEdge = d.origY + d.origH;
        const clampedY = Math.max(12, Math.min(bottomEdge - MIN_H, d.origY + dy));
        nextY = clampedY;
        nextH = bottomEdge - clampedY;
      }

      setPos({ x: nextX, y: nextY });
      setSize({ width: nextW, height: nextH });
    };

    const onPointerUp = () => {
      dragRef.current = null;
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const startDrag = (e: PointerEvent) => {
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    e.preventDefault();
    dragRef.current = {
      mode: 'drag',
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      origW: size.width,
      origH: size.height,
    };
  };

  const startResize = (dir: ResizeDir) => (e: PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragRef.current = {
      mode: 'resize',
      dir,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      origW: size.width,
      origH: size.height,
    };
  };

  const {
    items,
    loading,
    error,
    authStatus,
    settings,
    totals,
    scanning,
    selectorHealth,
    onClose,
    onLogin,
    onOpenOptions,
    onRefresh,
    onCancelScan,
  } = props;

  const binary = settings.binaryUnits;
  const primary = items[0];
  const isMulti = items.length > 1;
  const isFolder = Boolean(primary?.isFolder && !isMulti);

  const handleCopyId = (id: string) => {
    void navigator.clipboard.writeText(id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1500);
  };

  const handleExportCsv = () => {
    const csv = propsToCsv(items, totals ?? undefined, binary);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(primary?.name || 'drive-properties').replace(/[^a-z0-9_-]+/gi, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderAuthGate = () => {
    if (authStatus?.needsClientIdConfig) {
      return (
        <div class="dp-center-box">
          <strong>OAuth Client ID Required</strong>
          <p>
            Configure your Google Cloud OAuth Client ID in Options to connect your Google Drive
            (read-only metadata access).
          </p>
          <button type="button" class="dp-btn dp-btn-primary" onClick={onOpenOptions}>
            Open Options
          </button>
        </div>
      );
    }

    return (
      <div class="dp-center-box">
        <strong>Connect Google Drive</strong>
        <p>
          Drive Properties+ reads file &amp; folder metadata locally in your browser using official
          Google Drive APIs. No data ever leaves your device.
        </p>
        <button type="button" class="dp-btn dp-btn-primary" onClick={onLogin}>
          Connect Google Drive
        </button>
      </div>
    );
  };

  const renderMultiSummary = () => {
    const totalBytes = items.reduce((acc, it) => acc + (it.isFolder ? (it.cachedTotals?.bytes ?? 0) : it.size), 0);
    const folderCount = items.filter((it) => it.isFolder).length;
    const fileCount = items.length - folderCount;

    return (
      <div class="dp-kv-list">
        <div class="dp-k">Selected</div>
        <div class="dp-v">
          {formatNumber(items.length)} items ({formatNumber(fileCount)} files,{' '}
          {formatNumber(folderCount)} folders)
        </div>
        <div class="dp-k">Known Size</div>
        <div class="dp-v">
          {formatBytes(totalBytes, binary)} ({formatNumber(totalBytes)} B)
        </div>
        <div class="dp-k">Note</div>
        <div class="dp-v">
          {folderCount > 0
            ? 'Folder sizes reflect cached scans. Select a single folder to run a live recursive scan.'
            : 'Exact sum of selected files.'}
        </div>
      </div>
    );
  };

  const renderGeneral = () => {
    if (!primary) return null;
    if (isMulti) return renderMultiSummary();

    const effectiveSize = isFolder ? (totals?.bytes ?? primary.cachedTotals?.bytes) : primary.size;

    return (
      <div>
        <div class="dp-kv-list">
          <div class="dp-k">Type</div>
          <div class="dp-v">{friendlyMimeLabel(primary.mimeType)}</div>

          <div class="dp-k">Location</div>
          <div class="dp-v">{primary.locationPath || '—'}</div>

          <div class="dp-k">Size</div>
          <div class="dp-v">
            {primary.isGoogleNative ? (
              <span>Google file (0 B toward quota)</span>
            ) : effectiveSize !== undefined ? (
              <span>
                <strong>{formatBytes(effectiveSize, binary)}</strong> (
                {formatNumber(effectiveSize)} B)
              </span>
            ) : (
              <span>{scanning ? 'Calculating…' : 'Not scanned yet'}</span>
            )}
          </div>

          {!isFolder && primary.quotaBytesUsed > 0 && (
            <>
              <div class="dp-k">Quota used</div>
              <div class="dp-v">{formatBytes(primary.quotaBytesUsed, binary)}</div>
            </>
          )}

          {isFolder && totals && (
            <>
              <div class="dp-k">Contains</div>
              <div class="dp-v">
                {formatNumber(totals.files)} files, {formatNumber(totals.folders)} folders
                {totals.shortcuts > 0 ? `, ${formatNumber(totals.shortcuts)} shortcuts` : ''}
                {totals.unreadable > 0 ? ` (${formatNumber(totals.unreadable)} unreadable)` : ''}
              </div>
              <div class="dp-k">Max depth</div>
              <div class="dp-v">{formatNumber(totals.maxDepth)} levels</div>
            </>
          )}

          <div class="dp-k">Owner</div>
          <div class="dp-v">{primary.owner}</div>

          <div class="dp-k">Created</div>
          <div class="dp-v">{formatDate(primary.createdTime)}</div>

          <div class="dp-k">Modified</div>
          <div class="dp-v">{formatDate(primary.modifiedTime)}</div>

          {primary.lastModifyingUser && (
            <>
              <div class="dp-k">Modified by</div>
              <div class="dp-v">{primary.lastModifyingUser}</div>
            </>
          )}

          <div class="dp-k">Shared</div>
          <div class="dp-v">{primary.shared ? 'Yes' : 'No'}</div>

          {primary.md5Checksum && (
            <>
              <div class="dp-k">MD5</div>
              <div class="dp-v dp-mono">{primary.md5Checksum}</div>
            </>
          )}

          <div class="dp-k">ID</div>
          <div class="dp-v dp-inline-row">
            <span class="dp-mono">{primary.id}</span>
            <button type="button" class="dp-chip-btn" onClick={() => handleCopyId(primary.id)}>
              {copiedId ? 'Copied' : 'Copy'}
            </button>
          </div>

          {primary.webViewLink && (
            <>
              <div class="dp-k">Link</div>
              <div class="dp-v">
                <a
                  class="dp-link"
                  href={primary.webViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open in Drive
                </a>
              </div>
            </>
          )}
        </div>

        {isFolder && (scanning || totals) && (
          <div class="dp-progress-box">
            <div class="dp-inline-row" style={{ justifyContent: 'space-between' }}>
              <span>
                {scanning
                  ? 'Scanning folder…'
                  : totals?.partial
                    ? 'Scan stopped (partial)'
                    : 'Scan complete'}
              </span>
              {totals && <span>{formatBytes(totals.bytes, binary)}</span>}
            </div>
            {scanning && (
              <div class="dp-progress-track">
                <div class="dp-progress-fill dp-progress-indeterminate" />
              </div>
            )}
            {totals && (
              <div style={{ fontSize: '11px', color: 'var(--dp-muted)', marginTop: '4px' }}>
                {formatNumber(totals.files)} files · {formatNumber(totals.folders)} folders ·{' '}
                {formatDate(new Date(totals.scannedAt).toISOString())}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderContents = () => {
    if (!totals) {
      return (
        <div class="dp-center-box">
          <p>{isFolder ? 'No folder scan data yet.' : 'Contents breakdown is for folders.'}</p>
        </div>
      );
    }

    return (
      <div class="dp-kv-list">
        <div class="dp-k">Total Size</div>
        <div class="dp-v">
          <strong>{formatBytes(totals.bytes, binary)}</strong> ({formatNumber(totals.bytes)} B)
        </div>
        <div class="dp-k">Quota Used</div>
        <div class="dp-v">{formatBytes(totals.quotaBytes, binary)}</div>
        <div class="dp-k">Files</div>
        <div class="dp-v">{formatNumber(totals.files)}</div>
        <div class="dp-k">Subfolders</div>
        <div class="dp-v">{formatNumber(totals.folders)}</div>
        <div class="dp-k">Google Docs</div>
        <div class="dp-v">{formatNumber(totals.googleNativeFiles)} (0 B)</div>
        <div class="dp-k">Shortcuts</div>
        <div class="dp-v">{formatNumber(totals.shortcuts)}</div>
        <div class="dp-k">Unreadable</div>
        <div class="dp-v">{formatNumber(totals.unreadable)}</div>
        <div class="dp-k">Max Depth</div>
        <div class="dp-v">{formatNumber(totals.maxDepth)}</div>
        <div class="dp-k">Snapshot</div>
        <div class="dp-v">{formatDate(new Date(totals.scannedAt).toISOString())}</div>
      </div>
    );
  };

  const renderBreakdown = () => {
    if (!totals) {
      return (
        <div class="dp-center-box">
          <p>Run a folder scan to see file type breakdown and largest files.</p>
        </div>
      );
    }

    const totalBytes = Math.max(1, totals.bytes);
    const categories = MIME_CATEGORIES.filter((cat) => totals.byType[cat]?.count > 0);

    return (
      <div>
        {categories.map((cat) => {
          const stat = totals.byType[cat];
          const pct = Math.round((stat.bytes / totalBytes) * 100);
          return (
            <div class="dp-cat-row" key={cat}>
              <div class="dp-cat-head">
                <span>
                  {cat} ({formatNumber(stat.count)})
                </span>
                <span>
                  {formatBytes(stat.bytes, binary)} · {pct}%
                </span>
              </div>
              <div class="dp-cat-bar-track">
                <div class="dp-cat-bar-fill" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}

        {totals.largest.length > 0 && (
          <div style={{ marginTop: '14px' }}>
            <div style={{ fontWeight: 600, marginBottom: '6px', fontSize: '12px' }}>
              Top {totals.largest.length} Largest Files
            </div>
            {totals.largest.map((f) => (
              <div class="dp-largest-item" key={f.id}>
                <span class="dp-largest-name" title={f.name}>
                  {f.name}
                </span>
                <span style={{ color: 'var(--dp-muted)', whiteSpace: 'nowrap' }}>
                  {formatBytes(f.size, binary)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const headerTitle = isMulti
    ? `${items.length} items selected`
    : primary?.name || 'Drive Properties+';

  return (
    <div
      class="dp-panel"
      role="dialog"
      aria-label="Drive Properties"
      style={{
        left: `${pos.x}px`,
        top: `${pos.y}px`,
        width: `${size.width}px`,
        height: `${size.height}px`,
      }}
    >
      <div class="dp-header" onPointerDown={startDrag}>
        <div class="dp-title-wrap">
          <span>{isFolder ? '📁' : isMulti ? '🗂️' : '📄'}</span>
          <span class="dp-title" title={headerTitle}>
            {headerTitle}
          </span>
        </div>
        <div class="dp-inline-row">
          <button
            type="button"
            class="dp-icon-btn"
            title="Settings"
            aria-label="Open Settings"
            onClick={onOpenOptions}
          >
            ⚙
          </button>
          <button
            type="button"
            class="dp-icon-btn"
            title="Close"
            aria-label="Close Properties"
            onClick={onClose}
          >
            ✕
          </button>
        </div>
      </div>

      {isFolder && authStatus?.authenticated && (
        <div class="dp-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'general'}
            class={`dp-tab ${activeTab === 'general' ? 'active' : ''}`}
            onClick={() => setActiveTab('general')}
          >
            General
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'contents'}
            class={`dp-tab ${activeTab === 'contents' ? 'active' : ''}`}
            onClick={() => setActiveTab('contents')}
          >
            Contents
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'breakdown'}
            class={`dp-tab ${activeTab === 'breakdown' ? 'active' : ''}`}
            onClick={() => setActiveTab('breakdown')}
          >
            Breakdown
          </button>
        </div>
      )}

      <div class="dp-body">
        {!selectorHealth.ok && (
          <div class="dp-banner">
            Selection detection fallback active (Drive DOM selectors did not match). Showing
            current folder from URL.
          </div>
        )}

        {error && (
          <div class="dp-banner">
            <strong>{error.code}:</strong> {error.message}
          </div>
        )}

        {!authStatus?.authenticated
          ? renderAuthGate()
          : loading && items.length === 0
            ? <div class="dp-center-box">Loading properties…</div>
            : items.length === 0
              ? (
                <div class="dp-center-box">
                  <strong>No item selected</strong>
                  <p>
                    Click any file or folder in Google Drive to view its properties and recursive
                    size.
                  </p>
                </div>
              )
              : activeTab === 'general' || !isFolder
                ? renderGeneral()
                : activeTab === 'contents'
                  ? renderContents()
                  : renderBreakdown()}
      </div>

      {authStatus?.authenticated && items.length > 0 && (
        <div class="dp-footer">
          <div>
            {scanning && (
              <button type="button" class="dp-btn dp-btn-danger" onClick={onCancelScan}>
                Cancel
              </button>
            )}
          </div>
          <div class="dp-inline-row">
            <button type="button" class="dp-btn" onClick={onRefresh} disabled={loading}>
              Refresh
            </button>
            <button type="button" class="dp-btn" onClick={handleExportCsv}>
              Export CSV
            </button>
          </div>
        </div>
      )}

      {RESIZE_DIRS.map((dir) => (
        <div
          key={dir}
          class={`dp-resizer dp-resizer-${dir}`}
          onPointerDown={startResize(dir)}
        />
      ))}
    </div>
  );
}
