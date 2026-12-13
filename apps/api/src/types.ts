export interface WorkersAiBinding {
  run: (model: string, input: Record<string, unknown>) => Promise<unknown>;
}

export interface Env {
  DB: D1Database;
  RECEIPTS?: R2Bucket;
  AI?: WorkersAiBinding;
  JWT_SECRET: string;
  JWT_ISSUER?: string;
  GOOGLE_CLIENT_ID?: string;
  APPLE_BUNDLE_ID?: string;
  REVENUECAT_WEBHOOK_SECRET?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  VIP_PRO_EMAILS?: string;
  PROMO_PRO_ENABLED?: string;
  PROMO_PRO_UNTIL?: string;
  PROMO_PRO_LABEL?: string;
}

export interface AppVariables {
  userId: string;
}

export interface AppBindings {
  Bindings: Env;
  Variables: AppVariables;
}
