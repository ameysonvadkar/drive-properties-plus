import { DEFAULT_SETTINGS, OAUTH_CONFIG } from '../shared/constants';
import type { AuthStatus, UserSettings } from '../shared/types';

interface StoredToken {
  accessToken: string;
  expiresAt: number;
}

const SESSION_TOKEN_KEY = 'drive_props_oauth_token';
const SETTINGS_KEY = 'drive_props_settings';

export async function getSettings(): Promise<UserSettings> {
  const res = await chrome.storage.local.get(SETTINGS_KEY);
  return { ...DEFAULT_SETTINGS, ...(res[SETTINGS_KEY] as Partial<UserSettings> | undefined) };
}

export async function saveSettings(partial: Partial<UserSettings>): Promise<UserSettings> {
  const current = await getSettings();
  const next = { ...current, ...partial };
  await chrome.storage.local.set({ [SETTINGS_KEY]: next });
  return next;
}

export async function getClientId(): Promise<string> {
  const settings = await getSettings();
  if (settings.customClientId && settings.customClientId.trim().length > 0) {
    return settings.customClientId.trim();
  }
  return OAUTH_CONFIG.DEFAULT_CLIENT_ID;
}

async function getStoredToken(): Promise<StoredToken | null> {
  const res = await chrome.storage.session.get(SESSION_TOKEN_KEY);
  const token = res[SESSION_TOKEN_KEY] as StoredToken | undefined;
  if (!token || !token.accessToken) return null;
  return token;
}

async function setStoredToken(token: StoredToken): Promise<void> {
  await chrome.storage.session.set({ [SESSION_TOKEN_KEY]: token });
}

async function clearStoredToken(): Promise<void> {
  await chrome.storage.session.remove(SESSION_TOKEN_KEY);
}

function parseTokenFromRedirectUrl(redirectUrl: string): StoredToken {
  const url = new URL(redirectUrl);
  const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''));
  const accessToken = hashParams.get('access_token');
  const expiresInSec = Number(hashParams.get('expires_in') ?? '3600');
  const error = hashParams.get('error') ?? url.searchParams.get('error');

  if (error) {
    throw new Error(`OAuth error: ${error}`);
  }
  if (!accessToken) {
    throw new Error('No access token returned by Google OAuth.');
  }

  // Subtract 60s safety margin
  const expiresAt = Date.now() + Math.max(0, expiresInSec - 60) * 1000;
  return { accessToken, expiresAt };
}

async function launchOAuthFlow(interactive: boolean, prompt?: 'none' | 'consent'): Promise<StoredToken> {
  const clientId = await getClientId();
  if (!clientId) {
    throw new Error('NO_CLIENT_ID');
  }

  const redirectUri = chrome.identity.getRedirectURL();
  const state = crypto.randomUUID();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'token',
    scope: OAUTH_CONFIG.SCOPE,
    include_granted_scopes: 'true',
    state,
  });
  if (prompt) {
    params.set('prompt', prompt);
  }

  const authUrl = `${OAUTH_CONFIG.AUTH_ENDPOINT}?${params.toString()}`;
  const responseUrl = await chrome.identity.launchWebAuthFlow({
    url: authUrl,
    interactive,
  });

  if (!responseUrl) {
    throw new Error('OAuth flow was cancelled or returned no URL.');
  }

  const parsedUrl = new URL(responseUrl);
  const hashParams = new URLSearchParams(parsedUrl.hash.replace(/^#/, ''));
  const returnedState = hashParams.get('state');
  if (returnedState !== state) {
    throw new Error('OAuth state mismatch.');
  }

  const token = parseTokenFromRedirectUrl(responseUrl);
  await setStoredToken(token);
  return token;
}

export async function getAccessToken(allowInteractive = false): Promise<string> {
  const existing = await getStoredToken();
  if (existing && Date.now() < existing.expiresAt) {
    return existing.accessToken;
  }

  // Try silent refresh first
  try {
    const refreshed = await launchOAuthFlow(false, 'none');
    return refreshed.accessToken;
  } catch (err) {
    if (!allowInteractive) {
      throw err;
    }
  }

  const interactiveToken = await launchOAuthFlow(true, 'consent');
  return interactiveToken.accessToken;
}

export async function loginInteractive(): Promise<AuthStatus> {
  await launchOAuthFlow(true, 'consent');
  return getAuthStatus();
}

export async function logoutAndRevoke(): Promise<AuthStatus> {
  const existing = await getStoredToken();
  await clearStoredToken();

  if (existing?.accessToken) {
    try {
      await fetch(`${OAUTH_CONFIG.REVOKE_ENDPOINT}?token=${encodeURIComponent(existing.accessToken)}`, {
        method: 'POST',
      });
    } catch {
      // Best-effort revoke
    }
  }

  return getAuthStatus();
}

export async function invalidateToken(): Promise<void> {
  await clearStoredToken();
}

export async function getAuthStatus(): Promise<AuthStatus> {
  const clientId = await getClientId();
  const existing = await getStoredToken();
  const valid = Boolean(existing && Date.now() < existing.expiresAt);
  return {
    authenticated: valid,
    hasClientId: Boolean(clientId),
    expiresAt: valid ? existing?.expiresAt : undefined,
    needsClientIdConfig: !clientId,
  };
}
