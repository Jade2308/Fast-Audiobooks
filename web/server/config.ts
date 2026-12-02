import 'dotenv/config';

export interface AppConfig {
  port: number;
  nodeEnv: string;
  isProd: boolean;
  googleClientId: string;
  googleClientSecret: string;
  sessionSecret: string;
  publicBaseUrl: string;
  isOAuthConfigured: boolean;
}

const DEV_FALLBACK_SECRET = 'fast-audiobooks-dev-fallback-session-secret-32chars';

export function getConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = env.NODE_ENV || 'development';
  const isProd = nodeEnv === 'production';
  const port = Number(env.PORT || (isProd ? 10000 : 3001));
  const googleClientId = (env.GOOGLE_CLIENT_ID || '').trim();
  const googleClientSecret = (env.GOOGLE_CLIENT_SECRET || '').trim();
  const rawSecret = (env.SESSION_SECRET || '').trim();

  if (isProd && rawSecret.length < 16) {
    throw new Error('SESSION_SECRET environment variable must be set (>= 16 chars) in production.');
  }

  const sessionSecret = rawSecret || DEV_FALLBACK_SECRET;
  const publicBaseUrl = (env.PUBLIC_BASE_URL || env.RENDER_EXTERNAL_URL || '')
    .trim()
    .replace(/\/+$/, '');

  const isOAuthConfigured =
    googleClientId.length > 0 &&
    googleClientSecret.length > 0 &&
    !googleClientId.includes('your-client-id') &&
    !googleClientSecret.includes('your-client-secret');

  return {
    port,
    nodeEnv,
    isProd,
    googleClientId,
    googleClientSecret,
    sessionSecret,
    publicBaseUrl,
    isOAuthConfigured,
  };
}
