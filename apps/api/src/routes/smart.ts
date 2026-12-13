import {
  CivilDateSchema,
  DEFAULT_BANK_PARSER_RULES,
  parseReceiptOcrText,
} from '@moneycheck/shared';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppBindings } from '../types';

const VISION_MODEL = '@cf/llava-hf/llava-1.5-7b-hf';

const OcrParseBodySchema = z
  .object({
    rawText: z.string().trim().min(1).max(20_000).optional(),
    imageBase64: z.string().trim().min(1).max(3_000_000).optional(),
    currency: z.enum(['VND', 'USD', 'EUR', 'JPY']).optional(),
    today: CivilDateSchema.optional(),
  })
  .refine((d) => Boolean(d.rawText || d.imageBase64), {
    message: 'Either rawText or imageBase64 is required',
  });

function decodeBase64Bytes(input: string): number[] | null {
  try {
    const clean = input.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
    if (!clean) return null;
    const bin = atob(clean);
    const bytes = new Array<number>(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function extractAiText(output: unknown): string {
  if (typeof output === 'string') return output.trim();
  if (output && typeof output === 'object') {
    const o = output as { description?: unknown; response?: unknown; text?: unknown };
    const candidate = o.description ?? o.response ?? o.text;
    if (typeof candidate === 'string') return candidate.trim();
  }
  return '';
}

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
  let text = parsed.data.rawText ?? '';
  if (!text && parsed.data.imageBase64) {
    if (!c.env.AI) return c.json({ error: 'AI_BINDING_UNAVAILABLE' }, 503);
    const image = decodeBase64Bytes(parsed.data.imageBase64);
    if (!image) return c.json({ error: 'INVALID_IMAGE_BASE64' }, 400);
    try {
      const aiRes = await c.env.AI.run(VISION_MODEL, {
        image,
        prompt: 'Transcribe all receipt text including merchant name, date, and total amount.',
        max_tokens: 512,
      });
      text = extractAiText(aiRes);
    } catch {
      return c.json({ error: 'AI_OCR_FAILED' }, 503);
    }
  }
  return c.json(parseReceiptOcrText(text, parsed.data.currency, parsed.data.today), 200);
});
