import { parseReceiptOcrText, type CivilDate, type CurrencyCode, type ParsedReceiptDraft } from '@moneycheck/shared';
import type { WorkersAiBinding } from '../types';

export const PRIMARY_VISION_MODEL = '@cf/meta/llama-3.2-11b-vision-instruct';
export const SECONDARY_VISION_MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';

const VISION_PROMPT =
  'Read this Vietnamese/English receipt. Do NOT list line items. Return ONLY compact JSON (no markdown): ' +
  '{"total":<integer final payable amount from Tong cong / Tien thanh toan / Total>,"currency":"VND",' +
  '"date":"DD/MM/YYYY","merchant":"<shop/restaurant name at top of receipt>","category":"food|transport|bills|health|shopping"}.';

const CAT_KEYWORD: Record<string, string> = {
  food: 'restaurant food',
  transport: 'grab taxi',
  bills: 'utility internet',
  health: 'pharmacy clinic',
  shopping: 'store mart',
};

export function normalizeDataUrl(input: string): { dataUrl: string; cleanBase64: string } | null {
  const trimmed = input.trim();
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s.exec(trimmed);
  const mime = match?.[1] ?? 'image/jpeg';
  const cleanBase64 = (match?.[2] ?? trimmed).replace(/\s+/g, '');
  if (!cleanBase64 || cleanBase64.length < 4) return null;
  return { dataUrl: `data:${mime};base64,${cleanBase64}`, cleanBase64 };
}

function extractAiText(output: unknown): string {
  if (typeof output === 'string') return output.trim();
  if (output && typeof output === 'object') {
    const o = output as {
      description?: unknown; response?: unknown; text?: unknown;
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const candidate = o.response ?? o.description ?? o.text ?? o.choices?.[0]?.message?.content;
    if (typeof candidate === 'string') return candidate.trim();
  }
  return '';
}

function aiTextToStructuredRaw(text: string): string {
  const jsonMatch = /\{[\s\S]*\}/.exec(text);
  if (!jsonMatch) return text;
  try {
    const j = JSON.parse(jsonMatch[0]) as { merchant?: string; date?: string; category?: string; total?: number | string; currency?: string };
    const total = typeof j.total === 'number' ? String(Math.round(j.total)) : String(j.total ?? '').trim();
    if (!total || total === '0') return text;
    const catHint = CAT_KEYWORD[String(j.category ?? '').toLowerCase()] ?? '';
    return [j.merchant ?? '', j.date ?? '', catHint, `TONG CONG: ${total} ${j.currency || 'VND'}`].filter(Boolean).join('\n');
  } catch {
    return text;
  }
}

async function callVisionModel(ai: WorkersAiBinding, model: string, dataUrl: string): Promise<string> {
  const payload = {
    messages: [{ role: 'user', content: [{ type: 'text', text: VISION_PROMPT }, { type: 'image_url', image_url: { url: dataUrl } }] }],
    max_tokens: 256,
  };
  try {
    return extractAiText(await ai.run(model, payload));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('5016') || msg.toLowerCase().includes('agree')) {
      await ai.run(model, { prompt: 'agree' }).catch(() => undefined);
      return extractAiText(await ai.run(model, payload));
    }
    throw err;
  }
}

export async function runVisionReceiptOcr(
  ai: WorkersAiBinding,
  imageBase64: string,
  currency: CurrencyCode = 'VND',
  today?: CivilDate,
): Promise<{ draft: ParsedReceiptDraft; rawText: string } | { error: 'INVALID_IMAGE_BASE64' | 'AI_OCR_FAILED'; detail?: string }> {
  const norm = normalizeDataUrl(imageBase64);
  if (!norm) return { error: 'INVALID_IMAGE_BASE64' };
  const errors: string[] = [];
  for (const model of [PRIMARY_VISION_MODEL, SECONDARY_VISION_MODEL]) {
    try {
      const text = await callVisionModel(ai, model, norm.dataUrl);
      if (text) {
        const structured = aiTextToStructuredRaw(text);
        return { draft: parseReceiptOcrText(structured, currency, today), rawText: structured };
      }
    } catch (e) {
      errors.push(`${model}: ${e instanceof Error ? e.message.slice(0, 90) : 'err'}`);
    }
  }
  return { error: 'AI_OCR_FAILED', detail: errors.join(' | ') };
}
