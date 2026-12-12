import { Hono } from 'hono';
import { rateLimit, requireAuth, requireProEntitlement } from './middleware';
import { createAuthRoutes, type OidcVerifier } from './routes/auth';
import { mediaRoutes } from './routes/media';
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

  app.use('/sync/*', requireAuth, requireProEntitlement('cloud_sync'));
  app.route('/sync', syncRoutes);

  app.use('/media/*', requireAuth, requireProEntitlement('r2_receipts'));
  app.route('/media', mediaRoutes);

  return app;
}

const app = createApp();
export default app;
