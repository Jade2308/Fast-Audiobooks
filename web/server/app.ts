import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { Express } from 'express';
import type { AppConfig } from './config.js';
import type { FetchLike } from './googleAuth.js';
import { createApiRouter } from './routes/apiRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';

export interface CreateAppOptions {
  config: AppConfig;
  fetchImpl?: FetchLike;
  distDir?: string;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function resolveDefaultDistDir(): string {
  // Works both from tsx (`web/server/app.ts`) and compiled (`web/dist-server/server/app.js`)
  const candidateA = path.resolve(__dirname, '..', 'dist');
  const candidateB = path.resolve(__dirname, '..', '..', 'dist');
  if (fs.existsSync(candidateA)) return candidateA;
  return candidateB;
}

export function createApp(options: CreateAppOptions): Express {
  const { config, fetchImpl = fetch, distDir = resolveDefaultDistDir() } = options;
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((_, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  app.get('/healthz', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/auth', createAuthRouter({ config, fetchImpl }));
  app.use('/api', createApiRouter({ config, fetchImpl }));

  if (fs.existsSync(distDir)) {
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (base === 'index.html' || base === 'sw.js' || base === 'manifest.webmanifest') {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );

    app.get('*', (req, res, next) => {
      if (
        req.path.startsWith('/api/') ||
        req.path.startsWith('/auth/') ||
        req.path === '/healthz'
      ) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}
