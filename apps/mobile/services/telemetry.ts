import { scrubFinancialPii } from '@moneycheck/shared';

const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN ?? '';

interface SentryEndpoint {
  url: string;
  publicKey: string;
}

function parseSentryDsn(dsn: string): SentryEndpoint | null {
  try {
    if (!dsn) return null;
    const parsed = new URL(dsn);
    const projectId = parsed.pathname.replace(/^\/+/, '');
    if (!parsed.username || !parsed.host || !projectId) return null;
    return {
      url: `${parsed.protocol}//${parsed.host}/api/${projectId}/store/`,
      publicKey: parsed.username,
    };
  } catch {
    return null;
  }
}

export function buildSafeTelemetryPayload(
  error: unknown,
  context?: Record<string, unknown>,
): Record<string, unknown> {
  const errObj =
    error instanceof Error
      ? { name: error.name, message: error.message, stack: error.stack ?? '' }
      : { message: String(error) };

  const scrubbed = scrubFinancialPii({
    error: errObj,
    context: context ?? {},
  }) as Record<string, unknown>;

  return {
    platform: 'javascript',
    level: 'error',
    timestamp: Math.floor(Date.now() / 1000),
    ...scrubbed,
  };
}

export async function captureSafeException(
  error: unknown,
  context?: Record<string, unknown>,
): Promise<void> {
  const payload = buildSafeTelemetryPayload(error, context);
  const endpoint = parseSentryDsn(SENTRY_DSN);

  if (!endpoint) {
    if (__DEV__) {
      console.warn('[MoneyCheck Telemetry]', JSON.stringify(payload));
    }
    return;
  }

  try {
    await fetch(endpoint.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${endpoint.publicKey}, sentry_client=moneycheck/1.0`,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    // Telemetry must never disrupt offline-first app execution
  }
}
