import { Hono } from 'hono';
import type { AppBindings } from '../types';

export const MAX_RECEIPT_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/webp', 'image/jpeg']);
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

function buildTenantKey(userId: string, id: string): string | null {
  if (!SAFE_ID_RE.test(id)) return null;
  return `users/${userId}/receipts/${id}`;
}

export const mediaRoutes = new Hono<AppBindings>();

mediaRoutes.put('/receipts/:id', async (c) => {
  if (!c.env.RECEIPTS) return c.json({ error: 'MEDIA_STORAGE_UNAVAILABLE' }, 503);
  const key = buildTenantKey(c.get('userId'), c.req.param('id'));
  if (!key) return c.json({ error: 'INVALID_RECEIPT_ID' }, 400);

  const rawType = (c.req.header('content-type') ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
  if (!ALLOWED_MIME.has(rawType)) {
    return c.json({ error: 'UNSUPPORTED_MEDIA_TYPE', allowed: [...ALLOWED_MIME] }, 415);
  }

  const contentLength = Number(c.req.header('content-length') ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_RECEIPT_BYTES) {
    return c.json({ error: 'PAYLOAD_TOO_LARGE', maxBytes: MAX_RECEIPT_BYTES }, 413);
  }

  const body = await c.req.arrayBuffer();
  if (body.byteLength === 0) return c.json({ error: 'EMPTY_BODY' }, 400);
  if (body.byteLength > MAX_RECEIPT_BYTES) {
    return c.json({ error: 'PAYLOAD_TOO_LARGE', maxBytes: MAX_RECEIPT_BYTES }, 413);
  }

  await c.env.RECEIPTS.put(key, body, { httpMetadata: { contentType: rawType } });
  return c.json({ key, size: body.byteLength, contentType: rawType }, 201);
});

mediaRoutes.get('/receipts/:id', async (c) => {
  if (!c.env.RECEIPTS) return c.json({ error: 'MEDIA_STORAGE_UNAVAILABLE' }, 503);
  const key = buildTenantKey(c.get('userId'), c.req.param('id'));
  if (!key) return c.json({ error: 'INVALID_RECEIPT_ID' }, 400);

  const obj = await c.env.RECEIPTS.get(key);
  if (!obj) return c.json({ error: 'NOT_FOUND' }, 404);

  return new Response(obj.body, {
    status: 200,
    headers: {
      'Content-Type': obj.httpMetadata?.contentType ?? 'application/octet-stream',
      'Cache-Control': 'private, max-age=3600',
    },
  });
});
