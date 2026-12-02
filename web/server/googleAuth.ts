import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import type { AppConfig } from './config.js';
import type { UserProfile } from '../shared/types.js';
import {
  isHttpsRequest,
  SessionData,
  writeSessionCookie,
} from './session.js';

export const OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.appdata',
  'openid',
  'email',
  'profile',
].join(' ');

export type FetchLike = typeof fetch;

export function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');
  return { codeVerifier, codeChallenge };
}

export function resolvePublicBaseUrl(req: Request, config: AppConfig): string {
  if (config.publicBaseUrl) {
    return config.publicBaseUrl;
  }
  const proto = isHttpsRequest(req) ? 'https' : 'http';
  const host = req.get('host') || `localhost:${config.port}`;
  return `${proto}://${host}`;
}

export function buildGoogleAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): string {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', params.clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', OAUTH_SCOPES);
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('include_granted_scopes', 'true');
  url.searchParams.set('prompt', 'select_account consent');
  url.searchParams.set('state', params.state);
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  return url.toString();
}

export interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  token_type?: string;
  scope?: string;
}

export async function exchangeCodeForTokens(params: {
  code: string;
  codeVerifier: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  fetchImpl?: FetchLike;
}): Promise<TokenResponse> {
  const f = params.fetchImpl ?? fetch;
  const body = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
    grant_type: 'authorization_code',
    code_verifier: params.codeVerifier,
  });

  const res = await f('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const json = (await res.json().catch(() => ({}))) as TokenResponse & {
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !json.access_token) {
    throw new Error(json.error_description || json.error || `OAuth token exchange failed (${res.status})`);
  }
  return json;
}

const inFlightRefreshes = new Map<string, Promise<TokenResponse>>();

export async function refreshAccessToken(params: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
  fetchImpl?: FetchLike;
}): Promise<TokenResponse> {
  const key = crypto.createHash('sha256').update(params.refreshToken).digest('hex');
  const existing = inFlightRefreshes.get(key);
  if (existing) {
    return existing;
  }

  const f = params.fetchImpl ?? fetch;
  const promise = (async () => {
    const body = new URLSearchParams({
      refresh_token: params.refreshToken,
      client_id: params.clientId,
      client_secret: params.clientSecret,
      grant_type: 'refresh_token',
    });

    const res = await f('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    const json = (await res.json().catch(() => ({}))) as TokenResponse & {
      error?: string;
      error_description?: string;
    };
    if (!res.ok || !json.access_token) {
      throw new Error(json.error_description || json.error || `Token refresh failed (${res.status})`);
    }
    return json;
  })().finally(() => {
    inFlightRefreshes.delete(key);
  });

  inFlightRefreshes.set(key, promise);
  return promise;
}

export async function fetchGoogleUserProfile(
  accessToken: string,
  fetchImpl: FetchLike = fetch
): Promise<UserProfile> {
  const res = await fetchImpl('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    return { name: 'Google User', email: '' };
  }
  const data = (await res.json().catch(() => ({}))) as Partial<UserProfile>;
  return {
    name: data.name || data.email || 'Google User',
    email: data.email || '',
    picture: data.picture,
  };
}

export async function ensureFreshSession(params: {
  session: SessionData;
  req: Request;
  res: Response;
  config: AppConfig;
  fetchImpl?: FetchLike;
  forceRefresh?: boolean;
}): Promise<SessionData> {
  const { session, req, res, config, fetchImpl, forceRefresh = false } = params;
  const needsRefresh = forceRefresh || Date.now() >= session.expiryMs - 60_000;
  if (!needsRefresh) {
    return session;
  }
  if (!session.refreshToken) {
    if (forceRefresh || Date.now() >= session.expiryMs) {
      throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    }
    return session;
  }

  const refreshed = await refreshAccessToken({
    refreshToken: session.refreshToken,
    clientId: config.googleClientId,
    clientSecret: config.googleClientSecret,
    fetchImpl,
  });

  const updated: SessionData = {
    ...session,
    accessToken: refreshed.access_token,
    refreshToken: refreshed.refresh_token || session.refreshToken,
    expiryMs: Date.now() + (refreshed.expires_in || 3600) * 1000,
  };
  writeSessionCookie(res, req, updated, config.sessionSecret);
  return updated;
}
