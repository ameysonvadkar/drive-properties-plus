import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { DEFAULT_SETTINGS, PORT_NAME } from '../../shared/constants';
import type {
  AuthStatus,
  Evt,
  ItemProps,
  Req,
  SelectorHealth,
  Totals,
  UserSettings,
} from '../../shared/types';
import { runSelectorSelfTest } from '../driveDom';
import { watchDriveSelection, type SelectionState } from '../selection';
import { Panel } from './Panel';

export function App() {
  const [open, setOpen] = useState(false);
  const [selection, setSelection] = useState<SelectionState>({
    selectedIds: [],
    currentFolderId: null,
  });
  const [selectorHealth, setSelectorHealth] = useState<SelectorHealth>({
    ok: true,
    strategy: 'init',
    matchedCount: 0,
  });
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [items, setItems] = useState<ItemProps[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [scanning, setScanning] = useState(false);
  const [activeScanId, setActiveScanId] = useState<string | null>(null);

  const portRef = useRef<chrome.runtime.Port | null>(null);
  const activeScanIdRef = useRef<string | null>(null);
  const activeFolderIdRef = useRef<string | null>(null);

  const ensurePort = useCallback((): chrome.runtime.Port => {
    if (portRef.current) return portRef.current;

    const port = chrome.runtime.connect({ name: PORT_NAME });
    portRef.current = port;

    port.onMessage.addListener((evt: Evt) => {
      switch (evt.type) {
        case 'AUTH_STATE':
          setAuthStatus(evt.status);
          break;
        case 'SETTINGS':
          setSettings(evt.settings);
          break;
        case 'PROPS':
          setLoading(false);
          setError(null);
          setItems(evt.items);
          if (evt.items.length === 1 && evt.items[0]?.isFolder) {
            const folder = evt.items[0];
            activeFolderIdRef.current = folder.id;
            if (folder.cachedTotals) {
              setTotals(folder.cachedTotals);
              setScanning(false);
            } else {
              if (activeScanIdRef.current) {
                port.postMessage({ type: 'CANCEL_SCAN', scanId: activeScanIdRef.current } satisfies Req);
                activeScanIdRef.current = null;
              }
              setTotals(null);
              setScanning(true);
              port.postMessage({ type: 'START_SIZE_SCAN', folderId: folder.id } satisfies Req);
            }
          } else {
            activeFolderIdRef.current = null;
            if (activeScanIdRef.current) {
              port.postMessage({ type: 'CANCEL_SCAN', scanId: activeScanIdRef.current } satisfies Req);
              activeScanIdRef.current = null;
            }
            setTotals(null);
            setScanning(false);
          }
          break;
        case 'PROPS_ERROR':
          setLoading(false);
          setError({ code: evt.code, message: evt.message });
          break;
        case 'SCAN_STARTED':
          if (evt.folderId !== activeFolderIdRef.current) break;
          activeScanIdRef.current = evt.scanId;
          setActiveScanId(evt.scanId);
          setScanning(true);
          break;
        case 'SCAN_PROGRESS':
          if (evt.folderId !== activeFolderIdRef.current) break;
          setTotals(evt.totals);
          if (evt.done) {
            setScanning(false);
            activeScanIdRef.current = null;
            setActiveScanId(null);
          }
          break;
        case 'SCAN_ERROR':
          if (evt.folderId !== activeFolderIdRef.current) break;
          setScanning(false);
          activeScanIdRef.current = null;
          setActiveScanId(null);
          setError({ code: evt.code, message: evt.message });
          break;
      }
    });

    port.onDisconnect.addListener(() => {
      if (portRef.current === port) {
        portRef.current = null;
      }
    });

    return port;
  }, []);

  const sendReq = useCallback(
    (req: Req) => {
      const port = ensurePort();
      port.postMessage(req);
    },
    [ensurePort]
  );

  useEffect(() => {
    const port = ensurePort();
    port.postMessage({ type: 'AUTH_STATUS' } satisfies Req);
    port.postMessage({ type: 'GET_SETTINGS' } satisfies Req);

    return () => {
      portRef.current?.disconnect();
      portRef.current = null;
    };
  }, [ensurePort]);

  const targetIds =
    selection.selectedIds.length > 0
      ? selection.selectedIds
      : selection.currentFolderId
        ? [selection.currentFolderId]
        : [];
  const targetKey = targetIds.join(',');
  const lastFetchedKeyRef = useRef<string>('');

  const openProperties = useCallback(
    (forceRefresh = false) => {
      setOpen(true);
      setError(null);
      setSelectorHealth(runSelectorSelfTest(document));
      sendReq({ type: 'AUTH_STATUS' });
      sendReq({ type: 'GET_SETTINGS' });

      if (targetIds.length > 0) {
        lastFetchedKeyRef.current = targetKey;
        setLoading(true);
        sendReq({ type: 'GET_PROPS', ids: targetIds, forceRefresh });
      }
    },
    [sendReq, targetIds, targetKey]
  );

  useEffect(() => {
    if (!open || targetIds.length === 0) return;
    if (targetKey === lastFetchedKeyRef.current) return;
    lastFetchedKeyRef.current = targetKey;
    setError(null);
    setLoading(true);
    sendReq({ type: 'GET_PROPS', ids: targetIds, forceRefresh: false });
  }, [open, targetIds, targetKey, sendReq]);

  useEffect(() => {
    const unwatch = watchDriveSelection((next) => {
      setSelection(next);
    });
    const timer = window.setTimeout(() => {
      setSelectorHealth(runSelectorSelfTest(document));
    }, 1500);
    return () => {
      unwatch();
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const onRuntimeMessage = (msg: Evt) => {
      if (msg.type === 'TRIGGER_OPEN_PROPERTIES') {
        openProperties(false);
      }
    };
    chrome.runtime.onMessage.addListener(onRuntimeMessage);
    return () => chrome.runtime.onMessage.removeListener(onRuntimeMessage);
  }, [openProperties]);

  const detectDriveTheme = (): 'light' | 'dark' => {
    try {
      const bg = window.getComputedStyle(document.body).backgroundColor;
      const m = bg.match(/\d+/g);
      if (m && m.length >= 3) {
        const r = Number(m[0]);
        const g = Number(m[1]);
        const b = Number(m[2]);
        const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        return luminance < 0.5 ? 'dark' : 'light';
      }
    } catch {
      // Fallback
    }
    return 'light';
  };

  const resolvedTheme = settings.theme === 'auto' ? detectDriveTheme() : settings.theme;

  const handleRefresh = () => {
    if (targetIds.length === 0) return;
    setLoading(true);
    setError(null);
    sendReq({ type: 'GET_PROPS', ids: targetIds, forceRefresh: true });
    if (targetIds.length === 1 && items[0]?.isFolder) {
      setScanning(true);
      sendReq({
        type: 'START_SIZE_SCAN',
        folderId: items[0].id,
        options: { forceRefresh: true },
      });
    }
  };

  const handleCancelScan = () => {
    if (activeScanId) {
      sendReq({ type: 'CANCEL_SCAN', scanId: activeScanId });
      setScanning(false);
      setActiveScanId(null);
    }
  };

  const handleLogin = () => {
    setError(null);
    sendReq({ type: 'AUTH_LOGIN' });
  };

  const handleOpenOptions = () => {
    sendReq({ type: 'OPEN_OPTIONS' });
  };

  const fabLabel =
    selection.selectedIds.length > 1
      ? `Properties (${selection.selectedIds.length})`
      : selection.selectedIds.length === 1
        ? 'Properties'
        : 'Folder Properties';

  return (
    <div class="dp-root" data-theme={resolvedTheme}>
      {!open && targetIds.length > 0 && (
        <button
          type="button"
          class="dp-fab"
          onClick={() => openProperties(false)}
          title="Open Drive Properties+ (Alt+I)"
        >
          <span class="dp-fab-dot" />
          <span>{fabLabel}</span>
        </button>
      )}

      {open && (
        <Panel
          items={items}
          loading={loading}
          error={error}
          authStatus={authStatus}
          settings={settings}
          totals={totals}
          scanning={scanning}
          selectorHealth={selectorHealth}
          onClose={() => setOpen(false)}
          onLogin={handleLogin}
          onOpenOptions={handleOpenOptions}
          onRefresh={handleRefresh}
          onCancelScan={handleCancelScan}
        />
      )}
    </div>
  );
}
