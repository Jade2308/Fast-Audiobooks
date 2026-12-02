import crypto from 'node:crypto';
import { Router } from 'express';
import type { AppConfig } from '../config.js';
import {
  buildGoogleAuthUrl,
  ensureFreshSession,
  exchangeCodeForTokens,
  fetchGoogleUserProfile,
  FetchLike,
  generatePkcePair,
  resolvePublicBaseUrl,
} from '../googleAuth.js';
import {
  clearOAuthTxCookie,
  clearSessionCookie,
  readOAuthTx,
  readSession,
  writeOAuthTxCookie,
  writeSessionCookie,
} from '../session.js';

export interface AuthRouterDeps {
  config: AppConfig;
  fetchImpl?: FetchLike;
}

export function createAuthRouter({ config, fetchImpl = fetch }: AuthRouterDeps): Router {
  const router = Router();

  router.get('/me', async (req, res) => {
    const existing = readSession(req, config.sessionSecret);
    if (!existing) {
      res.json({
        authenticated: false,
        configured: config.isOAuthConfigured,
        user: null,
      });
      return;
    }

    try {
      const fresh = await ensureFreshSession({
        session: existing,
        req,
        res,
        config,
        fetchImpl,
      });
      res.json({
        authenticated: true,
        configured: config.isOAuthConfigured,
        user: fresh.user,
      });
    } catch {
      clearSessionCookie(res, req);
      res.json({
        authenticated: false,
        configured: config.isOAuthConfigured,
        user: null,
      });
    }
  });

  router.get('/login', (req, res) => {
    if (!config.isOAuthConfigured) {
      res.redirect('/?auth_error=oauth_not_configured');
      return;
    }

    const state = crypto.randomBytes(24).toString('base64url');
    const { codeVerifier, codeChallenge } = generatePkcePair();
    writeOAuthTxCookie(
      res,
      req,
      { state, codeVerifier, createdAt: Date.now() },
      config.sessionSecret
    );

    const baseUrl = resolvePublicBaseUrl(req, config);
    const redirectUri = `${baseUrl}/auth/callback`;
    const authUrl = buildGoogleAuthUrl({
      clientId: config.googleClientId,
      redirectUri,
      state,
      codeChallenge,
    });

    res.redirect(authUrl);
  });

  router.get('/callback', async (req, res) => {
    const errorParam = typeof req.query.error === 'string' ? req.query.error : '';
    if (errorParam) {
      clearOAuthTxCookie(res, req);
      res.redirect(`/?auth_error=${encodeURIComponent(errorParam)}`);
      return;
    }

    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const tx = readOAuthTx(req, config.sessionSecret);
    clearOAuthTxCookie(res, req);

    if (!code || !state || !tx || tx.state !== state) {
      res.redirect('/?auth_error=invalid_state');
      return;
    }

    try {
      const baseUrl = resolvePublicBaseUrl(req, config);
      const redirectUri = `${baseUrl}/auth/callback`;
      const tokens = await exchangeCodeForTokens({
        code,
        codeVerifier: tx.codeVerifier,
        clientId: config.googleClientId,
        clientSecret: config.googleClientSecret,
        redirectUri,
        fetchImpl,
      });

      const user = await fetchGoogleUserProfile(tokens.access_token, fetchImpl);
      writeSessionCookie(
        res,
        req,
        {
          accessToken: tokens.access_token,
          refreshToken: tokens.refresh_token,
          expiryMs: Date.now() + (tokens.expires_in || 3600) * 1000,
          user,
          issuedAt: Date.now(),
        },
        config.sessionSecret
      );

      res.redirect('/');
    } catch (err) {
      console.error('OAuth callback error:', err);
      res.redirect('/?auth_error=token_exchange_failed');
    }
  });

  router.post('/logout', (req, res) => {
    const existing = readSession(req, config.sessionSecret);
    clearSessionCookie(res, req);
    if (existing?.accessToken) {
      const revokeBody = new URLSearchParams({ token: existing.accessToken });
      fetchImpl('https://oauth2.googleapis.com/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: revokeBody.toString(),
      }).catch(() => {});
    }
    res.json({ ok: true });
  });

  return router;
}
