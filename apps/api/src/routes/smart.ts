import {
  CivilDateSchema,
  DEFAULT_BANK_PARSER_RULES,
  parseReceiptOcrText,
} from '@moneycheck/shared';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { getActivePromoConfig } from '../entitlementResolver';
import type { AppBindings } from '../types';
import { runVisionReceiptOcr } from './visionOcr';

const OcrParseBodySchema = z
  .object({
    rawText: z.string().trim().min(1).max(20_000).optional(),
    imageBase64: z.string().trim().min(1).max(6_000_000).optional(),
    currency: z.enum(['VND', 'USD', 'EUR', 'JPY']).optional(),
    today: CivilDateSchema.optional(),
  })
  .refine((d) => Boolean(d.rawText || d.imageBase64), {
    message: 'Either rawText or imageBase64 is required',
  });

async function handleOcrParse(c: Context<AppBindings>) {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    return c.json({ error: 'INVALID_JSON' }, 400);
  }
  const parsed = OcrParseBodySchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: 'INVALID_BODY', details: parsed.error.flatten() }, 400);
  }
  if (parsed.data.rawText) {
    return c.json(
      { ...parseReceiptOcrText(parsed.data.rawText, parsed.data.currency, parsed.data.today), rawText: parsed.data.rawText },
      200,
    );
  }
  if (!c.env.AI) return c.json({ error: 'AI_BINDING_UNAVAILABLE' }, 503);
  const out = await runVisionReceiptOcr(c.env.AI, parsed.data.imageBase64!, parsed.data.currency, parsed.data.today);
  if ('error' in out) {
    return c.json({ error: out.error, detail: out.detail }, out.error === 'INVALID_IMAGE_BASE64' ? 400 : 503);
  }
  return c.json({ ...out.draft, rawText: out.rawText }, 200);
}

export const configRoutes = new Hono<AppBindings>();

configRoutes.get('/bank-parsers.json', (c) => {
  c.header('Cache-Control', 'public, max-age=3600');
  return c.json({ version: 1, rules: DEFAULT_BANK_PARSER_RULES });
});

configRoutes.get('/promo', (c) => {
  c.header('Cache-Control', 'public, max-age=300');
  return c.json(getActivePromoConfig(c.env));
});

export const ocrRoutes = new Hono<AppBindings>();
ocrRoutes.post('/parse', handleOcrParse);

export const scanRoutes = new Hono<AppBindings>();
scanRoutes.post('/receipt', handleOcrParse);
