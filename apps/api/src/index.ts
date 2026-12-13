import { Hono } from 'hono';
import { rateLimit, requireAuth, requireProEntitlement } from './middleware';
import { createAuthRoutes, type OidcVerifier } from './routes/auth';
import { billingRoutes } from './routes/billing';
import { mediaRoutes } from './routes/media';
import { configRoutes, ocrRoutes, scanRoutes } from './routes/smart';
import { syncRoutes } from './routes/sync';
import type { AppBindings } from './types';

export interface CreateAppOptions {
  oidcVerifier?: OidcVerifier;
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
}

export function createApp(options: CreateAppOptions = {}): Hono<AppBindings> {
  const app = new Hono<AppBindings>();

  app.use(
    '*',
    rateLimit({
      maxRequests: options.rateLimitMax ?? 120,
      windowMs: options.rateLimitWindowMs ?? 60_000,
    }),
  );

  app.get('/health', (c) => c.json({ status: 'ok', service: 'moneycheck-api' }));

  app.route('/auth', createAuthRoutes(options.oidcVerifier));
  app.route('/billing', billingRoutes);

  app.use('/sync/*', requireAuth, requireProEntitlement('cloud_sync'));
  app.route('/sync', syncRoutes);

  app.use('/media/*', requireAuth, requireProEntitlement('r2_receipts'));
  app.route('/media', mediaRoutes);

  app.route('/config', configRoutes);

  app.use('/ocr/*', requireAuth, requireProEntitlement('ai_ocr'));
  app.route('/ocr', ocrRoutes);

  app.use('/scan/*', rateLimit({ maxRequests: 25, windowMs: 3_600_000 }));
  app.route('/scan', scanRoutes);

  return app;
}

const app = createApp();
export default app;
