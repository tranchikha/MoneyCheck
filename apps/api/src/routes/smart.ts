import {
  CivilDateSchema,
  DEFAULT_BANK_PARSER_RULES,
  parseReceiptOcrText,
} from '@moneycheck/shared';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppBindings } from '../types';

const OcrParseBodySchema = z.object({
  rawText: z.string().trim().min(1).max(20_000),
  currency: z.enum(['VND', 'USD', 'EUR', 'JPY']).optional(),
  today: CivilDateSchema.optional(),
});

export const configRoutes = new Hono<AppBindings>();

configRoutes.get('/bank-parsers.json', (c) => {
  c.header('Cache-Control', 'public, max-age=3600');
  return c.json({
    version: 1,
    rules: DEFAULT_BANK_PARSER_RULES,
  });
});

export const ocrRoutes = new Hono<AppBindings>();

ocrRoutes.post('/parse', async (c) => {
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
  const draft = parseReceiptOcrText(
    parsed.data.rawText,
    parsed.data.currency,
    parsed.data.today,
  );
  return c.json(draft, 200);
});
