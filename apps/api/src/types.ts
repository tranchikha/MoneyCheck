export interface Env {
  DB: D1Database;
  RECEIPTS?: R2Bucket;
  JWT_SECRET: string;
  JWT_ISSUER?: string;
  GOOGLE_CLIENT_ID?: string;
  APPLE_BUNDLE_ID?: string;
  REVENUECAT_WEBHOOK_SECRET?: string;
}

export interface AppVariables {
  userId: string;
}

export interface AppBindings {
  Bindings: Env;
  Variables: AppVariables;
}
