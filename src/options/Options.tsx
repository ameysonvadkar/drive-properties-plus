import { useEffect, useState } from 'preact/hooks';
import { getAuthStatus, getSettings, loginInteractive, logoutAndRevoke, saveSettings } from '../background/auth';
import { clearAllCache } from '../background/cache';
import { DEFAULT_SETTINGS } from '../shared/constants';
import type { AuthStatus, UserSettings } from '../shared/types';

export function Options() {
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [auth, setAuth] = useState<AuthStatus | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const redirectUrl = typeof chrome !== 'undefined' && chrome.identity ? chrome.identity.getRedirectURL() : '';

  const load = async () => {
    const [s, a] = await Promise.all([getSettings(), getAuthStatus()]);
    setSettings(s);
    setAuth(a);
  };

  useEffect(() => {
    void load();
  }, []);

  const updateSetting = async <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => {
    const next = await saveSettings({ [key]: value });
    setSettings(next);
    const a = await getAuthStatus();
    setAuth(a);
    setStatusMsg('Settings saved.');
    setTimeout(() => setStatusMsg(''), 2000);
  };

  const handleConnect = async () => {
    try {
      const a = await loginInteractive();
      setAuth(a);
      setStatusMsg('Connected to Google Drive.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Sign-in failed');
    }
  };

  const handleDisconnect = async () => {
    const a = await logoutAndRevoke();
    setAuth(a);
    setStatusMsg('Signed out and token revoked.');
  };

  const handleClearCache = async () => {
    await clearAllCache();
    setStatusMsg('IndexedDB cache cleared.');
    setTimeout(() => setStatusMsg(''), 2000);
  };

  return (
    <main
      style={{
        maxWidth: '680px',
        margin: '32px auto',
        padding: '0 20px',
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        color: '#1f1f1f',
        lineHeight: 1.5,
      }}
    >
      <h1 style={{ fontSize: '22px', marginBottom: '4px' }}>Drive Properties+ Settings</h1>
      <p style={{ color: '#5f6368', marginTop: 0 }}>
        Read-only Google Drive metadata &amp; recursive folder size inspector.
      </p>

      {statusMsg && (
        <div
          style={{
            padding: '10px 12px',
            borderRadius: '8px',
            background: '#e8f0fe',
            color: '#174ea6',
            marginBottom: '16px',
            fontSize: '13px',
          }}
        >
          {statusMsg}
        </div>
      )}

      <section style={{ border: '1px solid #e1e5ea', borderRadius: '10px', padding: '16px', marginBottom: '16px' }}>
        <h2 style={{ fontSize: '15px', marginTop: 0 }}>Google Drive Connection</h2>
        <p style={{ fontSize: '13px', color: '#5f6368' }}>
          Status:{' '}
          <strong>{auth?.authenticated ? 'Connected' : 'Not connected'}</strong>
        </p>

        <label style={{ display: 'block', fontSize: '13px', marginBottom: '10px' }}>
          <div style={{ fontWeight: 500, marginBottom: '4px' }}>
            Google Cloud OAuth Client ID (Web application)
          </div>
          <input
            type="text"
            value={settings.customClientId}
            placeholder="1234567890-abc....apps.googleusercontent.com"
            onInput={(e) => void updateSetting('customClientId', e.currentTarget.value)}
            onChange={(e) => void updateSetting('customClientId', e.currentTarget.value)}
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '8px 10px',
              borderRadius: '6px',
              border: '1px solid #dadce0',
              fontFamily: 'monospace',
              fontSize: '12px',
            }}
          />
        </label>

        {redirectUrl && (
          <p style={{ fontSize: '12px', color: '#5f6368', marginBottom: '12px' }}>
            Authorized redirect URI for Google Cloud Console:{' '}
            <code style={{ background: '#f1f3f4', padding: '2px 5px', borderRadius: '4px' }}>
              {redirectUrl}
            </code>
          </p>
        )}

        <div style={{ display: 'flex', gap: '8px' }}>
          {!auth?.authenticated ? (
            <button
              type="button"
              onClick={() => void handleConnect()}
              disabled={!auth?.hasClientId}
              style={{
                padding: '8px 14px',
                borderRadius: '6px',
                border: 'none',
                background: auth?.hasClientId ? '#1a73e8' : '#dadce0',
                color: '#fff',
                cursor: auth?.hasClientId ? 'pointer' : 'not-allowed',
                fontWeight: 500,
              }}
            >
              Connect Google Drive
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleDisconnect()}
              style={{
                padding: '8px 14px',
                borderRadius: '6px',
                border: '1px solid #d93025',
                background: '#fff',
                color: '#d93025',
                cursor: 'pointer',
                fontWeight: 500,
              }}
            >
              Sign out &amp; Revoke
            </button>
          )}
        </div>
      </section>

      <section style={{ border: '1px solid #e1e5ea', borderRadius: '10px', padding: '16px', marginBottom: '16px' }}>
        <h2 style={{ fontSize: '15px', marginTop: 0 }}>Display &amp; Scanning</h2>

        <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', fontSize: '13px' }}>
          <span>Size units</span>
          <select
            value={settings.binaryUnits ? 'binary' : 'decimal'}
            onChange={(e) => void updateSetting('binaryUnits', e.currentTarget.value === 'binary')}
            style={{ padding: '5px 8px', borderRadius: '6px', border: '1px solid #dadce0' }}
          >
            <option value="binary">Binary (KiB, MiB, GiB — 1024)</option>
            <option value="decimal">Decimal (KB, MB, GB — 1000)</option>
          </select>
        </label>

        <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', fontSize: '13px' }}>
          <span>Panel theme</span>
          <select
            value={settings.theme}
            onChange={(e) =>
              void updateSetting('theme', e.currentTarget.value as UserSettings['theme'])
            }
            style={{ padding: '5px 8px', borderRadius: '6px', border: '1px solid #dadce0' }}
          >
            <option value="auto">Auto (match system)</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>

        <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', fontSize: '13px' }}>
          <span>Include trashed items in folder scans</span>
          <input
            type="checkbox"
            checked={settings.includeTrashed}
            onChange={(e) => void updateSetting('includeTrashed', e.currentTarget.checked)}
          />
        </label>

        <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', fontSize: '13px' }}>
          <span>Follow shortcuts during folder scans</span>
          <input
            type="checkbox"
            checked={settings.followShortcuts}
            onChange={(e) => void updateSetting('followShortcuts', e.currentTarget.checked)}
          />
        </label>

        <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', fontSize: '13px' }}>
          <span>Folder scan cache TTL (hours)</span>
          <input
            type="number"
            min={0}
            max={168}
            value={settings.cacheTtlHours}
            onChange={(e) => void updateSetting('cacheTtlHours', Number(e.currentTarget.value || 0))}
            style={{ width: '72px', padding: '5px 8px', borderRadius: '6px', border: '1px solid #dadce0' }}
          />
        </label>

        <button
          type="button"
          onClick={() => void handleClearCache()}
          style={{
            padding: '7px 12px',
            borderRadius: '6px',
            border: '1px solid #dadce0',
            background: '#fff',
            cursor: 'pointer',
            fontSize: '13px',
          }}
        >
          Clear Cached Scans &amp; Metadata
        </button>
      </section>

      <section style={{ border: '1px solid #e1e5ea', borderRadius: '10px', padding: '16px', fontSize: '12.5px', color: '#5f6368' }}>
        <h2 style={{ fontSize: '15px', marginTop: 0, color: '#1f1f1f' }}>Privacy</h2>
        <p style={{ margin: 0 }}>
          Drive Properties+ requests only the read-only{' '}
          <code>drive.metadata.readonly</code> scope. All folder size calculations and metadata
          caching happen locally in your browser. No file names, IDs, or sizes are sent to any
          third-party server.
        </p>
      </section>
    </main>
  );
}
