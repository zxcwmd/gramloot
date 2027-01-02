import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { config } from './config.js';
import { errorHandler, notFoundHandler } from './lib/errors.js';
import { publicRouter } from './http/routes-public.js';
import { adminRouter } from './http/routes-admin.js';

export function createApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: false, limit: '2mb' }));

  app.use((req, res, next) => {
    if (config.corsOrigin) {
      res.setHeader('Access-Control-Allow-Origin', config.corsOrigin === '*' ? req.headers.origin ?? '*' : config.corsOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key, X-Session-Token');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.use((req, _res, next) => {
    if (req.path.startsWith('/api') && config.logLevel !== 'silent') {
      const started = Date.now();
      _res.on('finish', () => {
        console.log(`[api] ${req.method} ${req.path} → ${_res.statusCode} ${Date.now() - started}ms`);
      });
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      app: 'GramLOOT',
      time: new Date().toISOString(),
      paymentsMode: config.paymentsMode,
      botConfigured: config.botTokenConfigured,
    });
  });

  app.use('/uploads', express.static(config.uploadsDir, { maxAge: '7d', fallthrough: true }));
  app.use('/api', publicRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', notFoundHandler);

  if (config.isProduction && fs.existsSync(config.frontendDist)) {
    app.use(express.static(config.frontendDist, { maxAge: '1h', index: false }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
        next();
        return;
      }
      res.sendFile(path.join(config.frontendDist, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
