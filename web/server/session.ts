import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import type { UserProfile } from '../shared/types.js';

export const SESSION_COOKIE_NAME = 'fa_session';
export const OAUTH_TX_COOKIE_NAME = 'fa_oauth_tx';
export const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const OAUTH_TX_MAX_AGE_MS = 10 * 60 * 1000; // 10 minutes

export interface SessionData {
  accessToken: string;
  refreshToken?: string;
  expiryMs: number;
  user: UserProfile;
  issuedAt: number;
}

export interface OAuthTxData {
  state: string;
  codeVerifier: string;
  createdAt: number;
}

function deriveAesKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(secret, 'utf8').digest();
}

export function encryptCookiePayload(payload: unknown, secret: string): string {
  const key = deriveAesKey(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptCookiePayload<T>(raw: string | undefined, secret: string): T | null {
  if (!raw || typeof raw !== 'string') return null;
  const parts = raw.split('.');
  if (parts.length !== 3) return null;

  try {
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    const data = Buffer.from(dataB64, 'base64url');

    if (iv.length !== 12 || tag.length !== 16) return null;

    const key = deriveAesKey(secret);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    return JSON.parse(decrypted.toString('utf8')) as T;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx <= 0) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const forwarded = req.headers['x-forwarded-proto'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0].trim().toLowerCase() === 'https';
  }
  return false;
}

export function readSession(req: Request, secret: string): SessionData | null {
  const cookies = parseCookies(req.headers.cookie);
  const session = decryptCookiePayload<SessionData>(cookies[SESSION_COOKIE_NAME], secret);
  if (!session || !session.accessToken) return null;
  if (Date.now() - (session.issuedAt || 0) > SESSION_MAX_AGE_MS) {
    return null;
  }
  return session;
}

export function writeSessionCookie(
  res: Response,
  req: Request,
  session: SessionData,
  secret: string
): void {
  const token = encryptCookiePayload(session, secret);
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttpsRequest(req),
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_MS,
  });
}

export function clearSessionCookie(res: Response, req: Request): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: isHttpsRequest(req),
    sameSite: 'lax',
    path: '/',
  });
}

export function readOAuthTx(req: Request, secret: string): OAuthTxData | null {
  const cookies = parseCookies(req.headers.cookie);
  const tx = decryptCookiePayload<OAuthTxData>(cookies[OAUTH_TX_COOKIE_NAME], secret);
  if (!tx || !tx.state || !tx.codeVerifier) return null;
  if (Date.now() - tx.createdAt > OAUTH_TX_MAX_AGE_MS) return null;
  return tx;
}

export function writeOAuthTxCookie(
  res: Response,
  req: Request,
  tx: OAuthTxData,
  secret: string
): void {
  const token = encryptCookiePayload(tx, secret);
  res.cookie(OAUTH_TX_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttpsRequest(req),
    sameSite: 'lax',
    path: '/',
    maxAge: OAUTH_TX_MAX_AGE_MS,
  });
}

export function clearOAuthTxCookie(res: Response, req: Request): void {
  res.clearCookie(OAUTH_TX_COOKIE_NAME, {
    httpOnly: true,
    secure: isHttpsRequest(req),
    sameSite: 'lax',
    path: '/',
  });
}
