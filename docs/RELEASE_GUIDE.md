# MoneyCheck Release & Friend-Testing Guide

## 1. Friend-Testing Preview APK (Android)
1. Ensure you are logged in to Expo (`npx eas login`) inside `apps/mobile`.
2. Build a standalone sideloadable APK with Developer Mode enabled (`EXPO_PUBLIC_TEST_MODE="true"`):
   ```powershell
   cd apps/mobile
   npx eas build -p android --profile preview
   ```
3. Share the EAS download link with friends. In the APK, **More → Developer Mode** stays visible so testers can toggle **Simulate MoneyCheck Pro** or **Reset & Preview 3-Day Trial** offline without store billing.

## 2. Google Play / App Store & RevenueCat (`$2.99/mo`, 3-Day Trial)
1. Create app IDs matching `com.moneycheck.app` in Google Play Console and App Store Connect.
2. Create an auto-renewable subscription product (`moneycheck_pro_monthly`) priced at **$2.99/month** with a **3-day free trial** introductory offer.
3. In RevenueCat, add Android & iOS apps, create entitlement `pro`, attach `moneycheck_pro_monthly` to the `default` offering, and configure the RevenueCat webhook URL to `https://<your-api-domain>/billing/webhook`.
4. Install `react-native-purchases` before native store builds (`apps/mobile/services/billingSdk.ts` auto-detects it and falls back safely in Expo Go).
5. Add EAS env vars `EXPO_PUBLIC_RC_GOOGLE_KEY` and `EXPO_PUBLIC_RC_APPLE_KEY` in `eas.json` or EAS Secrets.

## 3. Cloudflare Worker Auth & Billing Secrets
Deploy secrets once via Wrangler inside `apps/api`:
```powershell
cd apps/api
npx wrangler secret put JWT_SECRET
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put APPLE_CLIENT_ID
npx wrangler secret put REVENUECAT_WEBHOOK_SECRET
npx wrangler deploy
```
- **Google OAuth:** Create Android/iOS/Web OAuth 2.0 Client IDs in Google Cloud Console (`com.moneycheck.app`).
- **Apple Sign-In:** Enable Sign in with Apple on the App ID (`com.moneycheck.app`) in Apple Developer Portal.

## 4. Cloudflare Subdomain Rename / Custom Domain
1. In Cloudflare Dashboard → **Workers & Pages → moneycheck-api → Settings → Domains & Routes**, attach a custom domain (e.g., `api.moneycheck.app`) or update your `workers.dev` subdomain.
2. Update `EXPO_PUBLIC_API_URL` across `development`, `preview`, and `production` in `apps/mobile/eas.json`.
3. Optionally enable the R2 bucket in `apps/api/wrangler.toml` (`binding = "RECEIPTS"`) for Pro receipt backups.

## 5. Production Store Build & Submission
1. Verify `apps/mobile/eas.json` has `"EXPO_PUBLIC_TEST_MODE": "false"` under `build.production.env` (automatically strips Developer Mode from production).
2. Run final verification before tagging:
   ```powershell
   pnpm --filter @moneycheck/shared test
   pnpm --filter @moneycheck/mobile typecheck
   pnpm --filter @moneycheck/api typecheck
   ```
3. Build signed store artifacts & submit:
   ```powershell
   cd apps/mobile
   npx eas build -p android --profile production
   npx eas build -p ios --profile production
   npx eas submit -p android --profile production
   npx eas submit -p ios --profile production
   ```
